#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r48 · 200ms 全幅 A/B 复核（depth prepass 修复前后）

三态帧: Unity 真值 / legacyDepthPrepass=1 (r47 基线) / product (r48 修复)
产物:
  - summary.json              逐时刻 score / diffPx / IoU / dLum 统计
  - per-tick core ROI 量化    自动定位「差异 ROI」= 黑椭圆洞所在区域
  - full-ab.png               两时刻 x 四栏全幅证据图
  - core-ab.png               core ROI 三态放大
  - core-curve.png            逐时刻 core min / mean 曲线

纪律: 只做精确逐时刻比对，不做均值/相位/拟合系数凑指标（HANDOFF §9.3）。
"""
import numpy as np
import json
import os
import glob
from PIL import Image, ImageDraw

UNITY = 'docs/unity-ref/holy_trail_grid200'
LEG = 'tmp-r48/grid200-legacy'
PROD = 'tmp-r48/grid200-product'
OUT = 'tmp-r48/grid200-ab'
os.makedirs(OUT, exist_ok=True)
BG = np.array([5., 5., 8.])
TOL = 12.


def frames(d):
    fs = sorted(glob.glob(os.path.join(d, '*.png')))
    return [np.array(Image.open(f).convert('RGB'), dtype=np.float64) for f in fs]


U, L, P = frames(UNITY), frames(LEG), frames(PROD)
assert len(U) == len(L) == len(P) == 30, (len(U), len(L), len(P))
H, W = U[0].shape[:2]


def rows(p):
    return json.load(open(p, encoding='utf-8'))['rows']


rp = rows('tmp-r48/grid200-report-product/report.json')
rl = rows('tmp-r48/grid200-report-legacy/report.json')

# ---------- 1) 逐时刻 report 精确对比 ----------
ticks = []
for a, b in zip(rl, rp):
    assert abs(a['t'] - b['t']) < 1e-9
    ticks.append(dict(
        t=a['t'],
        score_leg=a['score'], score_prod=b['score'], d_score=b['score'] - a['score'],
        diffPx_leg=a['diffPx'], diffPx_prod=b['diffPx'],
        iou_leg=a['bboxIoU'], iou_prod=b['bboxIoU'],
        dLum_leg=a['d_meanLum'], dLum_prod=b['d_meanLum'],
        oLum_leg=a['o_meanLum'], oLum_prod=b['o_meanLum'],
        centroidDx_leg=a['centroidDx'], centroidDx_prod=b['centroidDx'],
        centroidDy_leg=a['centroidDy'], centroidDy_prod=b['centroidDy'],
        emptyMismatch_leg=a['emptyMismatch'], emptyMismatch_prod=b['emptyMismatch'],
    ))

n = len(ticks)
score_imp = sum(1 for x in ticks if x['d_score'] < -1e-9)
score_deg = sum(1 for x in ticks if x['d_score'] > 1e-9)
score_same = n - score_imp - score_deg
dlum_imp = sum(1 for x in ticks if abs(x['dLum_prod']) < abs(x['dLum_leg']) - 1e-9)
dlum_deg = sum(1 for x in ticks if abs(x['dLum_prod']) > abs(x['dLum_leg']) + 1e-9)
dlum_same = n - dlum_imp - dlum_deg
diffpx_changed = sum(1 for x in ticks if x['diffPx_prod'] != x['diffPx_leg'])
iou_changed = sum(1 for x in ticks if x['iou_prod'] != x['iou_leg'])
centroid_changed = sum(1 for x in ticks if x['centroidDx_prod'] != x['centroidDx_leg'] or x['centroidDy_prod'] != x['centroidDy_leg'])
olum_up = sum(1 for x in ticks if x['oLum_prod'] > x['oLum_leg'] + 1e-9)
empty_mismatch = [x['t'] for x in ticks if x['emptyMismatch_prod'] or x['emptyMismatch_leg']]
worst_prod = max(ticks, key=lambda x: x['score_prod'])
best_gain = min(ticks, key=lambda x: x['d_score'])

# ---------- 2) 自动定位差异 ROI（黑椭圆洞所在区域） ----------
accum = np.zeros((H, W), dtype=np.int32)
brighten = 0
total_diff = 0
for l, p in zip(L, P):
    d = np.abs(p - l).max(2)
    m = d > TOL
    accum += m.astype(np.int32)
    total_diff += int(m.sum())
    brighten += int((((p - l).mean(2) > 0) & m).sum())
stable = accum >= 3
ys, xs = np.where(stable)
if len(xs) == 0:
    raise SystemExit('差异 ROI 为空：product 与 legacy 逐位一致，无需复核')
x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
# 向外留 8px 余量
x0 = max(0, x0 - 8); y0 = max(0, y0 - 8); x1 = min(W - 1, x1 + 8); y1 = min(H - 1, y1 + 8)
ROI = (x0, y0, x1, y1)
roi_w, roi_h = x1 - x0 + 1, y1 - y0 + 1
print('差异 ROI =', ROI, 'w/h =', roi_w, roi_h,
      '| 逐帧差异像素合计 =', total_diff,
      '| product 更亮像素占比 = %.4f' % (brighten / max(1, total_diff)))

# ---------- 3) 逐时刻 core ROI 量化 ----------
core = []
for i, (u, l, p) in enumerate(zip(U, L, P)):
    sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
    ul, ll, pl = u[sl], l[sl], p[sl]
    lumf = lambda a: (0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]) / 255.
    lu, llum, lp = lumf(ul), lumf(ll), lumf(pl)
    core.append(dict(t=rp[i]['t'],
                      unity_mean=float(lu.mean()), unity_min=float(lu.min()),
                      leg_mean=float(llum.mean()), leg_min=float(llum.min()),
                      prod_mean=float(lp.mean()), prod_min=float(lp.min()),
                      leg_err=float(np.abs(llum - lu).mean()),
                      prod_err=float(np.abs(lp - lu).mean())))
core_imp = sum(1 for c in core if c['prod_err'] < c['leg_err'] - 1e-9)
core_deg = sum(1 for c in core if c['prod_err'] > c['leg_err'] + 1e-9)
leg_min_all = min(c['leg_min'] for c in core)
prod_min_all = min(c['prod_min'] for c in core)
unity_min_all = min(c['unity_min'] for c in core)

summary = dict(
    frames=n, step=0.2, tol=TOL, roi=[x0, y0, x1, y1],
    score=dict(improved=score_imp, degraded=score_deg, unchanged=score_same,
               leg_worst=max(x['score_leg'] for x in ticks),
               prod_worst=max(x['score_prod'] for x in ticks),
               worstAt=worst_prod['t'], bestGainAt=best_gain['t'],
               bestGain=best_gain['d_score']),
    absDLum=dict(improved=dlum_imp, degraded=dlum_deg, unchanged=dlum_same),
    diffPx_changed_ticks=diffpx_changed,
    bboxIoU_changed_ticks=iou_changed,
    centroid_changed_ticks=centroid_changed,
    oursMeanLum_raised_ticks=olum_up,
    emptyMismatchTicks=empty_mismatch,
    diff_pixels_total=total_diff,
    brighten_ratio=float(brighten / max(1, total_diff)),
    core=dict(toward_unity_ticks=core_imp, away_ticks=core_deg,
              leg_min_all=leg_min_all, prod_min_all=prod_min_all, unity_min_all=unity_min_all),
)
json.dump(dict(summary=summary, ticks=ticks, core=core),
          open(os.path.join(OUT, 'summary.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=2)

print('\n--- 逐时刻 report 对比 ---')
print('score 改善/变差/不变 : %d/%d/%d' % (score_imp, score_deg, score_same))
print('|dLum| 改善/变差/不变: %d/%d/%d' % (dlum_imp, dlum_deg, dlum_same))
print('diffPx 变化时刻 / IoU 变化时刻 / 质心变化时刻 : %d / %d / %d'
      % (diffpx_changed, iou_changed, centroid_changed))
print('oursMeanLum 抬升时刻 : %d/%d' % (olum_up, n))
print('worst score leg -> prod : %.5f -> %.5f' % (summary['score']['leg_worst'], summary['score']['prod_worst']))
print('空帧错配 ticks :', empty_mismatch)
print('\n--- core ROI 逐时刻 ---')
print('product 更贴近 Unity 的时刻 : %d/%d (远离 %d)' % (core_imp, n, core_deg))
print('core min  leg=%.4f  prod=%.4f  unity=%.4f' % (leg_min_all, prod_min_all, unity_min_all))
print('首/中/末 core mean (unity / leg / prod):')
for c in (core[0], core[9], core[16], core[-1]):
    print('  t=%.1f  %.4f / %.4f / %.4f' % (c['t'], c['unity_mean'], c['leg_mean'], c['prod_mean']))

# ---------- 4) 证据图 ----------
def to_img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert('RGB')


def fit(im, w):
    return im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)


def label(draw, xy, text):
    draw.text(xy, text, fill=(235, 235, 240))


# 4a 全幅四栏 x 两时刻
PICK = [9, 16]  # t=2.0, t=3.4 (worstAt)
CW, GAP, PAD = 320, 10, 8
rowh = int(H * CW / W) + 26
canvas = Image.new('RGB', (PAD * 2 + CW * 4 + GAP * 3, PAD * 2 + rowh * len(PICK)), (14, 14, 18))
dr = ImageDraw.Draw(canvas)
for r, i in enumerate(PICK):
    u, l, p = U[i], L[i], P[i]
    diff = np.abs(p - l)
    diff = np.clip(diff * 3.0, 0, 255)
    imgs = [fit(to_img(u), CW), fit(to_img(l), CW), fit(to_img(p), CW), fit(to_img(diff), CW)]
    for c, im in enumerate(imgs):
        x = PAD + c * (CW + GAP)
        y = PAD + r * rowh + 24
        canvas.paste(im, (x, y))
    label(dr, (PAD + 0 * (CW + GAP), PAD + r * rowh + 6), 't=%.1f  UNITY' % rp[i]['t'])
    label(dr, (PAD + 1 * (CW + GAP), PAD + r * rowh + 6), 't=%.1f  LEGACY r47' % rp[i]['t'])
    label(dr, (PAD + 2 * (CW + GAP), PAD + r * rowh + 6), 't=%.1f  PRODUCT r48' % rp[i]['t'])
    label(dr, (PAD + 3 * (CW + GAP), PAD + r * rowh + 6), '|prod-legacy| x3')
canvas.save(os.path.join(OUT, 'full-ab.png'))
print('saved', os.path.join(OUT, 'full-ab.png'))

# 4b core ROI 三态放大
SCALE = 3
cw, ch = roi_w * SCALE, roi_h * SCALE
c2 = Image.new('RGB', (PAD * 2 + cw * 3 + GAP * 2, PAD * 2 + (ch + 24) * len(PICK)), (14, 14, 18))
dr2 = ImageDraw.Draw(c2)
for r, i in enumerate(PICK):
    u, l, p = U[i], L[i], P[i]
    for c, a in enumerate((u, l, p)):
        crop = to_img(a[y0:y1 + 1, x0:x1 + 1]).resize((cw, ch), Image.NEAREST)
        c2.paste(crop, (PAD + c * (cw + GAP), PAD + r * (ch + 24) + 22))
    for c, tag in enumerate(('UNITY', 'LEGACY r47 (hole)', 'PRODUCT r48 (fixed)')):
        label(dr2, (PAD + c * (cw + GAP), PAD + r * (ch + 24) + 5), 't=%.1f  %s' % (rp[i]['t'], tag))
c2.save(os.path.join(OUT, 'core-ab.png'))
print('saved', os.path.join(OUT, 'core-ab.png'))

# 4c 逐时刻 core min / mean 曲线
CW3, CH3 = 1000, 420
c3 = Image.new('RGB', (CW3, CH3), (14, 14, 18))
d3 = ImageDraw.Draw(c3)
LFT, RGT, TOP, BOT = 60, CW3 - 20, 30, CH3 - 40
maxv = max(max(c['unity_mean'], c['leg_mean'], c['prod_mean']) for c in core) * 1.15
def px(t):
    return LFT + (t - rp[0]['t']) / (rp[-1]['t'] - rp[0]['t']) * (RGT - LFT)
def py(v):
    return BOT - v / maxv * (BOT - TOP)
for gv in np.linspace(0, maxv, 6):
    d3.line([(LFT, py(gv)), (RGT, py(gv))], fill=(48, 48, 56), width=1)
    d3.text((4, py(gv) - 6), '%.3f' % gv, fill=(150, 150, 160))
for key, col in (('unity_mean', (120, 200, 255)), ('leg_mean', (255, 120, 110)), ('prod_mean', (120, 235, 150))):
    pts = [(px(c['t']), py(c[key])) for c in core]
    d3.line(pts, fill=col, width=2)
    d3.text((RGT - 150, 8 + list(('unity_mean', 'leg_mean', 'prod_mean')).index(key) * 14),
            key, fill=col)
d3.text((LFT, CH3 - 24), '200ms absolute-time grid  t=0.2..6.0  step=0.2  (core ROI mean luminance)',
        fill=(170, 170, 180))
c3.save(os.path.join(OUT, 'core-curve.png'))
print('saved', os.path.join(OUT, 'core-curve.png'))
print('\n产出 ->', OUT)
