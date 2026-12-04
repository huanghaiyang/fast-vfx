#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r53 / P1-5 · idx12 Clair_Coaster_Offset 多时刻视觉对比
上排 Unity 真值（200ms solo），下排 Web r52 修复后（r52fix-product_idx12），
每格 300x300，取 6 个代表时刻，直观看「暗细线圈 vs 明亮白色宽带」的形状差异。
"""
from PIL import Image, ImageDraw, ImageFont
import glob, os

UNITY = 'docs/unity-ref/silver_shootingstar_solo_grid200/idx12_Clair_Coaster_Offset'
OURS = 'tmp-r52/silver/r52fix-product_idx12'
TICKS = [1, 4, 9, 14, 19, 25]  # frame idx -> t=0.4/1.0/2.0/3.0/4.0/5.2
S = 300
PAD = 8
HEAD = 24

try:
    font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 14)
    small = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 12)
except Exception:
    font = small = ImageFont.load_default()

uf = sorted(glob.glob(os.path.join(UNITY, '*.png')))
of = sorted(glob.glob(os.path.join(OURS, '*.png')))
W = PAD + len(TICKS) * (S + PAD)
H = HEAD + 2 * (S + HEAD + PAD) + PAD
img = Image.new('RGB', (W, H), (14, 14, 20))
d = ImageDraw.Draw(img)

for c, i in enumerate(TICKS):
    x = PAD + c * (S + PAD)
    d.text((x + 4, 2), f't={[0.4,1.0,2.0,3.0,4.0,5.2][c]:.1f}s  (frame {i:02d})',
           fill=(255, 220, 70), font=font)
    for r, (label, fs) in enumerate([('Unity', uf), ('Web r52', of)]):
        y = HEAD + r * (S + HEAD + PAD)
        d.text((x + 4, y), label, fill=(150, 220, 255) if r == 0 else (255, 165, 90), font=small)
        if i < len(fs):
            im = Image.open(fs[i]).convert('RGB').resize((S, S), Image.LANCZOS)
            img.paste(im, (x, y + HEAD))

out = 'tmp-r53/idx12-visual-grid.png'
os.makedirs('tmp-r53', exist_ok=True)
img.save(out)
print(out, img.size, 'unity frames', len(uf), 'ours frames', len(of))
