#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r49 / P1-2 · 层级 A/B 逐像素 + 七指标量化
口径同 tools/qa-grid200-compare.py。
用法: /d/ProgramData/anaconda3/python tools/qa-r49-silver-ab-metrics.py
"""
from PIL import Image
import numpy as np
import os, json, glob

BG = np.array([5., 5., 8.]); TOL = 12
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GROUPS = [('product', os.path.join(ROOT, 'tmp-r49', 'silver-ab')),
          ('legacy', os.path.join(ROOT, 'tmp-r49', 'silver-ab-legacy'))]
NAMES = ['full', 'no06', 'no06_10', 'no06_10_12', 'only01']
UNITY = os.path.join(ROOT, 'docs', 'unity-ref', 'silver_shootingstar_cam46')


def metrics(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.float64)
    h, w = arr.shape[:2]
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    mask = np.abs(arr - BG).max(2) > TOL
    ys, xs = np.where(mask)
    cyan = ((arr[:, :, 1] - arr[:, :, 0] > 20) & (arr[:, :, 2] - arr[:, :, 0] > 20) & (arr[:, :, 1] > 60))
    d = dict(meanLum=round(float(lum.mean()), 5), cover=0.0, maskMean=0.0,
             peak=round(float(lum.max()), 5), bboxW=0.0, bboxH=0.0,
             cyanPx=int(cyan.sum()), empty=True)
    if len(xs):
        x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
        d.update(cover=round(float(mask.mean()), 5), maskMean=round(float(lum[mask].mean()), 5),
                 bboxW=round(float((x1 - x0 + 1) / w), 5), bboxH=round(float((y1 - y0 + 1) / h), 5),
                 empty=False)
    return d


def diffpx(p1, p2):
    A = np.array(Image.open(p1).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(p2).convert('RGB')).astype(np.int16)
    if A.shape != B.shape:
        return None
    return int((np.abs(A - B).max(2) > 0).sum()), int((np.abs(A - B).max(2) > 12).sum())


lines = []
result = {}
for gname, gdir in GROUPS:
    result[gname] = {}
    lines.append('\n--- %s (EXTRA_QUERY=%s) ---' % (gname, 'legacyCustomPair=1' if gname == 'legacy' else 'none'))
    lines.append('%-14s %-9s %-9s %-9s %-9s %-9s %-9s %s' % (
        'variant', 'cover', 'maskMean', 'meanLum', 'peak', 'bboxW', 'cyanPx', 'empty'))
    for n in NAMES:
        p = os.path.join(gdir, n + '.png')
        m = metrics(p)
        result[gname][n] = m
        lines.append('%-14s %-9.5f %-9.5f %-9.5f %-9.5f %-9.5f %-9d %s' % (
            n, m['cover'], m['maskMean'], m['meanLum'], m['peak'], m['bboxW'], m['cyanPx'],
            'EMPTY' if m['empty'] else ''))

lines.append('\n--- product vs legacyCustomPair=1 逐像素 ---')
cmp = {}
for n in NAMES:
    p1 = os.path.join(GROUPS[0][1], n + '.png')
    p2 = os.path.join(GROUPS[1][1], n + '.png')
    d = diffpx(p1, p2)
    cmp[n] = d
    lines.append('  %-14s diffPx(>0)=%s  diffPx(>12)=%s' % (n, d[0] if d else 'NA', d[1] if d else 'NA'))
result['product_vs_legacy'] = cmp

lines.append('\n--- Unity 全幅 8 帧参照（r41 旧 8 帧相位，无绝对时刻）---')
uc = []
for f in sorted(glob.glob(os.path.join(UNITY, '*.png'))):
    m = metrics(f)
    uc.append(m['cover'])
    lines.append('  %-32s cover=%.5f meanLum=%.5f' % (os.path.basename(f), m['cover'], m['meanLum']))
lines.append('  Unity cover max=%.5f / ours full=%.5f / ours after removing 06+10+12=%.5f' % (
    max(uc), result['product']['full']['cover'], result['product']['no06_10_12']['cover']))

txt = '\n'.join(lines) + '\n'
out = os.path.join(ROOT, 'tmp-r49', 'silver-ab-report.txt')
with open(out, 'w', encoding='utf8') as f:
    f.write(txt)
with open(os.path.join(ROOT, 'tmp-r49', 'silver-ab-report.json'), 'w', encoding='utf8') as f:
    json.dump(result, f, ensure_ascii=False, indent=2)
print(txt)
print('产出:', out)
