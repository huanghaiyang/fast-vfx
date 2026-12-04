#!/usr/bin/env python
# r51 / ROADMAP P1-1 · 量化 qa-r51-alpha-scan 的传递函数扫描，找出命中 Unity 的幂次
# 口径同 qa-grid200-compare.py：BG=[5,5,8]、tol=12、lum/255、mask。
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
    return dict(
        file=os.path.basename(path), empty=False,
        cover=round(float(mask.mean()), 5),
        bboxW=round(float((x1 - x0 + 1) / w), 5),
        bboxH=round(float((y1 - y0 + 1) / h), 5),
        rEq=round(float(np.sqrt(mask.sum() / np.pi)), 2),
        maskMean=round(float(lum[mask].mean()), 5),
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


def radial(path, cx, cy, rmax=130, bins=12):
    a = np.array(Image.open(path).convert('RGB')).astype(np.float64)
    lum = (0.2126 * a[:, :, 0] + 0.7152 * a[:, :, 1] + 0.0722 * a[:, :, 2]) / 255.0
    h, w = lum.shape
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.sqrt((xx - cx * w) ** 2 + (yy - cy * h) ** 2)
    edges = np.linspace(0, rmax, bins + 1)
    return [round(float(lum[(r >= edges[i]) & (r < edges[i + 1])].mean()), 5)
            if ((r >= edges[i]) & (r < edges[i + 1])).any() else 0. for i in range(bins)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='tmp-r51/alpha-scan')
    ap.add_argument('--unity', default='docs/unity-ref/holy_trail_solo_grid200/idx17_FuzzAdd_Soft/idx17_FuzzAdd_Soft_01.png')
    ap.add_argument('--out', default='tmp-r51/alpha-scan/metrics.json')
    a = ap.parse_args()
    names = ['base', 'rgb_p0', 'rgb_p045', 'rgb_p05', 'rgb_p06', 'rgb_p1',
             'a_p05', 'a_p1', 'a_p15', 'a_p2']
    rows = {}
    for n in names:
        p = os.path.join(a.dir, n + '.png')
        if os.path.exists(p):
            rows[n] = metrics(p)
            rows[n]['vsUnity'] = diff(p, a.unity)
    u = metrics(a.unity)
    ur = radial(a.unity, u['cx'], u['cy'])
    # 逐格径向 L2 误差（归一化到 Unity 峰值，避免整体幅度干扰形状判定）
    for n in names:
        if n in rows:
            r = radial(os.path.join(a.dir, n + '.png'), rows[n]['cx'], rows[n]['cy'])
            rows[n]['radial'] = r
            ur_n = np.array(ur) / max(ur[0], 1e-6)
            r_n = np.array(r) / max(r[0], 1e-6)
            rows[n]['radialL2'] = round(float(np.sqrt(((r_n - ur_n) ** 2).mean())), 5)

    lines = []
    def P(s=''):
        print(s); lines.append(s)
    P('=== Unity t=0.4 (state A) ===')
    P(json.dumps(u, ensure_ascii=False))
    P('  Unity radial = ' + json.dumps(ur))
    P('')
    P('=== 扫描帧（按 vsUnity gt12 排序）===')
    for n in sorted(names, key=lambda x: rows.get(x, {}).get('vsUnity', {}).get('gt12', 1 << 30)):
        if n in rows:
            r = rows[n]
            P(n.ljust(12) + ' bboxW=' + str(r['bboxW']).ljust(9)
              + ' cover=' + str(r['cover']).ljust(9) + ' peak=' + str(r['peak']).ljust(9)
              + ' gt12=' + str(r['vsUnity']['gt12']).ljust(7)
              + ' maxD=' + str(r['vsUnity']['maxDelta']).ljust(4)
              + ' radialL2=' + str(r['radialL2']))
    P('')
    P('=== 逐帧径向剖面（归一化前 12 格）===')
    P('Unity'.ljust(12) + json.dumps(ur))
    for n in names:
        if n in rows:
            P(n.ljust(12) + json.dumps(rows[n]['radial']))
    P('')
    P('=== 自检：造图链等价性 ===')
    P('  rgb_p1 vs base      = ' + json.dumps(diff(os.path.join(a.dir, 'rgb_p1.png'), os.path.join(a.dir, 'base.png'))))
    P('  a_p1   vs rgb_p0    = ' + json.dumps(diff(os.path.join(a.dir, 'a_p1.png'), os.path.join(a.dir, 'rgb_p0.png'))))
    P('  alpha-chain base vs scan base = ' + json.dumps(
        diff(os.path.join('tmp-r51/alpha-chain', 'base.png'), os.path.join(a.dir, 'base.png'))))

    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(dict(unity=u, unityRadial=ur, rows=rows), open(a.out, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    open(a.out.replace('.json', '.txt'), 'w', encoding='utf-8').write('\n'.join(lines))
    P('')
    P('-> ' + a.out)


if __name__ == '__main__':
    main()
