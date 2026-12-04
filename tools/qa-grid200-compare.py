#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r44 · 200ms 绝对时间网格「精确比对」

逐时刻（不是 8 帧均值）输出：
  diffPx / 双边七指标与 Δ / bbox IoU / 质心偏移 / 空帧错配，
定位「偏离起点」与「最大偏离时刻」，把时序语义偏差（发射起始、flipbook 帧推进、
曲线相位、loop 周期）暴露成可读的时间曲线，而不是拟合系数凑指标（HANDOFF §9.3）。

用法:
  /d/ProgramData/anaconda3/python tools/qa-grid200-compare.py \
      --unity docs/unity-ref/rock_pulsing_wall_grid200 \
      --ours  tmp-r44/rock_pulsing_wall-grid200-ours \
      --times tmp-r44/rock_pulsing_wall-grid200-times.json \
      --out   tmp-r44/rock_pulsing_wall-grid200-report
"""
from PIL import Image, ImageDraw, ImageEnhance
import numpy as np
import glob, os, json, argparse, csv

ap = argparse.ArgumentParser()
ap.add_argument('--unity', required=True, help='Unity 真值帧目录')
ap.add_argument('--ours', required=True, help='我方帧目录')
ap.add_argument('--times', required=True, help='时间表 json（数组或 {"times":[...]}）')
ap.add_argument('--out', required=True, help='报告输出目录')
ap.add_argument('--tol', type=int, default=12, help='背景容差（默认 12）')
ap.add_argument('--bg', default='5,5,8', help='背景 RGB（Unity 清屏色 0.02/0.02/0.03 → 5/5/8）')
ap.add_argument('--label', default='', help='报告标题里的 preset 名')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
BG = np.array([float(x) for x in a.bg.split(',')])


def metrics(arr):
    h, w = arr.shape[:2]
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    mask = np.abs(arr - BG).max(2) > a.tol
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return dict(meanLum=float(lum.mean()), cover=0.0, maskMean=0.0, peak=float(lum.max()),
                    bboxW=0.0, bboxH=0.0, bright60=float((lum > 0.6).mean()),
                    cx=0.0, cy=0.0, empty=True, bbox=(0, 0, 0, 0))
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    return dict(meanLum=float(lum.mean()), cover=float(mask.mean()),
                maskMean=float(lum[mask].mean()), peak=float(lum.max()),
                bboxW=float((x1 - x0 + 1) / w), bboxH=float((y1 - y0 + 1) / h),
                bright60=float((lum > 0.6).mean()),
                cx=float(xs.mean() / w), cy=float(ys.mean() / h), empty=False,
                bbox=(x0, y0, x1, y1))


def bbox_iou(b1, b2):
    x0, y0 = max(b1[0], b2[0]), max(b1[1], b2[1])
    x1, y1 = min(b1[2], b2[2]), min(b1[3], b2[3])
    if x1 < x0 or y1 < y0:
        return 0.0
    inter = (x1 - x0 + 1) * (y1 - y0 + 1)
    s1 = max(0, b1[2] - b1[0] + 1) * max(0, b1[3] - b1[1] + 1)
    s2 = max(0, b2[2] - b2[0] + 1) * max(0, b2[3] - b2[1] + 1)
    return float(inter / max(1, s1 + s2 - inter))


def diff_image(pu, po):
    A = np.array(Image.open(pu).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(po).convert('RGB')).astype(np.int16)
    if A.shape != B.shape:
        B = np.array(Image.fromarray(B.astype(np.uint8)).resize((A.shape[1], A.shape[0]), Image.LANCZOS)).astype(np.int16)
    d = np.abs(A - B).max(2)
    vis = np.zeros((*d.shape, 3), np.uint8)
    vis[:, :, 0] = np.clip(d * 5, 0, 255).astype(np.uint8)
    vis[:, :, 1] = np.where(d > 12, 110, 0).astype(np.uint8)
    return Image.fromarray(vis), int((d > 0).sum())


def draw_curves(rows, out_path):
    W, PH = 1280, 250
    img = Image.new('RGB', (W, PH * 3), (12, 12, 18))
    d = ImageDraw.Draw(img)
    panels = [
        ('meanLum   Unity cyan / ours orange', 'u_meanLum', 'o_meanLum'),
        ('cover     Unity cyan / ours orange', 'u_cover', 'o_cover'),
        ('diffPx    per-tick pixel delta', 'diffPx', None),
    ]
    for k, (title, ku, ko) in enumerate(panels):
        y0 = k * PH
        d.text((12, y0 + 8), title, fill=(255, 220, 60))
        box = (70, y0 + 36, W - 24, y0 + PH - 30)
        d.rectangle(box, outline=(66, 66, 88))
        vu = [r[ku] for r in rows]
        vo = [r[ko] for r in rows] if ko else None
        vmax = max(vu + (vo or [])) or 1.0
        vmax = max(vmax, 1e-6) * 1.12
        n = len(rows)

        def px(i, v):
            x = box[0] + (box[2] - box[0]) * (i / max(1, n - 1))
            y = box[3] - (box[3] - box[1]) * (v / vmax)
            return (x, y)

        if vo:
            d.line([px(i, v) for i, v in enumerate(vu)], fill=(80, 220, 230), width=2)
            d.line([px(i, v) for i, v in enumerate(vo)], fill=(255, 165, 60), width=2)
            d.text((W - 240, y0 + 8), 'cyan=Unity  orange=ours', fill=(170, 170, 190))
        else:
            d.line([px(i, v) for i, v in enumerate(vu)], fill=(240, 90, 90), width=2)
        for i in range(0, n, max(1, n // 8)):
            x = box[0] + (box[2] - box[0]) * (i / max(1, n - 1))
            d.line([(x, box[3]), (x, box[3] + 4)], fill=(120, 120, 140))
            d.text((x - 12, box[3] + 7), '%.1f' % rows[i]['t'], fill=(170, 170, 190))
        d.text((12, y0 + 42), 'max %.4g' % vmax, fill=(150, 150, 170))
    img.save(out_path)


def draw_timeline(rows, out_path, cell=168):
    n = len(rows)
    img = Image.new('RGB', (cell * 3, (cell + 24) * n), (12, 12, 18))
    d = ImageDraw.Draw(img)
    for i, r in enumerate(rows):
        y = i * (cell + 24)
        d.text((6, y + 5), 't=%.1fs diffPx=%d dLum=%+.4f IoU=%.2f%s' % (
            r['t'], r['diffPx'], r['d_meanLum'], r['bboxIoU'],
            '  EMPTY-MISMATCH' if r['emptyMismatch'] else ''), fill=(255, 220, 60))
        for c, key in enumerate(['_up', '_op']):
            im = Image.open(r[key]).convert('RGB').resize((cell, cell), Image.LANCZOS)
            img.paste(im, (c * cell, y + 24))
        di, _ = diff_image(r['_up'], r['_op'])
        img.paste(di.resize((cell, cell), Image.LANCZOS), (2 * cell, y + 24))
    img.save(out_path)


def draw_worst(rows, out_path, S=512):
    r = max(rows, key=lambda x: x['score'])
    img = Image.new('RGB', (S * 3, S + 26), (12, 12, 18))
    d = ImageDraw.Draw(img)
    d.text((6, 5), 'worst t=%.1fs  score=%.4f  diffPx=%d' % (r['t'], r['score'], r['diffPx']), fill=(255, 220, 60))
    di, _ = diff_image(r['_up'], r['_op'])
    for c, (tag, im) in enumerate([('Unity', Image.open(r['_up']).convert('RGB')),
                                   ('ours', Image.open(r['_op']).convert('RGB')),
                                   ('diff x5', di)]):
        img.paste(im.resize((S, S), Image.LANCZOS), (c * S, 26))
        d.text((c * S + 6, 8), tag, fill=(255, 220, 60))
    img.save(out_path)


# ---- 时间表与帧列表 ----
T = json.load(open(a.times, encoding='utf8'))
times = T['times'] if isinstance(T, dict) else T
U = sorted(glob.glob(os.path.join(a.unity, '*.png')))
O = sorted(glob.glob(os.path.join(a.ours, '*.png')))
n = min(len(U), len(O), len(times))
if n == 0:
    raise SystemExit('没有可比帧：unity=%d ours=%d times=%d' % (len(U), len(O), len(times)))
if len(U) != len(O) or len(U) != len(times):
    print('警告：帧数/时间表不齐 unity=%d ours=%d times=%d，按 %d 帧截断' % (len(U), len(O), len(times), n))

rows = []
for i in range(n):
    pu, po = U[i], O[i]
    au = np.array(Image.open(pu).convert('RGB')).astype(np.float64)
    ao = np.array(Image.open(po).convert('RGB')).astype(np.float64)
    mu, mo = metrics(au), metrics(ao)
    du = np.abs(au.astype(np.int16) - ao.astype(np.int16)).max(2) if au.shape == ao.shape else None
    if du is None:
        ao2 = np.array(Image.fromarray(ao.astype(np.uint8)).resize((au.shape[1], au.shape[0]), Image.LANCZOS)).astype(np.int16)
        du = np.abs(au.astype(np.int16) - ao2).max(2)
    dpx = int((du > 0).sum())
    iou = bbox_iou(mu['bbox'], mo['bbox'])
    score = (2.0 * abs(mu['meanLum'] - mo['meanLum']) + abs(mu['cover'] - mo['cover'])
             + 0.5 * abs(mu['maskMean'] - mo['maskMean'])
             + abs(mu['bboxW'] - mo['bboxW']) + abs(mu['bboxH'] - mo['bboxH']))
    rows.append(dict(
        t=float(times[i]), frame=i,
        u_meanLum=round(mu['meanLum'], 5), o_meanLum=round(mo['meanLum'], 5),
        d_meanLum=round(mo['meanLum'] - mu['meanLum'], 5),
        u_cover=round(mu['cover'], 5), o_cover=round(mo['cover'], 5),
        d_cover=round(mo['cover'] - mu['cover'], 5),
        u_maskMean=round(mu['maskMean'], 5), o_maskMean=round(mo['maskMean'], 5),
        u_peak=round(mu['peak'], 5), o_peak=round(mo['peak'], 5),
        u_bboxW=round(mu['bboxW'], 5), o_bboxW=round(mo['bboxW'], 5),
        u_bboxH=round(mu['bboxH'], 5), o_bboxH=round(mo['bboxH'], 5),
        u_bright60=round(mu['bright60'], 5), o_bright60=round(mo['bright60'], 5),
        diffPx=dpx, bboxIoU=round(iou, 4),
        centroidDx=round(mo['cx'] - mu['cx'], 4), centroidDy=round(mo['cy'] - mu['cy'], 4),
        u_empty=mu['empty'], o_empty=mo['empty'],
        emptyMismatch=(mu['empty'] != mo['empty']),
        score=round(score, 5), _up=pu, _op=po))

# ---- 偏离定位 ----
TH = 0.03
first = next((r['t'] for r in rows if r['score'] > TH), None)
worst = max(rows, key=lambda x: x['score'])
empty_ticks = [r['t'] for r in rows if r['emptyMismatch']]
summary = dict(
    label=a.label, frames=n, step=(rows[1]['t'] - rows[0]['t']) if n > 1 else None,
    firstDivergeAt=first, divergeThreshold=TH,
    worstAt=worst['t'], worstScore=worst['score'], worstDiffPx=worst['diffPx'],
    emptyMismatchTicks=empty_ticks,
    meanDiffPx=round(float(np.mean([r['diffPx'] for r in rows])), 1),
    meanAbsDLum=round(float(np.mean([abs(r['d_meanLum']) for r in rows])), 5),
    meanIoU=round(float(np.mean([r['bboxIoU'] for r in rows])), 4),
    unityMeanLum=round(float(np.mean([r['u_meanLum'] for r in rows])), 5),
    oursMeanLum=round(float(np.mean([r['o_meanLum'] for r in rows])), 5),
)

# ---- 输出 ----
cols = [c for c in rows[0].keys() if not c.startswith('_')]
with open(os.path.join(a.out, 'report.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.DictWriter(f, fieldnames=cols)
    w.writeheader()
    for r in rows:
        w.writerow({k: r[k] for k in cols})
with open(os.path.join(a.out, 'report.json'), 'w', encoding='utf8') as f:
    json.dump(dict(summary=summary, rows=[{k: r[k] for k in cols} for r in rows]), f, ensure_ascii=False, indent=2)

draw_curves(rows, os.path.join(a.out, 'curves.png'))
draw_timeline(rows, os.path.join(a.out, 'timeline.png'))
draw_worst(rows, os.path.join(a.out, 'worst.png'))

print('\n=== %s  200ms 逐时刻精确比对（%d 帧）===' % (a.label or 'preset', n))
print('t     | diffPx  | meanLum U/O      | cover U/O       | bboxW U/O      | bboxH U/O      | IoU  | score')
for r in rows:
    print('%-5.1f | %7d | %.4f/%.4f | %.4f/%.4f | %.3f/%.3f | %.3f/%.3f | %.2f | %.4f%s' % (
        r['t'], r['diffPx'], r['u_meanLum'], r['o_meanLum'], r['u_cover'], r['o_cover'],
        r['u_bboxW'], r['o_bboxW'], r['u_bboxH'], r['o_bboxH'], r['bboxIoU'], r['score'],
        '  EMPTY' if r['emptyMismatch'] else ''))
print('\n--- 汇总 ---')
for k, v in summary.items():
    print('  %-20s %s' % (k, v))
print('\n产出: report.csv / report.json / curves.png / timeline.png / worst.png -> %s' % a.out)
