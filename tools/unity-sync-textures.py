#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 Unity 包里的贴图**原始字节**同步到前端库。

之前用 Unity 侧 RenderTexture + ReadPixels + EncodeToPNG 重新编码，会带来三类问题：
  1. 双线性采样会把透明像素的白底混进边缘 → 白边；
  2. 走 sRGB/线性来回转换 → 颜色偏差；
  3. 法线图/遮罩被当成普通图重采样 → 数据被改写。
现在改成：直接从 .vfx/pkg/<guid>/asset 拷贝原始 PNG 字节，TGA/JPG 用无损解码转 PNG，
并把 TextureImporter 的关键设置（sRGB / 法线 / wrap / alphaIsTransparency）写进
public/unity-presets/textures-index.json，供前端按 Unity 语义加载。

用法：
  python tools/unity-sync-textures.py [--pkg .vfx/pkg] [--lib public/unity-presets]
"""
import argparse
import json
import os
import re
import shutil
import sys

from PIL import Image

IMG_EXT = ('.png', '.tga', '.jpg', '.jpeg', '.tif', '.tiff', '.psd', '.exr')
TEX_ID = lambda n: 'tex_u_' + re.sub(r'_+', '_', re.sub(r'[^a-z0-9]+', '_', n.lower())).strip('_')
MASK_ID = lambda n: 'mask_' + TEX_ID(n)


def first_line(path):
    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
        return f.readline().strip()


def meta_value(text, key, default=None):
    m = re.search(r'^  %s: (\d+)$' % re.escape(key), text, re.M)
    return int(m.group(1)) if m else default


def read_meta(path):
    if not os.path.exists(path):
        return {}
    txt = open(path, 'r', encoding='utf-8', errors='ignore').read()
    return {
        'srgb': bool(meta_value(txt, 'sRGBTexture', 1)),
        'linear': bool(meta_value(txt, 'linearTexture', 0)),
        'textureType': meta_value(txt, 'textureType', 0),
        'alphaIsTransparency': bool(meta_value(txt, 'alphaIsTransparency', 0)),
        # TextureImporterAlphaSource: 0=None, 1=FromInput, 2=FromGrayScale
        'alphaUsage': meta_value(txt, 'alphaUsage', 1),
        'wrapU': meta_value(txt, 'wrapU', 0),
        'wrapV': meta_value(txt, 'wrapV', 0),
        'filterMode': meta_value(txt, 'filterMode', 1),
        'aniso': meta_value(txt, 'aniso', 1),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pkg', default='.vfx/pkg')
    ap.add_argument('--lib', default='public/unity-presets')
    args = ap.parse_args()

    tex_dir = os.path.join(args.lib, 'textures')
    os.makedirs(tex_dir, exist_ok=True)

    src_by_name = {}
    for guid in sorted(os.listdir(args.pkg)):
        d = os.path.join(args.pkg, guid)
        pn = os.path.join(d, 'pathname')
        asset = os.path.join(d, 'asset')
        if not (os.path.exists(pn) and os.path.exists(asset)):
            continue
        path = first_line(pn)
        if not path.lower().endswith(IMG_EXT):
            continue
        name = os.path.splitext(os.path.basename(path))[0]
        src_by_name[name] = {'guid': guid, 'dir': d, 'path': path}

    index = {}
    copied = 0
    converted = 0
    for name, info in src_by_name.items():
        src = os.path.join(info['dir'], 'asset')
        ext = os.path.splitext(info['path'])[1].lower()
        dst = os.path.join(tex_dir, name + '.png')
        if ext == '.png' and meta.get('alphaUsage') == 2:
            # FromGrayScale：Unity 导入时由灰度重建 alpha；源字节里 A 通常恒 1，
            # 导出端按 Rec.709 亮度把形状烘焙进 A 通道（RGB 不动），复刻运行时取值域。
            im = Image.open(src).convert('RGBA')
            px = [(r, g, b, round(0.2126 * r + 0.7152 * g + 0.0722 * b))
                  for (r, g, b, _) in im.getdata()]
            baked = Image.new('RGBA', im.size)
            baked.putdata(px)
            baked.save(dst, 'PNG')
            converted += 1
            size = im.size
        elif ext == '.png':
            # 原字节拷贝：不重编码，不改色，不重采样
            if (not os.path.exists(dst)) or os.path.getsize(dst) != os.path.getsize(src):
                shutil.copyfile(src, dst)
                copied += 1
            size = Image.open(dst).size
        else:
            im = Image.open(src)
            im.load()
            if im.mode not in ('RGB', 'RGBA', 'L', 'LA'):
                im = im.convert('RGBA')
            im.save(dst, 'PNG')
            size = im.size
            converted += 1

        meta = read_meta(os.path.join(info['dir'], 'asset.meta'))
        normal = meta.get('textureType') == 1
        index[name] = {
            'file': 'textures/' + name + '.png',
            'w': size[0],
            'h': size[1],
            'srgb': (False if normal else (meta.get('srgb', True) and not meta.get('linear', False))),
            'normal': normal,
            'wrap': 'clamp' if (meta.get('wrapU') == 1 or meta.get('wrapV') == 1) else 'repeat',
            'alphaIsTransparency': meta.get('alphaIsTransparency', False),
            'alphaSource': 'gray' if meta.get('alphaUsage') == 2 else 'input',
            'guid': info['guid'],
            'path': info['path'],
        }

    with open(os.path.join(args.lib, 'textures-index.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': 1, 'count': len(index), 'textures': index}, f,
                  ensure_ascii=False, indent=1, sort_keys=True)

    # 只给「真的被拿来当 _AlphaOverride」的贴图生成 mask 版本
    ao_path = os.path.join(args.lib, 'alpha-override.json')
    ao_names = set()
    if os.path.exists(ao_path):
        ao = json.load(open(ao_path, encoding='utf-8'))
        for v in (ao.get('mats') or {}).values():
            if v.get('name'):
                ao_names.add(v['name'])

    made = 0
    for name in sorted(ao_names):
        src = os.path.join(tex_dir, name + '.png')
        if not os.path.exists(src):
            continue
        dst = os.path.join(tex_dir, MASK_ID(name) + '.png')
        im = Image.open(src).convert('RGBA')
        px = list(im.getdata())
        amax = max(p[3] for p in px)
        amin = min(p[3] for p in px)
        if amax - amin > 8:
            # 原图 alpha 本身有形状，保留
            out = [(p[0], p[1], p[2], p[3]) for p in px]
        else:
            # 不透明遮罩：把亮度（R）搬到 alpha 通道
            out = [(p[0], p[1], p[2], p[0]) for p in px]
        im2 = Image.new('RGBA', im.size)
        im2.putdata(out)
        im2.save(dst, 'PNG')
        made += 1

    print(json.dumps({'textures': len(src_by_name), 'rawCopy': copied,
                      'converted': converted, 'masks': made,
                      'normalMaps': sum(1 for v in index.values() if v['normal']),
                      'clamp': sum(1 for v in index.values() if v['wrap'] == 'clamp'),
                      'index': os.path.join(args.lib, 'textures-index.json')},
                     ensure_ascii=False))


if __name__ == '__main__':
    sys.exit(main())
