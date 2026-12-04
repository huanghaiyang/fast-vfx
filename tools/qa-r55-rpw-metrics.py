#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""r55 / P2-2 · rpw idx19/idx21 逐层七指标比对 + product/legacy 逐位 A/B。

口径与 qa-r52-silver-metrics.py 一致：
  BG=[5,5,8] / tol=12 / lum = 0.2126R+0.7152G+0.0722B / 255
  cover / maskMean / peak / bboxW / bboxH / cx / cy
Unity 真值：docs/unity-ref/rpw_each46/idx19_* / idx21_*（8 帧 0.625..5.0，
            与该目录 root 8 帧同次运行共享随机流 → 只做量级/形状比对，不逐位）。
Web：tmp-r55/rpw/<TAG>_{idx19,idx21}（8 帧同刻）。
"""
import glob, json, os, sys
import numpy as np
from PIL import Image

ROOT = os.getcwd()
UNITY = {
    'idx19': os.path.join(ROOT, 'docs/unity-ref/rpw_each46/idx19_FX_Paladin_Hit_Magic_M'),
    'idx21': os.path.join(ROOT, 'docs/unity-ref/rpw_each46/idx21_Smoke_HarsherAlbedo_Alpha_Sandy'),
}
OURS = {g: os.path.join(ROOT, 'tmp-r55/rpw', f'{t}_{g}')
        for g in UNITY for t in ('product', 'legacy')}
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
        return dict(empty=True, cover=0.0, meanLum=0.0, peak=0.0, bboxW=0.0, bboxH=0.0, cx=0.0, cy=0.0)
    lum = (0.2126 * a[:, :, 0] + 0.7152 * a[:, :, 1] + 0.0722 * a[:, :, 2]) / 255.0
    ys, xs = np.nonzero(m)
    return dict(empty=False, cover=round(n / (a.shape[0] * a.shape[1]), 5),
                meanLum=round(float(lum[m].mean()), 5),
                peak=round(float(lum[m].max()), 5),
                bboxW=round(float(xs.max() - xs.min() + 1) / a.shape[1], 5),
                bboxH=round(float(ys.max() - ys.min() + 1) / a.shape[0], 5),
                cx=round(float(xs.mean()) / a.shape[1], 4),
                cy=round(float(ys.mean()) / a.shape[0], 4))


def bitwise(pa, pb):
    A = np.array(Image.open(pa).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(pb).convert('RGB')).astype(np.int16)
    d = np.abs(A - B).max(2)
    return dict(identical=int((d == 0).all()), sum0=int((d > 0).sum()), maxDelta=int(d.max()))


def ratio(u, o):
    return round(o / u, 3) if (isinstance(u, (int, float)) and u and o is not None and u not in (0, None)) else None


out = {'times': TIMES, 'groups': {}}
lines = []
for g, udir in UNITY.items():
    U = frames(udir)
    lines.append(f'\n===== {g}  (Unity {len(U)} 帧 vs Web 8 帧, t=0.625..5.0) =====')
    lines.append(f'{"t":>5} | {"U cover":>8} {"O cover":>8} {"×":>6} | {"U lum":>7} {"O lum":>7} {"×":>5} | {"U bboxW":>8} {"O bboxW":>8} {"×":>5} | {"U bboxH":>8} {"O bboxH":>8} {"×":>5} | {"U pk":>6} {"O pk":>6}')
    for tag in ('product', 'legacy'):
        O = frames(OURS[g] if tag == 'product' else OURS[g.replace('idx', 'idx')]) if False else frames(os.path.join(ROOT, 'tmp-r55/rpw', f'{tag}_{g}'))
        lines.append(f'--- {tag} ---')
        agg = {k: [] for k in ('cover', 'meanLum', 'bboxW', 'bboxH', 'peak')}
        for i, t in enumerate(TIMES):
            if i >= len(U) or i >= len(O):
                break
            um, om = metrics(U[i]), metrics(O[i])
            row = f'{t:>5} | {um["cover"]:>8} {om["cover"]:>8} {str(ratio(um["cover"], om["cover"])):>6} | {um["meanLum"]:>7} {om["meanLum"]:>7} {str(ratio(um["meanLum"], om["meanLum"])):>5} | {um["bboxW"]:>8} {om["bboxW"]:>8} {str(ratio(um["bboxW"], om["bboxW"])):>5} | {um["bboxH"]:>8} {om["bboxH"]:>8} {str(ratio(um["bboxH"], om["bboxH"])):>5} | {um["peak"]:>6} {om["peak"]:>6}'
            lines.append(row)
            for k in agg:
                if not um.get('empty') and not om.get('empty') and um[k]:
                    agg[k].append(om[k] / um[k])
        means = {k: (round(float(np.mean(v)), 3) if v else None) for k, v in agg.items()}
        lines.append(f'  {tag} 8 帧均值 O/U 倍率: ' + '  '.join(f'{k}={means[k]}' for k in means))
        out['groups'].setdefault(g, {})[tag] = {'perFrame': None, 'ratios': means}

# product vs legacy 逐位
lines.append('\n===== product vs legacyZeroSpeedStretch=1 逐位 diff（fallback on/off 的实际影响） =====')
for g in UNITY:
    ps = sorted(glob.glob(os.path.join(ROOT, f'tmp-r55/rpw/product_{g}/*.png')))
    ls = sorted(glob.glob(os.path.join(ROOT, f'tmp-r55/rpw/legacy_{g}/*.png')))
    rows = [bitwise(p, l) for p, l in zip(ps, ls)]
    ident = sum(r['identical'] for r in rows)
    lines.append(f'{g}: {ident}/{len(rows)} identical, sum(>0)={sum(r["sum0"] for r in rows)}, maxDelta={max(r["maxDelta"] for r in rows)}')
    out['groups'].setdefault(g, {})['abDiff'] = rows
fs = sorted(glob.glob(os.path.join(ROOT, 'tmp-r55/rpw/product_full/*.png')))
ls = sorted(glob.glob(os.path.join(ROOT, 'tmp-r55/rpw/legacy_full/*.png')))
if fs and ls:
    rows = [bitwise(p, l) for p, l in zip(fs, ls)]
    ident = sum(r['identical'] for r in rows)
    lines.append(f'full: {ident}/{len(rows)} identical, sum(>0)={sum(r["sum0"] for r in rows)}, maxDelta={max(r["maxDelta"] for r in rows)}')
    out['abDiffFull'] = rows

os.makedirs(os.path.join(ROOT, 'tmp-r55'), exist_ok=True)
with open(os.path.join(ROOT, 'tmp-r55/rpw-layer-metrics.txt'), 'w', encoding='utf8') as f:
    f.write('\n'.join(lines))
with open(os.path.join(ROOT, 'tmp-r55/rpw-layer-metrics.json'), 'w', encoding='utf8') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print('\n'.join(lines))
print('\nwritten: tmp-r55/rpw-layer-metrics.{txt,json}')
