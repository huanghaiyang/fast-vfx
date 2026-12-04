#!/usr/bin/env python3
"""把 Unity 包里的 **.asset 网格**（YAML 序列化的 Mesh）导成前端可加载的紧凑二进制。

`tools/unity-meshes.mjs` 只处理 FBX，而包里相当一部分特效网格是独立的 `.asset`
（例如 vortex 用的 `RadialUV_WithPolesDense`、场面上出现最多的 `CaracolSphere`），
它们从来没被导出过 → `getMesh()` 返回 undefined → `engine.syncQuarks` 早退，整层不建。
本工具补上这条通路，产物格式与 unity-meshes.mjs 完全一致：

    <slug>.bin   header(u32 verts, u32 idxCount) + positions(f32×3) + normals(f32×3)
                 + uv(f32×2) + indices(u32)
    meshes/index.json  { <meshName>: { file, verts, tris, bbox, source } }

用法：
    py -3 tools/unity-mesh-asset.py .vfx/pkg public/unity-presets [--dry]
"""

import json
import math
import os
import re
import struct
import sys

import yaml

# Unity VertexAttributeFormat → (struct 格式字符, 单分量字节数, 归一化除数)
# 0 Float32 / 1 Float16 / 2 UNorm8 / 3 SNorm8 / 4 UNorm16 / 5 SNorm16 / 6 UInt8 / 7 SInt8 /
# 8 UInt16 / 9 SInt16 / 10 UInt32 / 11 SInt32
FMT = {
    0: ('f', 4, 1.0),
    1: ('e', 2, 1.0),
    2: ('B', 1, 255.0),
    3: ('b', 1, 127.0),
    4: ('H', 2, 65535.0),
    5: ('h', 2, 32767.0),
    6: ('B', 1, 1.0),
    7: ('b', 1, 1.0),
    8: ('H', 2, 1.0),
    9: ('h', 2, 1.0),
    10: ('I', 4, 1.0),
    11: ('i', 4, 1.0),
}

# channel 语义：0=position 1=normal 4=uv0
CH_POS, CH_NOR, CH_UV = 0, 1, 4


class UnityLoader(yaml.SafeLoader):
    """Unity 的文档头是 `--- !u!43 &430000000`，`!u!43` 是未知 tag，safe_load 会直接抛错。"""


def _unity_tag(loader, _suffix, node):
    if isinstance(node, yaml.MappingNode):
        return loader.construct_mapping(node, deep=True)
    if isinstance(node, yaml.SequenceNode):
        return loader.construct_sequence(node, deep=True)
    return loader.construct_scalar(node)


UnityLoader.add_multi_constructor('!u!', _unity_tag)
UnityLoader.add_multi_constructor('tag:unity3d.com', _unity_tag)


def read_yaml_mesh(path):
    """读 Unity 的 YAML Mesh。

    文件头是 `%YAML 1.1` + `%TAG !u! tag:unity3d.com,2011:` 两条指令，
    正文用 `--- !u!43 &430000000` 这种缩写 tag。指令行必须保留（否则 !u! 句柄未定义），
    只要给 Loader 注册 `tag:unity3d.com` 前缀的 multi_constructor 即可。
    """
    with open(path, encoding='utf-8', errors='replace') as f:
        text = f.read().replace('\r\n', '\n')
    data = yaml.load(text, Loader=UnityLoader)
    if not isinstance(data, dict) or 'Mesh' not in data:
        return None
    return data['Mesh']


def decode_vertices(vd, count):
    """按 m_Channels 解出 position / normal / uv0（只处理单 stream 的常见情况）。"""
    channels = vd.get('m_Channels') or []
    typeless = vd.get('_typelessdata') or ''
    raw = bytes.fromhex(typeless) if isinstance(typeless, str) else b''
    if not raw or count <= 0:
        return None
    stride = len(raw) // count
    if stride * count != len(raw):
        # 数据里有 padding 时按 stride 向下取整
        stride = len(raw) // count
    want = {}
    # Unity 的 m_Channels 没有 channel 索引字段，**数组下标就是 channel 号**
    for idx, ch in enumerate(channels):
        dim = int(ch.get('dimension') or 0)
        if dim <= 0:
            continue
        if int(ch.get('stream') or 0) != 0:
            # 只处理单 stream；第二 stream 是 Unity 的压缩/离散流，特效网格里基本不出现
            continue
        if idx in (CH_POS, CH_NOR, CH_UV):
            want[idx] = (int(ch.get('offset') or 0), int(ch.get('format') or 0), dim)
    if CH_POS not in want:
        return None

    def reader(off, fmt, dim):
        code, size, div = FMT.get(fmt, ('f', 4, 1.0))
        return off, code, size, dim, div

    pos = []
    nor = []
    uv = []
    po = reader(*want[CH_POS])
    no = reader(*want[CH_NOR]) if CH_NOR in want else None
    uo = reader(*want[CH_UV]) if CH_UV in want else None

    def grab(spec, base):
        off, code, size, dim, div = spec
        vals = struct.unpack_from('<' + code * dim, raw, off + base)
        if div == 1.0:
            return vals
        return tuple(v / div for v in vals)

    for i in range(count):
        base = i * stride
        pos.append(grab(po, base))
        if no:
            nor.append(grab(no, base))
        if uo:
            uv.append(grab(uo, base))
    return pos, nor, uv


