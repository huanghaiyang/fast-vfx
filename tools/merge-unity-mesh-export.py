#!/usr/bin/env python3
"""把 `MeshExport.Run`（Unity 侧）导出的 .bin 合并进 public/unity-presets/meshes。

Unity 侧的 `Assets/Editor/MeshExport.cs` 产出：
    <dir>/<slug>_unity.bin          与 unity-meshes.mjs 完全一致的紧凑二进制
    <dir>/meshes-unity.json         { meshes: { name: { file, verts, tris, bounds, guid, source } } }

本脚本按网格名合并进运行时索引（`meshes[name]` + `byGuid[guid]`），文件名沿用
`<slug>_<guid前6位>` 口径，和 FBX 通路保持一致；已存在的名字默认跳过（不覆盖已标定的层），
加 `--force` 才覆盖。

用法：
    py -3 tools/merge-unity-mesh-export.py .vfx/tmp/mesh-export public/unity-presets [--force]
"""

import json
import os
import re
import shutil
import struct
import sys


def slugify(s):
    s = re.sub(r'[^a-z0-9\u4e00-\u9fa5]+', '_', s.lower()).strip('_')
    return s or 'mesh'


def bin_span(path):
    with open(path, 'rb') as f:
        raw = f.read()
    n, ic = struct.unpack_from('<II', raw, 0)
    pos = struct.unpack_from('<%df' % (n * 3), raw, 12)
    spans = [max(pos[i::3]) - min(pos[i::3]) for i in range(3)]
    return n, ic // 3, spans


# Unity 内置图元没有资产 guid（`render.meshGuid` 是全 0），只能合成。
# `Quad` 的真值见 dump 的 meshBounds：size=[1,1,0]、XY 平面、法线 -Z。
def write_builtin_quad(mesh_out):
    verts = [(-0.5, -0.5, 0.0), (0.5, -0.5, 0.0), (0.5, 0.5, 0.0), (-0.5, 0.5, 0.0)]
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    idx = [0, 2, 1, 0, 3, 2]
    out = bytearray(12 + 4 * 32 + len(idx) * 4)
    struct.pack_into('<III', out, 0, 4, len(idx), 0)
    off = 12
    flat = [c for v in verts for c in v]
    struct.pack_into('<12f', out, off, *flat)
    off += 48
    struct.pack_into('<12f', out, off, *([0.0, 0.0, -1.0] * 4))
    off += 48
    struct.pack_into('<8f', out, off, *[c for t in uvs for c in t])
    off += 32
    struct.pack_into('<%dI' % len(idx), out, off, *idx)
    name = 'quad_builtin.bin'
    with open(os.path.join(mesh_out, name), 'wb') as f:
        f.write(out)
    return {
        'file': name,
        'verts': 4,
        'tris': 2,
        'bbox': {'min': [-0.5, -0.5, 0.0], 'max': [0.5, 0.5, 0.0]},
        'source': 'builtin:Quad',
    }


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else '.vfx/tmp/mesh-export'
    out_dir = sys.argv[2] if len(sys.argv) > 2 else 'public/unity-presets'
    force = '--force' in sys.argv
    mesh_out = os.path.join(out_dir, 'meshes')
    with open(os.path.join(src, 'meshes-unity.json'), encoding='utf-8') as f:
        exported = json.load(f)['meshes']
    with open(os.path.join(mesh_out, 'index.json'), encoding='utf-8') as f:
        doc = json.load(f)
    index = doc['meshes']
    by_guid = doc.setdefault('byGuid', {})

    added, replaced, skipped = [], [], []
    for name, meta in sorted(exported.items()):
        if name in index and not force:
            skipped.append(name)
            continue
        guid = str(meta.get('guid') or '')
        slug = '%s_%s' % (slugify(name), guid[:6] or 'unity')
        # 文件名也会撞：`Pyramid_Base`（FBX，162 顶点）和 `Pyramid Base`（.asset，40 顶点）
        # slugify 后同为 `pyramid_base_84943a`，后者会把前者的 bin 覆盖掉。按「文件名已被别的网格占用」加后缀。
        base = slug
        n = 1
        while any(e['file'] == slug + '.bin' and nm != name for nm, e in index.items()):
            n += 1
            slug = '%s_%d' % (base, n)
        src_bin = os.path.join(src, meta['file'])
        if not os.path.exists(src_bin):
            continue
        dst_bin = os.path.join(mesh_out, slug + '.bin')
        shutil.copyfile(src_bin, dst_bin)
        n, tris, spans = bin_span(dst_bin)
        b = meta['bounds']
        c = b['center']
        s = b['size']
        entry = {
            'file': slug + '.bin',
            'verts': n,
            'tris': tris,
            'bbox': {
                'min': [round(c[i] - s[i] / 2, 3) for i in range(3)],
                'max': [round(c[i] + s[i] / 2, 3) for i in range(3)],
            },
            'source': meta.get('source'),
        }
        (replaced if name in index else added).append((name, n, tris, [round(v, 3) for v in spans]))
        index[name] = entry
        if guid:
            arr = by_guid.setdefault(guid, [])
            arr[:] = [x for x in arr if x.get('name') != name]
            arr.append({'name': name, **entry})

    doc['count'] = len(index)
    if 'Quad' not in index:
        index['Quad'] = write_builtin_quad(mesh_out)
        added.append(('Quad', 4, 2, [1.0, 1.0, 0.0]))
        doc['count'] = len(index)
    with open(os.path.join(mesh_out, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False)
    print('新增 %d，覆盖 %d，跳过（已存在）%d；索引共 %d' % (len(added), len(replaced), len(skipped), len(index)))
    for name, n, t, sp in added:
        print('  + %-34s verts=%-5d tris=%-5d span=%s' % (name, n, t, sp))


if __name__ == '__main__':
    main()
