#!/usr/bin/env python
# r51 / ROADMAP P1-1 · 量化 qa-r51-quad-projection 的四帧，分离「quad 屏幕几何」与「贴图 alpha 轮廓」
#
# 口径与 qa-grid200-compare.py 完全一致：BG=[5,5,8]、tol=12、
# lum=0.2126R+0.7152G+0.0722B /255、mask=|arr-BG|.max(2)>tol。
# 关键判据：
#   white 帧（alpha 恒 1 纯白贴图）的 bboxW == 「Web quad 屏幕全宽 / 1024」
#   base  帧的 bboxW == 「Web 贴图 alpha 可见区宽度 / 1024」
#   Unity t=0.4 帧的 bboxW == 「Unity 贴图 alpha 可见区宽度 / 1024」
# 若 white 宽度 ≈ Unity bboxW / effR 且 base 宽度偏小 ⇒ alpha 轮廓链问题；
# 若 white 宽度本身就比 Unity 应有大 1.25× ⇒ quad 几何/投影语义问题。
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


def diff12(a_path, b_path):
    a = np.array(Image.open(a_path).convert('RGB')).astype(np.int16)
    b = np.array(Image.open(b_path).convert('RGB')).astype(np.int16)
    d = np.abs(a - b).max(2)
    return dict(gt0=int((d > 0).sum()), gt12=int((d > TOL).sum()), maxDelta=int(d.max()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='tmp-r51/quad-proj2')
    ap.add_argument('--unity', default='docs/unity-ref/holy_trail_solo_grid200/idx17_FuzzAdd_Soft/idx17_FuzzAdd_Soft_01.png')
    ap.add_argument('--out', default='tmp-r51/quad-proj2/metrics.json')
    a = ap.parse_args()

    names = ['base', 'white', 'white_k1_26', 'base_k1_26']
    rows = {}
    for n in names:
        p = os.path.join(a.dir, n + '.png')
        if os.path.exists(p):
            rows[n] = metrics(p)
            rows[n]['vsUnity'] = diff12(p, a.unity)
    u = metrics(a.unity)
    proj = {}
    pj = os.path.join(a.dir, 'projection.json')
    if os.path.exists(pj):
        proj = json.load(open(pj, encoding='utf-8'))

    print('=== Unity t=0.4 (state A) ===')
    print(json.dumps(u, ensure_ascii=False))
    print('')
    print('=== Web 四帧 ===')
    for n in names:
        if n in rows:
            print(n.ljust(14), json.dumps(rows[n], ensure_ascii=False))
    print('')
    if proj:
        print('=== 相机/投影真值 ===')
        for k in ['B', 'fov', 'aspect', 'projM00', 'projM11', 'camPos', 'pxPerWorldX',
                  'pxPerWorldY', 'quadFullPx', 'depthToParticle', 'mapCtor', 'bakeBBox']:
            if k in proj:
                print(' ', k, '=', proj[k])
        print('')
        qpx = proj.get('quadFullPx')
        if qpx:
            print('  Web 理论 quad 全宽(归一化) =', round(qpx / 1024, 5))
        bb = proj.get('bakeBBox') or {}
        if bb.get('w'):
            print('  Unity BakeMesh 四角投影 bboxW =', bb['w'], ' bboxH =', bb['h'])

    if 'white' in rows and 'base' in rows:
        wb = rows['white']['bboxW']
        bb = rows['base']['bboxW']
        print('')
        print('=== 分离判据 ===')
        print('  white(纯 quad) bboxW =', wb, ' base(贴图可见区) bboxW =', bb,
              ' 比值 white/base =', round(wb / bb, 4) if bb else None)
        print('  Unity 可见区 bboxW =', u['bboxW'], ' Web 可见区 bboxW =', bb,
              ' 比值 U/O =', round(u['bboxW'] / bb, 4) if bb else None)
        if proj.get('bakeBBox', {}).get('w'):
            ubw = proj['bakeBBox']['w']
            print('  Unity quad 四角投影宽 =', ubw, ' Web white quad 宽 =', wb,
                  ' 比值 U/Web =', round(ubw / wb, 4) if wb else None)

    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(dict(unity=u, rows=rows, projection=proj), open(a.out, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    print('')
    print('->', a.out)


if __name__ == '__main__':
    main()