def decode_indices(m):
    hexs = m.get('m_IndexBuffer') or ''
    if not hexs:
        return []
    raw = bytes.fromhex(hexs) if isinstance(hexs, str) else b''
    fmt = int(m.get('m_IndexFormat') or 0)
    if fmt == 0:
        n = len(raw) // 2
        return list(struct.unpack_from('<%dH' % n, raw, 0))
    n = len(raw) // 4
    return list(struct.unpack_from('<%dI' % n, raw, 0))


def slugify(s):
    s = re.sub(r'[^a-z0-9\u4e00-\u9fa5]+', '_', s.lower()).strip('_')
    return s or 'mesh'


def write_bin(mesh_out, slug, pos, nor, uv, idx):
    verts = len(pos)
    header = 12
    total = header + verts * 12 + verts * 12 + verts * 8 + len(idx) * 4
    out = bytearray(total)
    struct.pack_into('<I', out, 0, verts)
    struct.pack_into('<I', out, 4, len(idx))
    off = header
    flat = []
    for p in pos:
        flat.extend(p[:3])
    struct.pack_into('<%df' % len(flat), out, off, *flat)
    off += verts * 12
    if nor:
        flat = []
        for n in nor:
            flat.extend(n[:3])
        struct.pack_into('<%df' % len(flat), out, off, *flat)
    off += verts * 12
    if uv:
        flat = []
        for t in uv:
            flat.extend(t[:2])
        struct.pack_into('<%df' % len(flat), out, off, *flat)
    else:
        flat = [0.0] * (verts * 2)
        for i in range(verts):
            flat[i * 2] = i % 2
            flat[i * 2 + 1] = 0.5
        struct.pack_into('<%df' % len(flat), out, off, *flat)
    off += verts * 8
    if idx:
        struct.pack_into('<%dI' % len(idx), out, off, *idx)
    path = os.path.join(mesh_out, slug + '.bin')
    with open(path, 'wb') as f:
        f.write(out)
    return path


def main():
    pkg = sys.argv[1] if len(sys.argv) > 1 else '.vfx/pkg'
    out_dir = sys.argv[2] if len(sys.argv) > 2 else 'public/unity-presets'
    dry = '--dry' in sys.argv
    mesh_out = os.path.join(out_dir, 'meshes')
    index_path = os.path.join(mesh_out, 'index.json')
    with open(index_path, encoding='utf-8') as f:
        index_doc = json.load(f)
    index = index_doc['meshes']
    by_guid = index_doc.get('byGuid') or {}

    added, skipped, failed = [], [], []
    for guid in sorted(os.listdir(pkg)):
        pn_path = os.path.join(pkg, guid, 'pathname')
        asset_path = os.path.join(pkg, guid, 'asset')
        if not (os.path.exists(pn_path) and os.path.exists(asset_path)):
            continue
        with open(pn_path, encoding='utf-8', errors='replace') as f:
            pn = f.read().split('\n')[0].strip()
        if not pn.lower().endswith('.asset'):
            continue
        try:
            m = read_yaml_mesh(asset_path)
        except Exception as e:  # noqa: BLE001 - 单个文件坏掉不该中断整批
            failed.append((pn, repr(e)[:110]))
            continue
        if not m:
            continue
        name = str(m.get('m_Name') or '').strip()
        vd = m.get('m_VertexData') or {}
        count = int(vd.get('m_VertexCount') or 0)
        if not name or count <= 0:
            continue
        if name in index:
            skipped.append(name)
            continue
        dec = decode_vertices(vd, count)
        if not dec:
            failed.append((pn, 'vertexdata'))
            continue
        pos, nor, uv = dec
        idx = decode_indices(m)
        if not idx:
            # 没有索引时按顺序三角化
            idx = list(range(count))
        if count > 200000:
            skipped.append(name + '(too big)')
            continue
        slug = '%s_%s' % (slugify(name), guid[:6])
        xs = [p[0] for p in pos]
        ys = [p[1] for p in pos]
        zs = [p[2] for p in pos]
        meta = {
            'file': slug + '.bin',
            'verts': count,
            'tris': len(idx) // 3,
            'bbox': {
                'min': [round(min(xs), 3), round(min(ys), 3), round(min(zs), 3)],
                'max': [round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)],
            },
            'source': pn,
        }
        if not dry:
            write_bin(mesh_out, slug, pos, nor, uv, idx)
            index[name] = meta
            by_guid.setdefault(guid, []).append({'name': name, **meta})
        added.append((name, count, len(idx) // 3, meta['bbox']))

    if not dry:
        index_doc['meshes'] = index
        index_doc['byGuid'] = by_guid
        index_doc['count'] = len(index)
        with open(index_path, 'w', encoding='utf-8') as f:
            json.dump(index_doc, f, ensure_ascii=False)
    print('新增 %d 个网格，跳过 %d（已存在），失败 %d' % (len(added), len(skipped), len(failed)))
    for name, v, t, bb in added[:40]:
        print('  + %-40s verts=%-6d tris=%-6d bbox=%s' % (name, v, t, bb))
    for pn, why in failed[:10]:
        print('  ! %s (%s)' % (pn, why))


if __name__ == '__main__':
    main()
