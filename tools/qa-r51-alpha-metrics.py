#!/usr/bin/env python
# r51 / ROADMAP P1-1 · 量化 qa-r51-alpha-chain 的 5 帧，定位「可见 alpha 圆占 quad 0.406 vs Unity 0.514」的幂次来源
#
# 口径与 qa-grid200-compare.py 完全一致：BG=[5,5,8]、tol=12、
# lum=0.2126R+0.7152G+0.0722B /255、mask=|arr-BG|.max(2)>tol。
#
# 5 帧（同一 Chrome 会话、同一 T=0.4、同一 quad 几何、只改 map 内容与 colorSpace）：
#   base          原 Default-Particle 贴图 + 当前 colorSpace(NoColorSpace="")
#   lin           原贴图 + 强制 ""（应与 base 逐位一致，验证基线）
#   srgb          原贴图 + 强制 "srgb"（打开 sRGB→Linear 解码）
#   rgbwhite_srgb RGB 恒白 + 原 alpha（造图时继承 orig 的空 colorSpace）
#   rgbwhite_lin  RGB 恒白 + 原 alpha + 强制 ""（应与 rgbwhite_srgb 逐位一致）
#
# 判据：
#   additive SrcAlpha/One ⇒ delta ∝ src.rgb × src.a
#   Default-Particle 是灰度图(rgb≈a) ⇒ 若 src.rgb 含 texel.rgb：delta ∝ a²；不含：delta ∝ a¹
#   若 rgbWhite 帧 bboxW 命中 Unity(0.15918) ⇒ Web 多乘了一次 texel.rgb 是真根因
import argparse
import json
import os
import numpy as np
from PIL import Image

BG = np.array([5., 5., 8.])
TOL = 12


def metrics(path):
    arr = np.array(Image.open(path).convert('RGB')).astype(np.float64)
    h, w = arr.shape[:2]
    lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]) / 255.0
    mask = np.abs(arr - BG).max(2) > TOL
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return dict(file=os.path.basename(path), empty=True, cover=0., bboxW=0., bboxH=0.,
                    rEq=0., maskMean=0., peak=0., cx=0., cy=0., bytes=os.path.getsize(path))
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    lmask = lum[mask]
    return dict(
        file=os.path.basename(path), empty=False,
        cover=round(float(mask.mean()), 5),
        bboxW=round(float((x1 - x0 + 1) / w), 5),
        bboxH=round(float((y1 - y0 + 1) / h), 5),
        rEq=round(float(np.sqrt(mask.sum() / np.pi)), 2),
        maskMean=round(float(lmask.mean()), 5),
        peak=round(float(lum[mask].max()), 5),
        cx=round(float(xs.mean() / w), 5),
        cy=round(float(ys.mean() / h), 5),
        bytes=os.path.getsize(path),
    )


def diff(a_path, b_path):
    a = np.array(Image.open(a_path).convert('RGB')).astype(np.int16)
    b = np.array(Image.open(b_path).convert('RGB')).astype(np.int16)
    d = np.abs(a - b).max(2)
    return dict(gt0=int((d > 0).sum()), gt12=int((d > TOL).sum()), maxDelta=int(d.max()))


def radial_profile(path, cx, cy, rmax, bins=30):
    a = np.array(Image.open(path).convert('RGB')).astype(np.float64)
    lum = (0.2126 * a[:, :, 0] + 0.7152 * a[:, :, 1] + 0.0722 * a[:, :, 2]) / 255.0
    h, w = lum.shape
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.sqrt((xx - cx * w) ** 2 + (yy - cy * h) ** 2)
    edges = np.linspace(0, rmax, bins + 1)
    out = []
    for i in range(bins):
        sel = (r >= edges[i]) & (r < edges[i + 1])
        out.append(round(float(lum[sel].mean()), 5) if sel.any() else 0.)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='tmp-r51/alpha-chain')
    ap.add_argument('--unity', default='docs/unity-ref/holy_trail_solo_grid200/idx17_FuzzAdd_Soft/idx17_FuzzAdd_Soft_01.png')
    ap.add_argument('--out', default='tmp-r51/alpha-chain/metrics.json')
    a = ap.parse_args()

    names = ['base', 'lin', 'srgb', 'rgbwhite_srgb', 'rgbwhite_lin']
    rows = {}
    for n in names:
        p = os.path.join(a.dir, n + '.png')
        if os.path.exists(p):
            rows[n] = metrics(p)
            rows[n]['vsUnity'] = diff(p, a.unity)
            rows[n]['vsBase'] = diff(p, os.path.join(a.dir, 'base.png'))
    u = metrics(a.unity)
    state = {}
    sj = os.path.join(a.dir, 'state.json')
    if os.path.exists(sj):
        state = json.load(open(sj, encoding='utf-8'))

    lines = []
    def P(s=''):
        print(s); lines.append(s)
    P('=== 渲染状态（决定性） ===')
    P('  map.colorSpace = ' + repr(state.get('map', {}).get('colorSpace'))
      + '   format=' + str(state.get('map', {}).get('format'))
      + '   internalFormat=' + str(state.get('map', {}).get('internalFormat')))
    P('  blending = ' + json.dumps(state.get('blending', {}), ensure_ascii=False))
    P('  defines  = ' + json.dumps(state.get('defines', []), ensure_ascii=False))
    P('  uAlphaCh = ' + json.dumps(state.get('uniforms', {}).get('uAlphaCh'))
      + '   uChannel = ' + json.dumps(state.get('uniforms', {}).get('uChannel')))
    P('  pipeline = ' + json.dumps(state.get('pipeline', {}), ensure_ascii=False))
    P('')
    P('=== Unity t=0.4 (state A) ===')
    P(json.dumps(u, ensure_ascii=False))
    P('')
    P('=== Web 5 帧 ===')
    for n in names:
        if n in rows:
            P(n.ljust(14) + json.dumps(rows[n], ensure_ascii=False))
    P('')
    quad = 0.31055  # quad-proj2 white 帧实测 Web quad 屏幕全宽（归一化）
    P('=== 可见圆 / quad 占比 ===')
    P('  Unity 可见圆 bboxW = ' + str(u['bboxW']) + '   / quad ' + str(quad)
      + ' = ' + str(round(u['bboxW'] / quad, 4)))
    for n in names:
        if n in rows and rows[n]['bboxW']:
            P('  ' + n.ljust(14) + ' bboxW = ' + str(rows[n]['bboxW'])
              + '   / quad = ' + str(round(rows[n]['bboxW'] / quad, 4))
              + '   vsUnity gt12 = ' + str(rows[n]['vsUnity']['gt12']))
    P('')
    P('=== 径向剖面（质心对齐，r/R, R=130px）===')
    for n in ['base', 'srgb', 'rgbwhite_srgb']:
        if n in rows:
            pr = radial_profile(os.path.join(a.dir, n + '.png'), rows[n]['cx'], rows[n]['cy'], 130)
            P('  ' + n.ljust(14) + json.dumps(pr[:12]))
    if os.path.exists(a.unity):
        pr = radial_profile(a.unity, u['cx'], u['cy'], 130)
        P('  Unity'.ljust(16) + json.dumps(pr[:12]))

    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(dict(unity=u, rows=rows, state=state), open(a.out, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    open(a.out.replace('.json', '.txt'), 'w', encoding='utf-8').write('\n'.join(lines))
    P('')
    P('-> ' + a.out)


if __name__ == '__main__':
    main()
