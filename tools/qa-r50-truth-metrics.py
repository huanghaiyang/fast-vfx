#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r50 / ROADMAP P5-5 + P5-6 · 新补 Unity 200ms 逐层 solo 真值的七指标量化

口径与 tools/qa-grid200-compare.py 完全一致：
  lum = 0.2126R+0.7152G+0.0722B / 255
  mask = |rgb - [5,5,8]|.max(2) > 12
输出每个组（全幅 / 每个 idxNN_ 子目录）的 30 时刻曲线与汇总，
用于回答 P1-1（holy_trail idx17 幅度）与 P1-2（silver idx6/10/12 该不该画、画多大）。

用法: /d/ProgramData/anaconda3/python tools/qa-r50-truth-metrics.py
产物: tmp-r50/truth-metrics.{json,txt}
"""
from PIL import Image
import numpy as np
import glob, os, json

BG = np.array([5., 5., 8.]); TOL = 12
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(ROOT, 'docs', 'unity-ref')
OUT = os.path.join(ROOT, 'tmp-r50')
os.makedirs(OUT, exist_ok=True)
DIRS = ['holy_trail_solo_grid200', 'silver_shootingstar_solo_grid200']


def metrics(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.float64)
    h, w = arr.shape[:2]
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    mask = np.abs(arr - BG).max(2) > TOL
    ys, xs = np.where(mask)
    cyan = ((arr[:, :, 1] - arr[:, :, 0] > 20) & (arr[:, :, 2] - arr[:, :, 0] > 20)
            & (arr[:, :, 1] > 60))
    d = dict(meanLum=round(float(lum.mean()), 5), cover=0.0, maskMean=0.0,
             peak=round(float(lum.max()), 5), bboxW=0.0, bboxH=0.0,
             cx=0.0, cy=0.0, cyanPx=int(cyan.sum()), empty=True)
    if len(xs):
        x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
        d.update(cover=round(float(mask.mean()), 5),
                 maskMean=round(float(lum[mask].mean()), 5),
                 bboxW=round(float((x1 - x0 + 1) / w), 5),
                 bboxH=round(float((y1 - y0 + 1) / h), 5),
                 cx=round(float(xs.mean() / w), 5), cy=round(float(ys.mean() / h), 5),
                 empty=False)
    return d


result = {}
lines = []
for d in DIRS:
    base = os.path.join(REF, d)
    tp = os.path.join(base, 'times.json')
    if not os.path.exists(tp):
        lines.append('缺失 times.json: ' + base); continue
    times = json.load(open(tp, encoding='utf8'))['times']
    subdirs = sorted([x for x in glob.glob(os.path.join(base, 'idx*')) if os.path.isdir(x)])
    groups = [('FULL', base)] + [(os.path.basename(x), x) for x in subdirs]
    result[d] = {'times': times, 'groups': {}}
    lines.append('\n===== %s  (%d 时刻 t=[%s..%s]) =====' % (d, len(times), times[0], times[-1]))
    for name, gdir in groups:
        pngs = sorted(glob.glob(os.path.join(gdir, '*.png')))[:len(times)]
        rows = [dict(t=float(times[i]) if i < len(times) else None, **metrics(p))
                for i, p in enumerate(pngs)]
        ne = [r for r in rows if not r['empty']]
        summary = dict(
            frames=len(rows), nonempty=len(ne),
            firstNonemptyT=ne[0]['t'] if ne else None,
            lastNonemptyT=ne[-1]['t'] if ne else None,
            coverMax=max([r['cover'] for r in rows], default=0),
            coverMean=round(float(np.mean([r['cover'] for r in rows])), 5),
            meanLumMax=max([r['meanLum'] for r in rows], default=0),
            peakMax=max([r['peak'] for r in rows], default=0),
            bboxWMax=max([r['bboxW'] for r in rows], default=0),
            cyanPxMax=max([r['cyanPx'] for r in rows], default=0),
        )
        result[d]['groups'][name] = dict(summary=summary, rows=rows)
        lines.append('\n--- %s ---' % name)
        lines.append('  汇总 %s' % json.dumps(summary, ensure_ascii=False))
        lines.append('  t     cover    maskMean  meanLum  peak     bboxW    bboxH    cyanPx  empty')
        for r in rows:
            lines.append('  %-5.1f %-8.5f %-9.5f %-8.5f %-8.5f %-8.5f %-8.5f %-7d %s' % (
                r['t'] or -1, r['cover'], r['maskMean'], r['meanLum'], r['peak'],
                r['bboxW'], r['bboxH'], r['cyanPx'], 'EMPTY' if r['empty'] else ''))

txt = '\n'.join(lines) + '\n'
with open(os.path.join(OUT, 'truth-metrics.txt'), 'w', encoding='utf8') as f:
    f.write(txt)
with open(os.path.join(OUT, 'truth-metrics.json'), 'w', encoding='utf8') as f:
    json.dump(result, f, ensure_ascii=False, indent=2)
print(txt)
print('产出: tmp-r50/truth-metrics.{txt,json}')
