#!/usr/bin/env py -3
# r53 / ROADMAP P1-5 · 量化 tools/qa-r53-idx12-ab.mjs 的 9 个运行时变体
# 口径：qa-grid200-compare.py (BG=[5,5,8], tol=12) + r49 cyanPx
# 参照：Unity idx12 solo t=2.0 = idx12_Clair_Coaster_Offset_09.png
# 同时验证 A/B 的 base 与 r52 200ms 抓帧 frame09 / r53 probe base 逐位吻合。
import glob
import json
import os

import numpy as np
from PIL import Image, ImageDraw

OUT = 'tmp-r53/idx12-ab'
UNITY_DIR = 'docs/unity-ref/silver_shootingstar_solo_grid200/idx12_Clair_Coaster_Offset'
REF_R52 = 'tmp-r52/silver/r52fix-product_idx12/silver_shootingstar_09.png'
REF_PROBE = 'tmp-r53/idx12-probe/base.png'
BG = np.array([5., 5., 8.])
TOL = 12
NAMES = ['base', 'mapWhite', 'aoWhite', 'aoR', 'aoMask', 'mapMask', 'geoHalf', 'cyanColor', 'combo']
KEYS = ['cover', 'maskMean', 'meanLum', 'peak', 'bboxW', 'bboxH', 'bright60', 'cx', 'cy']


def metrics(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.float32)
    h, w = arr.shape[:2]
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    mask = np.abs(arr - BG).max(2) > TOL
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return dict(meanLum=float(lum.mean()), cover=0., maskMean=0., peak=float(lum.max()),
                    bboxW=0., bboxH=0., bright60=float((lum > 0.6).mean()),
                    cx=0., cy=0., empty=True, bbox=(0, 0, 0, 0))
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    return dict(meanLum=float(lum.mean()), cover=float(mask.mean()),
                maskMean=float(lum[mask].mean()), peak=float(lum.max()),
                bboxW=float((x1 - x0 + 1) / w), bboxH=float((y1 - y0 + 1) / h),
                bright60=float((lum > 0.6).mean()),
                cx=float(xs.mean() / w), cy=float(ys.mean() / h), empty=False,
                bbox=(x0, y0, x1, y1))


def cyan(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.int16)
    return int((((arr[:, :, 1] - arr[:, :, 0] > 20) &
                 (arr[:, :, 2] - arr[:, :, 0] > 20) &
                 (arr[:, :, 1] > 60)).sum()))


def bbox_iou(b1, b2):
    x0, y0 = max(b1[0], b2[0]), max(b1[1], b2[1])
    x1, y1 = min(b1[2], b2[2]), min(b1[3], b2[3])
    if x1 < x0 or y1 < y0:
        return 0.
    inter = (x1 - x0 + 1) * (y1 - y0 + 1)
    s1 = max(0, b1[2] - b1[0] + 1) * max(0, b1[3] - b1[1] + 1)
    s2 = max(0, b2[2] - b2[0] + 1) * max(0, b2[3] - b2[1] + 1)
    return float(inter / max(1, s1 + s2 - inter))


def compare(pu, po):
    A = np.array(Image.open(pu).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(po).convert('RGB')).astype(np.int16)
    d = np.abs(A - B).max(2)
    return dict(diffPx=int((d > 0).sum()), meanAbsDLum=float(d.mean() / 255.),
                maxDelta=int(d.max()))


def bitwise(pa, pb):
    A = np.array(Image.open(pa).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(pb).convert('RGB')).astype(np.int16)
    d = np.abs(A - B).max(2)
    return dict(identical=bool((d == 0).all()), sumGt0=int((d > 0).sum()), maxDelta=int(d.max()))


uf = sorted(glob.glob(os.path.join(UNITY_DIR, '*.png')))
unity_t2 = uf[9]
print('Unity t=2.0 参考帧:', unity_t2)

lines = []
lines.append('r53 / P1-5  idx12 Clair_Coaster_Offset  运行时 9 变体决定性 A/B  (t=2.0 solo)')
lines.append('口径: BG=[5,5,8] tol=12; cyanPx = r49 口径; diffPx = (>0).sum()')
lines.append('')

