#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r49 / ROADMAP P1-2 · silver_shootingstar 逐层量化归因

与 tools/qa-grid200-compare.py 完全同口径：
  lum = 0.2126R+0.7152G+0.0722B / 255
  mask = |rgb - [5,5,8]|.max(2) > 12   (Unity 清屏色容差)
  cover / maskMean / peak / bboxW/H / cx,cy

额外统计 cyanPx（青色实心方块像素）用于定位 full 里那块明显非 Unity 的青色矩形。

用法: /d/ProgramData/anaconda3/python tools/qa-r49-silver-metrics.py
产物: tmp-r49/silver/metrics.json / metrics.txt / contact-ours.png / contact-unity.png
"""
from PIL import Image, ImageDraw
import numpy as np
import glob, os, json

BG = np.array([5., 5., 8.])
TOL = 12
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OURS = os.path.join(ROOT, 'tmp-r49', 'silver')
U_FULL = os.path.join(ROOT, 'docs', 'unity-ref', 'silver_shootingstar_cam46')
U_SOLO = os.path.join(ROOT, 'docs', 'unity-ref', 'silver_shootingstar_solo_cam46')
OUT = OURS


def metrics(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.float64)
    h, w = arr.shape[:2]
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    mask = np.abs(arr - BG).max(2) > TOL
    ys, xs = np.where(mask)
    # 青色实心方块：G/B 明显高于 R，且足够亮
    cyan = ((arr[:, :, 1] - arr[:, :, 0] > 20) & (arr[:, :, 2] - arr[:, :, 0] > 20)
            & (arr[:, :, 1] > 60))
    base = dict(meanLum=round(float(lum.mean()), 5), cover=0.0, maskMean=0.0,
                peak=round(float(lum.max()), 5), bboxW=0.0, bboxH=0.0,
                cx=0.0, cy=0.0, cyanPx=int(cyan.sum()), empty=True, bbox=(0, 0, 0, 0))
    if len(xs) == 0:
        return base
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    base.update(cover=round(float(mask.mean()), 5),
                maskMean=round(float(lum[mask].mean()), 5),
                bboxW=round(float((x1 - x0 + 1) / w), 5),
                bboxH=round(float((y1 - y0 + 1) / h), 5),
                cx=round(float(xs.mean() / w), 5), cy=round(float(ys.mean() / h), 5),
                empty=False, bbox=(x0, y0, x1, y1))
    return base


def sheet(items, out, cols=4, cell=220):
    rowsn = max(1, (len(items) + cols - 1) // cols)
    img = Image.new('RGB', (cols * cell, rowsn * (cell + 22)), (12, 12, 18))
    d = ImageDraw.Draw(img)
    for i, (label, p) in enumerate(items):
        x, y = (i % cols) * cell, (i // cols) * (cell + 22)
        im = Image.open(p).convert('RGB').resize((cell, cell), Image.LANCZOS)
        img.paste(im, (x, y + 20))
        d.text((x + 3, y + 3), label, fill=(255, 220, 60))
    img.save(out)


layers = sorted(glob.glob(os.path.join(OURS, 'layer_*.png')))
full_p = os.path.join(OURS, 'full.png')
unity_full = sorted(glob.glob(os.path.join(U_FULL, '*.png')))
unity_solo = []
for d in sorted(glob.glob(os.path.join(U_SOLO, '*'))):
    if os.path.isdir(d):
        unity_solo += sorted(glob.glob(os.path.join(d, '*.png')))

rows = []
ours_items = []
for f in layers:
    m = metrics(f)
    rows.append(dict(group='ours-layer', file=os.path.basename(f), **m))
    ours_items.append((os.path.basename(f).replace('.png', ''), f))
fu = metrics(full_p)
rows.append(dict(group='ours-FULL', file='full.png', **fu))
ours_items.append(('FULL', full_p))

unity_items = []
for f in unity_full:
    m = metrics(f)
    rows.append(dict(group='unity-full', file=os.path.basename(f), **m))
    unity_items.append((os.path.basename(f).replace('silver_shootingstar_', 'U'), f))
for f in unity_solo:
    m = metrics(f)
    rows.append(dict(group='unity-solo', file=os.path.relpath(f, U_SOLO).replace('\\', '/'), **m))

# 汇总
ol = [r for r in rows if r['group'] == 'ours-layer']
uf = [r for r in rows if r['group'] == 'unity-full']
us = [r for r in rows if r['group'] == 'unity-solo']
summary = dict(
    ours_layer_count=len(ol),
    ours_nonempty_layers=[r['file'] for r in ol if not r['empty']],
    ours_empty_layers=[r['file'] for r in ol if r['empty']],
    ours_layer_cover_sum=round(float(sum(r['cover'] for r in ol)), 5),
    ours_FULL_cover=fu['cover'], ours_FULL_cyanPx=fu['cyanPx'],
    unity_full_cover=[r['cover'] for r in uf],
    unity_full_meanLum=[r['meanLum'] for r in uf],
    unity_full_empty=[r['file'] for r in uf if r['empty']],
    unity_solo_nonempty=[r['file'] for r in us if not r['empty']],
    top_cover_layers=sorted([(r['file'], r['cover'], r['cyanPx']) for r in ol],
                            key=lambda x: -x[1])[:6],
    cyan_layers=sorted([(r['file'], r['cyanPx']) for r in ol], key=lambda x: -x[1])[:6],
)
with open(os.path.join(OUT, 'metrics.json'), 'w', encoding='utf8') as f:
    json.dump(dict(summary=summary, rows=rows), f, ensure_ascii=False, indent=2)

lines = []
lines.append('=== r49 / P1-2 silver_shootingstar 逐层量化（t=2.0，口径同 qa-grid200-compare.py）===')
lines.append('')
lines.append('--- 我方 14 层 solo ---')
lines.append('%-16s %-9s %-9s %-9s %-9s %-9s %-9s %-9s %s' % (
    'file', 'cover', 'maskMean', 'meanLum', 'peak', 'bboxW', 'bboxH', 'cyanPx', 'empty'))
for r in ol:
    lines.append('%-16s %-9.5f %-9.5f %-9.5f %-9.5f %-9.5f %-9.5f %-9d %s' % (
        r['file'], r['cover'], r['maskMean'], r['meanLum'], r['peak'],
        r['bboxW'], r['bboxH'], r['cyanPx'], 'EMPTY' if r['empty'] else ''))
lines.append('%-16s %-9.5f %-9.5f %-9.5f %-9.5f %-9.5f %-9.5f %-9d' % (
    'FULL', fu['cover'], fu['maskMean'], fu['meanLum'], fu['peak'],
    fu['bboxW'], fu['bboxH'], fu['cyanPx']))
lines.append('')
lines.append('--- Unity 全幅 8 帧（r41 旧 8 帧相位口径，无 -vfxTimes / 绝对时刻）---')
for r in uf:
    lines.append('%-16s cover=%-9.5f maskMean=%-9.5f meanLum=%-9.5f peak=%-9.5f bbox=%-9.5f/%-9.5f %s' % (
        r['file'], r['cover'], r['maskMean'], r['meanLum'], r['peak'],
        r['bboxW'], r['bboxH'], 'EMPTY' if r['empty'] else ''))
lines.append('')
lines.append('--- Unity solo 16 帧（仅 2 层，均 renderMode=None）---')
ne = [r for r in us if not r['empty']]
lines.append('nonempty frames = %d / %d' % (len(ne), len(us)))
for r in ne[:8]:
    lines.append('  %s cover=%.5f' % (r['file'], r['cover']))
lines.append('')
lines.append('--- 汇总 ---')
for k, v in summary.items():
    lines.append('  %-24s %s' % (k, v))
txt = '\n'.join(lines) + '\n'
with open(os.path.join(OUT, 'metrics.txt'), 'w', encoding='utf8') as f:
    f.write(txt)
print(txt)

sheet(ours_items, os.path.join(OUT, 'contact-ours.png'))
sheet(unity_items, os.path.join(OUT, 'contact-unity.png'))
print('产出: metrics.json / metrics.txt / contact-ours.png / contact-unity.png ->', OUT)
