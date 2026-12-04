#!/usr/bin/env py -3
# r53 / P1-5 · 第二轮几何 A/B 量化（口径同 qa-r53-idx12-ab-metrics.py）
import glob
import json
import os

import numpy as np
from PIL import Image, ImageDraw

OUT = 'tmp-r53/idx12-geo-ab'
UNITY_DIR = 'docs/unity-ref/silver_shootingstar_solo_grid200/idx12_Clair_Coaster_Offset'
BG = np.array([5., 5., 8.])
TOL = 12
NAMES = ['base', 'geoAligned', 'geoUnity', 'geoUnityPv', 'geoNoPv', 'geoRotX', 'geoRotY', 'geoRotZ', 'geoRotXp']
KEYS = ['cover', 'maskMean', 'meanLum', 'peak', 'bboxW', 'bboxH', 'bright60', 'cx', 'cy']


def metrics(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.float32)
    h, w = arr.shape[:2]
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    mask = np.abs(arr - BG).max(2) > TOL
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return dict(meanLum=float(lum.mean()), cover=0., maskMean=0., peak=float(lum.max()),
                    bboxW=0., bboxH=0., bright60=float((lum > 0.6).mean()), cx=0., cy=0.,
                    empty=True, bbox=(0, 0, 0, 0))
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    return dict(meanLum=float(lum.mean()), cover=float(mask.mean()), maskMean=float(lum[mask].mean()),
                peak=float(lum.max()), bboxW=float((x1 - x0 + 1) / w), bboxH=float((y1 - y0 + 1) / h),
                bright60=float((lum > 0.6).mean()), cx=float(xs.mean() / w), cy=float(ys.mean() / h),
                empty=False, bbox=(x0, y0, x1, y1))


def cyan(path):
    a = np.array(Image.open(path).convert('RGB')).astype(np.int16)
    return int((((a[:, :, 1] - a[:, :, 0] > 20) & (a[:, :, 2] - a[:, :, 0] > 20) & (a[:, :, 1] > 60)).sum()))


def iou(b1, b2):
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
    return dict(diffPx=int((d > 0).sum()), meanAbsDLum=float(d.mean() / 255.), maxDelta=int(d.max()))


unity_t2 = sorted(glob.glob(os.path.join(UNITY_DIR, '*.png')))[9]
U = metrics(unity_t2); U['cyanPx'] = cyan(unity_t2)
lines = ['r53 / P1-5  idx12 第二轮几何剥离 A/B  (t=2.0 solo)',
         '口径: BG=[5,5,8] tol=12; Unity = idx12_Clair_Coaster_Offset_09.png', '']
lines.append(f'Unity: ' + '  '.join(f'{k}={U[k]:.5f}' if isinstance(U[k], float) else f'{k}={U[k]}'
                                   for k in KEYS + ['cyanPx']))
lines.append('')
lines.append(f'{"variant":<12s} ' + ' '.join(f'{k:>9s}' for k in ['cover', 'meanLum', 'bboxW', 'bboxH', 'cyanPx', 'diffPx', 'bboxIoU', 'absDLum']))
res = {'unity': {k: U[k] for k in KEYS + ['cyanPx']}, 'variants': {}}
for n in NAMES:
    p = os.path.join(OUT, n + '.png')
    if not os.path.exists(p):
        continue
    M = metrics(p); M['cyanPx'] = cyan(p)
    M.update(compare(unity_t2, p)); M['bboxIoU'] = iou(U['bbox'], M['bbox'])
    res['variants'][n] = {k: M[k] for k in KEYS + ['cyanPx', 'bboxIoU', 'diffPx', 'meanAbsDLum', 'maxDelta', 'empty', 'bbox']}
    lines.append(f'{n:<12s} ' + ' '.join(f'{M[k]:>9.5f}' if k not in ('cyanPx', 'diffPx') else f'{M[k]:>9d}'
                                        for k in ['cover', 'meanLum', 'bboxW', 'bboxH', 'cyanPx', 'diffPx', 'bboxIoU', 'meanAbsDLum']))
lines.append('')
lines.append('=== O/U 比值 ===')
for n in NAMES:
    if n not in res['variants']:
        continue
    M = res['variants'][n]
    lines.append(f'  {n:<12s} ' + '  '.join(f'{k}={(M[k]/U[k] if U[k]>1e-9 else float("nan")):.2f}x'
                                           for k in ['cover', 'meanLum', 'peak', 'bboxW', 'bboxH', 'bright60']))
lines.append('')
lines.append('=== 各变体 vs base 是否生效 ===')
for n in NAMES:
    if n == 'base' or n not in res['variants']:
        continue
    lines.append(f'  {n:<12s} {compare(os.path.join(OUT, "base.png"), os.path.join(OUT, n + ".png"))}')

CELL, cols = 320, 5
items = [('Unity t=2.0', unity_t2)] + [(n, os.path.join(OUT, n + '.png')) for n in NAMES]
rows = (len(items) + cols - 1) // cols
sheet = Image.new('RGB', (cols * CELL, rows * (CELL + 22)), (18, 18, 22))
dr = ImageDraw.Draw(sheet)
for i, (label, p) in enumerate(items):
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert('RGB').resize((CELL, CELL), Image.LANCZOS)
    x, y = (i % cols) * CELL, (i // cols) * (CELL + 22)
    sheet.paste(im, (x, y + 22)); dr.text((x + 6, y + 5), label, fill=(235, 235, 235))
sp = os.path.join(OUT, 'geo-sheet.png'); sheet.save(sp)
txt = '\n'.join(lines)
open(os.path.join(OUT, 'geo-metrics.txt'), 'w', encoding='utf8').write(txt + '\n')
json.dump(res, open(os.path.join(OUT, 'geo-metrics.json'), 'w', encoding='utf8'), indent=1, ensure_ascii=False)
print(txt); print('\nsheet:', sp)