lines.append('=== 口径可信性：base 必须逐位吻合 r52 200ms frame09 与 r53 probe base ===')
for p in [REF_R52, REF_PROBE]:
    if os.path.exists(p):
        lines.append(f'  base vs {p}: {bitwise(os.path.join(OUT, "base.png"), p)}')
lines.append('')

U = metrics(unity_t2)
U['cyanPx'] = cyan(unity_t2)
lines.append('=== Unity 真值 (t=2.0) ===')
lines.append('  ' + '  '.join(f'{k}={U[k]:.5f}' if isinstance(U[k], float) else f'{k}={U[k]}'
                             for k in KEYS + ['cyanPx']))
lines.append('')

res = {'unity': {k: U[k] for k in KEYS + ['cyanPx']}, 'variants': {}}
lines.append('=== 9 变体 ===')
header = f'{"variant":<11s} ' + ' '.join(f'{k:>9s}' for k in ['cover', 'meanLum', 'peak', 'bboxW', 'bboxH', 'cyanPx', 'diffPx', 'bboxIoU', 'absDLum'])
lines.append(header)
for n in NAMES:
    p = os.path.join(OUT, n + '.png')
    if not os.path.exists(p):
        lines.append(f'  !! 缺 {p}')
        continue
    M = metrics(p)
    M['cyanPx'] = cyan(p)
    C = compare(unity_t2, p)
    M['bboxIoU'] = bbox_iou(U['bbox'], M['bbox'])
    M.update(C)
    res['variants'][n] = {k: M[k] for k in KEYS + ['cyanPx', 'bboxIoU', 'diffPx', 'meanAbsDLum', 'maxDelta', 'empty', 'bbox']}
    lines.append(f'{n:<11s} ' + ' '.join(f'{M[k]:>9.5f}' if k not in ('cyanPx', 'diffPx') else f'{M[k]:>9d}'
                                        for k in ['cover', 'meanLum', 'peak', 'bboxW', 'bboxH', 'cyanPx', 'diffPx', 'bboxIoU', 'meanAbsDLum']))
lines.append('')

lines.append('=== O/U 比值（Unity = 1.0）===')
for n in NAMES:
    if n not in res['variants']:
        continue
    M = res['variants'][n]
    ratios = {k: (M[k] / U[k] if U[k] > 1e-9 else float('nan')) for k in ['cover', 'meanLum', 'peak', 'bboxW', 'bboxH', 'bright60']}
    lines.append(f'  {n:<11s} ' + '  '.join(f'{k}={ratios[k]:.2f}x' for k in ratios))
lines.append('')

# 逐变体 vs base 的像素差，验证哪些变体真正生效
lines.append('=== 变体是否真正生效（vs base 的 diffPx / maxDelta）===')
for n in NAMES:
    if n == 'base' or n not in res['variants']:
        continue
    lines.append(f'  {n:<11s} {compare(os.path.join(OUT, "base.png"), os.path.join(OUT, n + ".png"))}')
lines.append('')

# 视觉 sheet：Unity + 9 变体，缩到 320
CELL = 320
cols = 5
items = [('Unity t=2.0', unity_t2)] + [(n, os.path.join(OUT, n + '.png')) for n in NAMES]
rows = (len(items) + cols - 1) // cols
sheet = Image.new('RGB', (cols * CELL, rows * (CELL + 22)), (18, 18, 22))
dr = ImageDraw.Draw(sheet)
for i, (label, p) in enumerate(items):
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert('RGB').resize((CELL, CELL), Image.LANCZOS)
    x, y = (i % cols) * CELL, (i // cols) * (CELL + 22)
    sheet.paste(im, (x, y + 22))
    dr.text((x + 6, y + 5), label, fill=(235, 235, 235))
sheet_path = os.path.join(OUT, 'ab-sheet.png')
sheet.save(sheet_path)

txt = '\n'.join(lines)
open(os.path.join(OUT, 'ab-metrics.txt'), 'w', encoding='utf8').write(txt + '\n')
json.dump(res, open(os.path.join(OUT, 'ab-metrics.json'), 'w', encoding='utf8'), indent=1, ensure_ascii=False)
print(txt)
print('\nsheet:', sheet_path)
