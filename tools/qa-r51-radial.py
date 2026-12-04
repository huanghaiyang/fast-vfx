#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r51 / ROADMAP P1-1 · holy idx17 SOLO 200ms 同刻「形状 vs 尺寸」取证

不造系数、不凑指标。用三个独立判据回答：
  (1) 径向亮度剖面：Unity / Web 归一化到各自 bbox 半径后形状是否重合
      → 形状重合但绝对半径差 k 倍 ⇒ 纯等比尺寸；剖面本身不同 ⇒ alpha/羽化/贴图链
  (2) 最佳缩放扫描：把 Web 帧以质心为中心按 s 缩放后与 Unity 比 diffPx(>12)，
      若存在明显最优 s≈1.26 且 diffPx 大幅下降 ⇒ 纯尺寸
  (3) 可见区域平均亮度 maskMean 与峰值 peak 对照：若两者相当，则 meanLum 差
      完全来自面积差，不是 alpha 幅度链

口径同 tools/qa-grid200-compare.py：BG=[5,5,8] / tol=12 / lum=0.2126R+0.7152G+0.0722B over 255
用法: /d/ProgramData/anaconda3/python tools/qa-r51-radial.py
产物: tmp-r51/radial.{txt,json}
"""
from PIL import Image
import numpy as np
import glob, os, json

BG = np.array([5., 5., 8.]); TOL = 12
BGL = (0.2126 * BG[0] + 0.7152 * BG[1] + 0.0722 * BG[2]) / 255.0
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
U_DIR = os.path.join(ROOT, 'docs', 'unity-ref', 'holy_trail_solo_grid200', 'idx17_FuzzAdd_Soft')
O_DIR = os.path.join(ROOT, 'tmp-r51', 'holy-solo-ours')
TIMES = json.load(open(os.path.join(ROOT, 'tmp-r44', 'holy_trail-grid200-times.json'), encoding='utf8'))['times']
OUT = os.path.join(ROOT, 'tmp-r51'); os.makedirs(OUT, exist_ok=True)

U = sorted(glob.glob(os.path.join(U_DIR, '*.png')))
O = sorted(glob.glob(os.path.join(O_DIR, '*.png')))
n = min(len(U), len(O), len(TIMES))


def load(p):
    return np.array(Image.open(p).convert('RGB')).astype(np.float64)


def lum_of(a):
    return (0.2126 * a[:, :, 0] + 0.7152 * a[:, :, 1] + 0.0722 * a[:, :, 2]) / 255.0


def mask_of(a):
    return np.abs(a - BG).max(2) > TOL


def radial_profile(a, cx, cy, rmax, bins=40):
    """以 (cx,cy) 为中心，返回每个半径 bin 的 (lum-BGL) 均值与像素数"""
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    l = lum_of(a) - BGL
    edges = np.linspace(0, rmax, bins + 1)
    prof, cnt = [], []
    for i in range(bins):
        m = (r >= edges[i]) & (r < edges[i + 1])
        cnt.append(int(m.sum()))
        prof.append(float(l[m].mean()) if m.any() else 0.0)
    return np.array(prof), np.array(cnt), edges


def scaled(a, s, cx, cy):
    """以 (cx,cy) 为中心把图像放大 s 倍（s>1 = 变大），LANCZOS，质心严格对齐贴回同尺寸画布。

    big 中质心位于 (cx*s, cy*s)。在 big 上从 (sx,sy)=(cx*s-cx, cy*s-cy) 裁出 w×h，
    贴到画布 (0,0) 后，big 的 (cx*s,cy*s) 恰好落在画布 (cx,cy) —— 质心不动。
    s=1 时 sx=sy=0，返回原图（用于 baseline 自检）。
    """
    h, w = a.shape[:2]
    if s == 1.0:
        return a
    im = Image.fromarray(a.astype(np.uint8))
    nw, nh = int(round(w * s)), int(round(h * s))
    big = im.resize((nw, nh), Image.LANCZOS)
    sx, sy = int(round(cx * s - cx)), int(round(cy * s - cy))
    canvas = Image.new('RGB', (w, h), (int(BG[0]), int(BG[1]), int(BG[2])))
    bx0, by0 = max(0, sx), max(0, sy)
    bx1, by1 = min(nw, sx + w), min(nh, sy + h)
    dx0, dy0 = bx0 - sx, by0 - sy
    if bx1 > bx0 and by1 > by0:
        crop = big.crop((bx0, by0, bx1, by1))
        canvas.paste(crop, (dx0, dy0))
    return np.array(canvas).astype(np.float64)


def diff12(u, o):
    d = np.abs(u - o).max(2)
    return int((d > 12).sum()), int((d > 0).sum())


lines, result = [], {'frames': [], 'scaleScan': []}

# ---- (1)(3) 逐帧径向剖面 + maskMean/peak ----
lines.append('=== (1)(3) 逐帧：质心/等效半径/可见区均值/峰值/径向剖面 ===')
lines.append('t     U_r50  O_r50  ratio | U_maskMean O_maskMean | U_peak  O_peak  | U_cx O_cx | profile@r/R')
for i in range(n):
    au, ao = load(U[i]), load(O[i])
    mu, mo = mask_of(au), mask_of(ao)
    lu, lo = lum_of(au), lum_of(ao)
    if not mu.any() or not mo.any():
        continue
    yu, xu = np.where(mu); yo, xo = np.where(mo)
    cux, cuy = float(xu.mean()), float(yu.mean())
    cox, coy = float(xo.mean()), float(yo.mean())
    # 等效半径：mask 像素数与 pi*r^2 相等
    ru = float(np.sqrt(mu.sum() / np.pi)); ro = float(np.sqrt(mo.sum() / np.pi))
    umm, omm = float(lu[mu].mean()), float(lo[mo].mean())
    upk, opk = float(lu.max()), float(lo.max())
    # 归一化径向剖面（各自 bbox 半径 ru/ro），取样 r/R = 0.25,0.5,0.75,1.0
    pu, _, eu = radial_profile(au, cux, cuy, ru * 1.2, 48)
    po, _, eo = radial_profile(ao, cox, coy, ro * 1.2, 48)
    def samp(prof, edges, frac):
        k = int(frac * (len(prof) - 1) / 1.2)
        return round(float(prof[min(k, len(prof) - 1)]), 4)
    su = [samp(pu, eu, f) for f in (0.25, 0.5, 0.75, 1.0)]
    so = [samp(po, eo, f) for f in (0.25, 0.5, 0.75, 1.0)]
    result['frames'].append(dict(t=TIMES[i], U_r=round(ru, 2), O_r=round(ro, 2),
                                 ratio=round(ru / max(ro, 1e-6), 4),
                                 U_maskMean=round(umm, 5), O_maskMean=round(omm, 5),
                                 U_peak=round(upk, 5), O_peak=round(opk, 5),
                                 U_cx=round(cux / au.shape[1], 4), O_cx=round(cox / ao.shape[1], 4),
                                 U_prof=su, O_prof=so))
    lines.append('%-5.1f %-6.1f %-6.1f %-5.3f | %-10.5f %-10.5f | %-7.5f %-7.5f | %.3f %.3f | U%s O%s' % (
        TIMES[i], ru, ro, ru / max(ro, 1e-6), umm, omm, upk, opk,
        cux / au.shape[1], cox / ao.shape[1], su, so))

# ---- (2) 缩放扫描：挑 state A(t=0.4) / state B(t=1.4) / 漂移点(t=3.0) ----
lines.append('\n=== (2) 最佳缩放扫描：Web 帧按 s 放大后与 Unity 同刻比 diffPx(>12) ===')
scan_ticks = [0.4, 1.4, 3.0, 6.0]
ss = [1.0, 1.05, 1.10, 1.15, 1.20, 1.25, 1.26, 1.28, 1.30, 1.35, 1.40]
for t in scan_ticks:
    i = min(range(n), key=lambda k: abs(TIMES[k] - t))
    au, ao = load(U[i]), load(O[i])
    mo = mask_of(ao); yo, xo = np.where(mo)
    cox, coy = float(xo.mean()), float(yo.mean())
    row = {'t': TIMES[i], 'base': None, 'scan': []}
    b12, b0 = diff12(au, ao); row['base'] = {'diff12': b12, 'diff0': b0}
    for s in ss:
        o2 = scaled(ao, s, cox, coy) if s != 1.0 else ao
        d12, d0 = diff12(au, o2)
        row['scan'].append({'s': s, 'diff12': d12, 'diff0': d0})
    best = min(row['scan'], key=lambda x: x['diff12'])
    row['best'] = best
    result['scaleScan'].append(row)
    lines.append(' t=%.1f  base(>12)=%d  best s=%.2f -> %d  (改善 %.1f%%)  全扫描: %s' % (
        TIMES[i], b12, best['s'], best['diff12'], 100 * (b12 - best['diff12']) / max(b12, 1),
        ' '.join('%g:%d' % (x['s'], x['diff12']) for x in row['scan'])))

# ---- 汇总结论（纯数据，不预设）----
ratios = [f['ratio'] for f in result['frames']]
lines.append('\n=== 数据汇总 ===')
lines.append(' 等效半径比 U/O: mean=%.4f  min=%.4f  max=%.4f  std=%.4f  (n=%d)' % (
    float(np.mean(ratios)), float(np.min(ratios)), float(np.max(ratios)), float(np.std(ratios)), len(ratios)))
lines.append(' maskMean U/O 均值: %.5f / %.5f' % (
    float(np.mean([f['U_maskMean'] for f in result['frames']])),
    float(np.mean([f['O_maskMean'] for f in result['frames']]))))
lines.append(' peak      U/O 均值: %.5f / %.5f' % (
    float(np.mean([f['U_peak'] for f in result['frames']])),
    float(np.mean([f['O_peak'] for f in result['frames']]))))

txt = '\n'.join(lines) + '\n'
open(os.path.join(OUT, 'radial.txt'), 'w', encoding='utf8').write(txt)
json.dump(result, open(os.path.join(OUT, 'radial.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=2)
print(txt)
print('产出: tmp-r51/radial.{txt,json}')
