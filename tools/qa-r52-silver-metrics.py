#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r52 / ROADMAP P1-2 · 汇总 silver_shootingstar 200ms 逐层同刻比对（r51 新基线）。
输入：4 份 qa-grid200-compare.py 的 report.json（权威七指标 / diffPx / bboxIoU / score）
      + 原始 PNG（补 r49 口径的 cyanPx，定位 idx6 硬边青色方块）。
输出：tmp-r52/silver/summary-<tag>.{txt,json}

用法:
  py -3 tools/qa-grid200-compare.py --unity <dir> --ours <dir> --times <times.json> \
      --out tmp-r52/silver/cmp-product-full --label "r52 full"
  ... 对 full/idx06/idx10/idx12 各跑一次 ...
  py -3 tools/qa-r52-silver-metrics.py --tag product
"""
from PIL import Image
import numpy as np
import argparse, glob, json, os

ap = argparse.ArgumentParser()
ap.add_argument('--tag', default='product')
a = ap.parse_args()
TAG = a.tag
BASE = 'docs/unity-ref/silver_shootingstar_solo_grid200'
UNITY = {
    'full': BASE,
    'idx06': os.path.join(BASE, 'idx06_Clair_Smoke_Galaxy'),
    'idx10': os.path.join(BASE, 'idx10_StarFlareImpact1_soft'),
    'idx12': os.path.join(BASE, 'idx12_Clair_Coaster_Offset'),
}
OURS = {g: f'tmp-r52/silver/{TAG}_{g}' for g in UNITY}
REPORT = {g: f'tmp-r52/silver/cmp-{TAG}-{g}/report.json' for g in UNITY}
BG = np.array([5., 5., 8.])
TOL = 12
KEYS = ['cover', 'maskMean', 'meanLum', 'peak', 'bboxW', 'bboxH']


def cyan(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.int16)
    c = ((arr[:, :, 1] - arr[:, :, 0] > 20) &
         (arr[:, :, 2] - arr[:, :, 0] > 20) &
         (arr[:, :, 1] > 60))
    return int(c.sum())


def stat(vals):
    v = [x for x in vals if x is not None]
    if not v:
        return dict(mean=0., max=0.)
    return dict(mean=float(np.mean(v)), max=float(np.max(v)))


out = {'tag': TAG, 'groups': {}}
lines = []
lines.append(f'r52 / P1-2  silver_shootingstar  200ms same-tick  tag={TAG}')
lines.append('口径: qa-grid200-compare.py (BG=[5,5,8], tol=12) + cyanPx (r49 口径)')
lines.append('')

for g in UNITY:
    rp = REPORT[g]
    if not os.path.exists(rp):
        lines.append(f'!! {g}: 缺 {rp}')
        continue
    rep = json.load(open(rp, encoding='utf8'))
    rows = rep['rows']
    su = rep['summary']
    uf = sorted(glob.glob(os.path.join(UNITY[g], '*.png')))
    of = sorted(glob.glob(os.path.join(OURS[g], '*.png')))
    n = min(len(rows), len(uf), len(of))
    ucy, ocy = [], []
    for i in range(n):
        ucy.append(cyan(uf[i]))
        ocy.append(cyan(of[i]))
    gu = {k: stat([r.get('u_' + k) for r in rows[:n]]) for k in KEYS}
    go = {k: stat([r.get('o_' + k) for r in rows[:n]]) for k in KEYS}
    nonemptyU = [round(r['t'], 1) for r in rows[:n] if (r.get('u_cover') or 0) > 0]
    nonemptyO = [round(r['t'], 1) for r in rows[:n] if (r.get('o_cover') or 0) > 0]
    ratio = {k: (go[k]['mean'] / gu[k]['mean']) if gu[k]['mean'] > 1e-9 else None for k in KEYS}
    worst = sorted(rows[:n], key=lambda r: r.get('score', 0), reverse=True)[:3]
    out['groups'][g] = {
        'unity': gu, 'ours': go, 'ratio': ratio,
        'unityCyan': stat(ucy), 'oursCyan': stat(ocy),
        'nonemptyUnity': nonemptyU, 'nonemptyOurs': nonemptyO,
        'summary': su,
        'worst': [{'t': r['t'], 'score': r.get('score'), 'diffPx': r.get('diffPx'),
                   'bboxIoU': r.get('bboxIoU'), 'u_cover': r.get('u_cover'), 'o_cover': r.get('o_cover'),
                   'u_peak': r.get('u_peak'), 'o_peak': r.get('o_peak')} for r in worst],
    }
    lines.append(f'=== {g} ===  frames={n}  Unity={len(uf)} ours={len(of)}')
    lines.append(f'  Unity 非空 {len(nonemptyU)}/{n} 窗口 [{nonemptyU[0] if nonemptyU else "-"}..{nonemptyU[-1] if nonemptyU else "-"}]'
                 f'   ours 非空 {len(nonemptyO)}/{n}')
    for k in KEYS:
        lines.append(f'  {k:<9s} U mean={gu[k]["mean"]:.5f} max={gu[k]["max"]:.5f}   '
                     f'O mean={go[k]["mean"]:.5f} max={go[k]["max"]:.5f}   O/U={ratio[k] if ratio[k] is not None else float("nan"):.3f}')
    lines.append(f'  cyanPx   U mean={stat(ucy)["mean"]:.0f} max={stat(ucy)["max"]:.0f}   '
                 f'O mean={stat(ocy)["mean"]:.0f} max={stat(ocy)["max"]:.0f}')
    lines.append(f'  meanDiffPx={su["meanDiffPx"]:.1f}  meanAbsDLum={su["meanAbsDLum"]:.5f}  '
                 f'meanIoU={su["meanIoU"]:.4f}  worstScore={su["worstScore"]:.5f}@{su["worstAt"]}  '
                 f'emptyMismatch={su["emptyMismatchTicks"]}')
    lines.append('  worst3: ' + ' | '.join(
        f't={r["t"]} score={r.get("score", 0):.4f} U/O cover={r.get("u_cover", 0):.4f}/{r.get("o_cover", 0):.4f} '
        f'peak={r.get("u_peak", 0):.3f}/{r.get("o_peak", 0):.3f}' for r in worst))
    lines.append('')

lines.append('=== 总览（O/U mean 比值）===')
lines.append(f'{"group":<8s}' + ''.join(f'{k:>12s}' for k in KEYS))
for g, d in out['groups'].items():
    lines.append(f'{g:<8s}' + ''.join(
        f'{(d["ratio"][k] if d["ratio"][k] is not None else float("nan")):>12.3f}' for k in KEYS))

txt = '\n'.join(lines) + '\n'
open(f'tmp-r52/silver/summary-{TAG}.txt', 'w', encoding='utf8').write(txt)
json.dump(out, open(f'tmp-r52/silver/summary-{TAG}.json', 'w', encoding='utf8'),
          ensure_ascii=False, indent=1)
print(txt)
