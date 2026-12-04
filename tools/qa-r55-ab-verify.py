#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""r55 / P2-2 · maxParticles 修复验收：
1) legacyMaxParticles=1 vs 修复前 product 基线逐位一致（A/B 回退协议）
2) r55fix-product vs Unity idx19/21 七指标（收敛验证）
"""
import glob, json, os
import numpy as np
from PIL import Image

ROOT = os.getcwd()
UNITY = {
    'idx19': os.path.join(ROOT, 'docs/unity-ref/rpw_each46/idx19_FX_Paladin_Hit_Magic_M'),
    'idx21': os.path.join(ROOT, 'docs/unity-ref/rpw_each46/idx21_Smoke_HarsherAlbedo_Alpha_Sandy'),
}
BG = np.array([5, 5, 8])
TOL = 12
TIMES = [0.625, 1.25, 1.875, 2.5, 3.125, 3.75, 4.375, 5.0]


def frames(d):
    fs = sorted(glob.glob(os.path.join(d, '*.png')))
    return [np.array(Image.open(f).convert('RGB')).astype(np.float64) for f in fs]


def metrics(a):
    m = np.abs(a - BG).max(2) > TOL
    n = int(m.sum())
    if n == 0:
        return dict(cover=0.0, meanLum=0.0, peak=0.0, bboxW=0.0, bboxH=0.0)
    lum = (0.2126 * a[:, :, 0] + 0.7152 * a[:, :, 1] + 0.0722 * a[:, :, 2]) / 255.0
    ys, xs = np.nonzero(m)
    return dict(cover=round(n / (a.shape[0] * a.shape[1]), 5),
                meanLum=round(float(lum[m].mean()), 5),
                peak=round(float(lum[m].max()), 5),
                bboxW=round(float(xs.max() - xs.min() + 1) / a.shape[1], 5),
                bboxH=round(float(ys.max() - ys.min() + 1) / a.shape[0], 5))


def bitwise(pa, pb):
    A = np.array(Image.open(pa).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(pb).convert('RGB')).astype(np.int16)
    d = np.abs(A - B).max(2)
    return dict(identical=int((d == 0).all()), sum0=int((d > 0).sum()), maxDelta=int(d.max()))


lines = []
# --- 1) A/B 回退：legacy(=修复前行为) vs 修复前 product 基线 ---
lines.append('=== A/B 回退协议：r55fix-legacy vs 修复前 product（应逐位一致） ===')
for g in ['full', 'idx19', 'idx21']:
    ls = sorted(glob.glob(os.path.join(ROOT, f'tmp-r55/rpw/r55fix-legacy_{g}/*.png')))
    ps = sorted(glob.glob(os.path.join(ROOT, f'tmp-r55/rpw/product_{g}/*.png')))
    rows = [bitwise(l, p) for l, p in zip(ls, ps)]
    ident = sum(r['identical'] for r in rows)
    lines.append(f'{g}: {ident}/{len(rows)} identical, sum(>0)={sum(r["sum0"] for r in rows)}, maxDelta={max((r["maxDelta"] for r in rows), default=0)}')

# --- 2) 收敛：r55fix-product vs Unity ---
for g, udir in UNITY.items():
    U = frames(udir)
    lines.append(f'\n=== {g}：修复后（r55fix-product）vs 修复前（product）vs Unity ===')
    for tag in ('r55fix-product', 'product'):
        O = frames(os.path.join(ROOT, 'tmp-r55/rpw', f'{tag}_{g}'))
        agg = {k: [] for k in ('cover', 'meanLum', 'bboxW', 'bboxH')}
        rows = []
        for i, t in enumerate(TIMES):
            if i >= len(U) or i >= len(O):
                break
            um, om = metrics(U[i]), metrics(O[i])
            ratios = {k: (round(om[k] / um[k], 3) if um[k] else None) for k in agg}
            rows.append((t, ratios))
            for k in agg:
                if um[k]:
                    agg[k].append(om[k] / um[k])
        means = {k: (round(float(np.mean(v)), 3) if v else None) for k, v in agg.items()}
        lines.append(f'--- {tag} ---')
        for t, r in rows:
            lines.append(f'  t={t}: cover×={r["cover"]} lum×={r["meanLum"]} bboxW×={r["bboxW"]} bboxH×={r["bboxH"]}')
        lines.append(f'  8 帧均值 O/U: ' + '  '.join(f'{k}={means[k]}' for k in means))

out = '\n'.join(lines)
with open(os.path.join(ROOT, 'tmp-r55/r55-ab-verify.txt'), 'w', encoding='utf8') as f:
    f.write(out)
print(out)
