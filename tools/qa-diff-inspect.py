"""诊断 seed 偶发差帧：定位差异像素数量/最大 delta/空间包络/是否贴边。"""
import sys, os
from PIL import Image

a, b = sys.argv[1], sys.argv[2]
fa = sorted(f for f in os.listdir(a) if f.endswith('.png'))
fb = sorted(f for f in os.listdir(b) if f.endswith('.png'))
for x, y in zip(fa, fb):
    ia = Image.open(os.path.join(a, x)).convert('RGB')
    ib = Image.open(os.path.join(b, y)).convert('RGB')
    pa, pb = ia.tobytes(), ib.tobytes()
    w, h = ia.size
    diffs = []
    maxd = 0
    for k in range(0, len(pa), 3):
        d = max(abs(pa[k]-pb[k]), abs(pa[k+1]-pb[k+1]), abs(pa[k+2]-pb[k+2]))
        if d > 2:
            px = (k // 3) % w
            py = (k // 3) // w
            diffs.append((px, py, d))
            maxd = max(maxd, d)
    if diffs:
        xs = [d[0] for d in diffs]; ys = [d[1] for d in diffs]
        print(f'{x}: diffPx={len(diffs)} maxCh={maxd} bbox=({min(xs)},{min(ys)})-({max(xs)},{max(ys)}) '
              f'w={max(xs)-min(xs)+1} h={max(ys)-min(ys)+1}')
        # delta 分布
        buckets = {'>20': 0, '6-20': 0, '3-5': 0}
        for _, _, d in diffs:
            if d > 20: buckets['>20'] += 1
            elif d > 5: buckets['6-20'] += 1
            else: buckets['3-5'] += 1
        print(f'   delta buckets: {buckets}')
    else:
        print(f'{x}: diffPx=0')
