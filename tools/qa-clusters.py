# 连通域分析：统计掩膜内亮斑个数、平均/最大面积、单帧铺幅。
# 用法：python tools/qa-clusters.py <png> [thresh]
import sys
from PIL import Image

def clusters(path, thr=14):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.load()
    seen = [[False]*w for _ in range(h)]
    comps = []
    for y in range(h):
        for x in range(w):
            if seen[y][x]: continue
            r, g, b = px[x, y]
            lum = 0.2126*r + 0.7152*g + 0.0722*b
            if lum < thr: continue
            stack = [(x, y)]; seen[y][x] = True; area = 0; xs=[]; ys=[]
            while stack:
                cx, cy = stack.pop(); area += 1; xs.append(cx); ys.append(cy)
                for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                    nx, ny = cx+dx, cy+dy
                    if 0<=nx<w and 0<=ny<h and not seen[ny][nx]:
                        rr, gg, bb = px[nx, ny]
                        ll = 0.2126*rr+0.7152*gg+0.0722*bb
                        if ll >= thr:
                            seen[ny][nx] = True; stack.append((nx, ny))
            comps.append((area, min(xs)/w, min(ys)/h, max(xs)/w, max(ys)/h))
    comps.sort(reverse=True)
    print(f"== {path} thr={thr} components={len(comps)} total={sum(c[0] for c in comps)}")
    for c in comps[:12]:
        print(f"  area={c[0]:5d} bbox=({c[1]:.3f},{c[2]:.3f})-({c[3]:.3f},{c[4]:.3f})")

for p in sys.argv[1:]:
    clusters(p)
