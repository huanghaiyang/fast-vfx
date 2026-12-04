#!/usr/bin/env py -3
# r53 / P1-5 · 200ms 视觉验收 sheet：Unity / 修复前(legacy) / 修复后(product)
import glob
import os

from PIL import Image, ImageDraw

BASE = 'docs/unity-ref/silver_shootingstar_solo_grid200'
ROOT = 'tmp-r52/silver'
TICKS = [1, 4, 9, 14, 19, 25]   # t = 0.4 / 1.0 / 2.0 / 3.0 / 4.0 / 5.2
ROWS = [
    ('Unity truth', os.path.join(BASE, 'idx12_Clair_Coaster_Offset')),
    ('pre-fix (legacy)', os.path.join(ROOT, 'r53fix-legacy_idx12')),
    ('post-fix (product)', os.path.join(ROOT, 'r53fix-product_idx12')),
]
CELL, LABEL = 320, 150
out = Image.new('RGB', (LABEL + len(TICKS) * CELL, len(ROWS) * (CELL + 22)), (18, 18, 22))
dr = ImageDraw.Draw(out)


def frame(d, i):
    fs = sorted(glob.glob(os.path.join(d, '*.png')))
    return Image.open(fs[i]).convert('RGB') if i < len(fs) else None


for ri, (label, d) in enumerate(ROWS):
    y = ri * (CELL + 22)
    dr.text((6, y + 5), label, fill=(235, 235, 235))
    for ci, t in enumerate(TICKS):
        im = frame(d, t)
        if im is None:
            continue
        x = LABEL + ci * CELL
        out.paste(im.resize((CELL, CELL), Image.LANCZOS), (x, y + 22))
for ci, t in enumerate(TICKS):
    dr.text((LABEL + ci * CELL + 6, 5), f't={0.2 * (t + 1):.1f}s', fill=(180, 200, 235))
p = 'tmp-r53/r53-verify-sheet.png'
out.save(p)
print(p, out.size)
