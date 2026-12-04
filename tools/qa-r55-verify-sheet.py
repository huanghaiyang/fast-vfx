#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""r55 / P2-2 · rpw 视觉验收 sheet：Unity / 修复前(product) / 修复后(r55fix-product) 三行。
idx21 8 帧（t=0.625..5.0 对齐 rpw_each46）+ idx19 8 帧。
"""
import glob, os
from PIL import Image, ImageDraw

ROOT = os.getcwd()
TIMES = [0.625, 1.25, 1.875, 2.5, 3.125, 3.75, 4.375, 5.0]
TICKS = list(range(8))
GROUPS = [
    ('idx21', 'docs/unity-ref/rpw_each46/idx21_Smoke_HarsherAlbedo_Alpha_Sandy',
     'tmp-r55/rpw/product_idx21', 'tmp-r55/rpw/r55fix-product_idx21'),
    ('idx19', 'docs/unity-ref/rpw_each46/idx19_FX_Paladin_Hit_Magic_M',
     'tmp-r55/rpw/product_idx19', 'tmp-r55/rpw/r55fix-product_idx19'),
]
TH = 300


def frame(d, i):
    fs = sorted(glob.glob(os.path.join(ROOT, d, '*.png')))
    return Image.open(fs[i]).convert('RGB') if i < len(fs) else None


rows = []
for name, udir, pdir, fdir in GROUPS:
    for label, src in [('Unity', udir), ('pre(product)', pdir), ('r55fix', fdir)]:
        ims = [frame(src, i) for i in TICKS]
        rows.append((f'{name} {label}', ims))

W = TH * len(TICKS) + 10
H = 30 * len(rows) + TH * len(rows) + 10
sheet = Image.new('RGB', (W, H), (24, 24, 28))
draw = ImageDraw.Draw(sheet)
y = 4
for label, ims in rows:
    draw.text((6, y), label, fill=(240, 240, 240))
    y += 30
    for i, im in enumerate(ims):
        if im:
            t = im.resize((TH, TH), Image.LANCZOS)
            sheet.paste(t, (10 + i * TH, y))
    y += TH + 4

out = os.path.join(ROOT, 'tmp-r55/r55-verify-sheet.png')
sheet.save(out)
print('written', out, sheet.size)
