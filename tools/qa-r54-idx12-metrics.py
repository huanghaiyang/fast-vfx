#!/usr/bin/env py -3
# r54 / P1-7 · idx12 残余 12 变体量化（t=2.0 solo，Unity 200ms solo 真值 frame09）
import glob
import json
import os

import numpy as np
from PIL import Image, ImageDraw

OUT = 'tmp-r54/idx12-ab'
UNITY_DIR = 'docs/unity-ref/silver_shootingstar_solo_grid200/idx12_Clair_Coaster_Offset'
BASE_200 = 'tmp-r52/silver/r53fix-product_idx12'
BG = np.array([5., 5., 8.]); TOL = 12
NAMES = ['base', 'aoR', 'aoMask', 'aoWhite', 'mapMask', 'mapWhite', 'oneParticle',
         'additive', 'noCustom1', 'rotY', 'rotX', 'combo']
KEYS = ['cover', 'maskMean', 'meanLum', 'peak', 'bboxW', 'bboxH', 'bright60', 'cx', 'cy']


def metrics(path):
    a = np.array(Image.open(path).convert('RGB')).astype(np.float32)
    h, w = a.shape[:2]
    lum = (0.2126 * a[:, :, 0] + 0.7152 * a[:, :, 1] + 0.0722 * a[:, :, 2]) / 255.
    mask = np.abs(a - BG).max(2) > TOL
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return dict(meanLum=float(lum.mean()), cover=0., maskMean=0., peak=float(lum.max()),
                    bboxW=0., bboxH=0., bright60=float((lum > .6).mean()), cx=0., cy=0.,
                    empty=True, bbox=(0, 0, 0, 0))
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    return dict(meanLum=float(lum.mean()), cover=float(mask.mean()), maskMean=float(lum[mask].mean()),
                peak=float(lum.max()), bboxW=float((x1 - x0 + 1) / w), bboxH=float((y1 - y0 + 1) / h),
                bright60=float((lum > .6).mean()), cx=float(xs.mean() / w), cy=float(ys.mean() / h),
                empty=False, bbox=(x0, y0, x1, y1))


def cyan(path):
    a = np.array(Image.open(path).convert('RGB')).astype(np.int16)
    return int(((a[:, :, 1] - a[:, :, 0] > 20) & (a[:, :, 2] - a[:, :, 0] > 20) & (a[:, :, 1] > 60)).sum())


def iou(b1, b2):
    x0, y0 = max(b1[0], b2[0]), max(b1[1], b2[1]); x1, y1 = min(b1[2], b2[2]), min(b1[3], b2[3])
    if x1 < x0 or y1 < y0:
        return 0.
    inter = (x1 - x0 + 1) * (y1 - y0 + 1)
    s1 = max(0, b1[2] - b1[0] + 1) * max(0, b1[3] - b1[1] + 1)
    s2 = max(0, b2[2] - b2[0] + 1) * max(0, b2[3] - b2[1] + 1)
    return float(inter / max(1, s1 + s2 - inter))


def cmp(pu, po):
    A = np.array(Image.open(pu).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(po).convert('RGB')).astype(np.int16)
    d = np.abs(A - B).max(2)
    return dict(diffPx=int((d > 0).sum()), meanAbsDLum=float(d.mean() / 255.), maxDelta=int(d.max()),
                identical=int(bool((d == 0).all())))


ut = sorted(glob.glob(os.path.join(UNITY_DIR, '*.png')))[9]
U = metrics(ut); U['cyanPx'] = cyan(ut)
L = ['r54 / P1-7  idx12 残余决定性 A/B  (t=2.0 solo, r53 修正几何基线)',
     '候选: 3L 饱和 / 主贴图 / 11 层重叠 / 混合 / Custom1.x=6(×7) / brightness=1.4 / 朝向', '']
L.append('Unity: ' + '  '.join(f'{k}={U[k]:.5f}' if isinstance(U[k], float) else f'{k}={U[k]}' for k in KEYS + ['cyanPx']))
# base 与 200ms 抓帧逐位校验
b200 = sorted(glob.glob(os.path.join(BASE_200, '*.png')))
verify = {}
if len(b200) > 9:
    b = cmp(b200[9], os.path.join(OUT, 'base.png'))
    verify = {'vs_r53fix_frame09': b}
    L.append(f'base vs r53fix-product frame09: diffPx={b["diffPx"]} maxDelta={b["maxDelta"]} identical={b["identical"]}')
L.append('')
L.append(f'{"variant":<14s} ' + ' '.join(f'{k:>9s}' for k in ['cover', 'meanLum', 'peak', 'bboxW', 'bboxH', 'cyanPx', 'diffPx', 'bboxIoU', 'absDLum']))
res = {'unity': {k: U[k] for k in KEYS + ['cyanPx']}, 'verify': verify, 'variants': {}}
for n in NAMES:
    p = os.path.join(OUT, n + '.png')
    if not os.path.exists(p):
        continue
    M = metrics(p); M['cyanPx'] = cyan(p); M.update(cmp(ut, p)); M['bboxIoU'] = iou(U['bbox'], M['bbox'])
    res['variants'][n] = {k: M[k] for k in KEYS + ['cyanPx', 'bboxIoU', 'diffPx', 'meanAbsDLum', 'maxDelta', 'empty', 'bbox']}
    L.append(f'{n:<14s} ' + ' '.join(f'{M[k]:>9.5f}' if k not in ('cyanPx', 'diffPx') else f'{M[k]:>9d}'
                                    for k in ['cover', 'meanLum', 'peak', 'bboxW', 'bboxH', 'cyanPx', 'diffPx', 'bboxIoU', 'meanAbsDLum']))
L.append('')
L.append('=== O/U 比值 (Unity=1) ===')
for n in NAMES:
    if n not in res['variants']:
        continue
    M = res['variants'][n]
    L.append(f'  {n:<14s} ' + '  '.join(f'{k}={(M[k]/U[k] if U[k]>1e-9 else float("nan")):.2f}x'
                                       for k in ['cover', 'meanLum', 'peak', 'bboxW', 'bboxH', 'bright60']))
L.append('')
L.append('=== cyanPx 归因 ===')
for n in NAMES:
    if n in res['variants']:
        L.append(f'  {n:<14s} cyanPx={res["variants"][n]["cyanPx"]:>7d}   (Unity {U["cyanPx"]})')

CELL, cols = 320, 5
items = [('Unity t=2.0', ut)] + [(n, os.path.join(OUT, n + '.png')) for n in NAMES]
rows = (len(items) + cols - 1) // cols
sh = Image.new('RGB', (cols * CELL, rows * (CELL + 22)), (18, 18, 22)); dr = ImageDraw.Draw(sh)
for i, (lb, p) in enumerate(items):
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert('RGB').resize((CELL, CELL), Image.LANCZOS)
    x, y = (i % cols) * CELL, (i // cols) * (CELL + 22)
    sh.paste(im, (x, y + 22)); dr.text((x + 6, y + 5), lb, fill=(235, 235, 235))
sp = os.path.join(OUT, 'ab-sheet.png'); sh.save(sp)
txt = '\n'.join(L)
open(os.path.join(OUT, 'ab-metrics.txt'), 'w', encoding='utf8').write(txt + '\n')
json.dump(res, open(os.path.join(OUT, 'ab-metrics.json'), 'w', encoding='utf8'), indent=1, ensure_ascii=False)
print(txt); print('\nsheet:', sp)
