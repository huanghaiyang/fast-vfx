#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r52 / P1-2 · 视觉对比 sheet（用户验收口径：必须看形状，不只看指标）
行：full / idx06 / idx10 / idx12 四个视图，列：Unity 真值 / 修复前 / 修复后 / 后-前差异
取 t=2.0（frame 9，200ms 网格第 10 点），Unity 全幅与三层 solo 同刻真值。
"""
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import glob, os

ROOT = 'tmp-r52/silver'
UNITY = 'docs/unity-ref/silver_shootingstar_solo_grid200'
GROUPS = [
    ('full',  UNITY,                                  'FULL'),
    ('idx06', os.path.join(UNITY, 'idx06_Clair_Smoke_Galaxy'),   'idx06 Clair_Smoke_Galaxy'),
    ('idx10', os.path.join(UNITY, 'idx10_StarFlareImpact1_soft'), 'idx10 StarFlareImpact1_soft'),
    ('idx12', os.path.join(UNITY, 'idx12_Clair_Coaster_Offset'),  'idx12 Clair_Coaster_Offset'),
]
F = 9  # t=2.0
S = 300
PAD = 8
HEAD = 46
COLS = ['Unity 真值', 'r52 修复前 (product)', 'r52 修复后 (product)', '修复后 - 修复前']

# 帧命名：我方 silver_shootingstar_NN.png；Unity solo 子目录带层前缀 idxNN_<name>_NN.png。
# 统一按目录内 PNG 字典序取第 i 张（两边同为 30 张、同一 200ms 时刻表）。
def frame(d, i):
    fs = sorted(glob.glob(os.path.join(d, '*.png')))
    return Image.open(fs[i]).convert('RGB') if i < len(fs) else None

W = PAD + len(COLS) * (S + PAD)
H = PAD + len(GROUPS) * (S + HEAD + PAD)
img = Image.new('RGB', (W, H), (14, 14, 20))
d = ImageDraw.Draw(img)
try:
    font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 15)
    small = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 12)
except Exception:
    font = small = ImageFont.load_default()

for c, title in enumerate(COLS):
    d.text((PAD + c * (S + PAD) + 4, 2), title, fill=(255, 220, 70), font=font)

for r, (g, udir, label) in enumerate(GROUPS):
    y0 = PAD + r * (S + HEAD + PAD)
    u = frame(udir, F)
    pre = frame(os.path.join(ROOT, f'product_{g}'), F)
    post = frame(os.path.join(ROOT, f'r52fix-product_{g}'), F)
    if u is None or pre is None or post is None:
        d.text((PAD, y0 + 4), f'{label}: 缺帧', fill=(255, 80, 80), font=font)
        continue
    u = u.resize((S, S), Image.LANCZOS)
    pre = pre.resize((S, S), Image.LANCZOS)
    post = post.resize((S, S), Image.LANCZOS)
    a = np.array(pre).astype(np.int16)
    b = np.array(post).astype(np.int16)
    diff = np.abs(b - a).max(2)
    vis = np.zeros((S, S, 3), np.uint8)
    vis[:, :, 0] = np.clip(diff * 3, 0, 255)
    vis[:, :, 1] = np.where(diff > 12, 90, 0)
    d.text((PAD, y0), label, fill=(150, 220, 255), font=font)
    for c, im in enumerate([u, pre, post, Image.fromarray(vis)]):
        img.paste(im, (PAD + c * (S + PAD), y0 + HEAD))
    d.text((PAD, y0 + 18), 't=2.0  (200ms 网格 frame 09)', fill=(140, 140, 160), font=small)

out = os.path.join(ROOT, 'r52fix-compare-sheet.png')
img.save(out)
print(out, img.size)
