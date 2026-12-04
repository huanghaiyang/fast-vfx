# 取 #2 solo 最亮像素及 3x3 邻域 RGB（0-255），逐帧打印；并算 Unity/我方逐通道比值。
# 用法: python tools/qa-core-pixels.py <unity_dir> <ours_dir>
import sys, os
from PIL import Image


def brightest(im):
    w, h = im.size
    px = im.load()
    best = (-1, 0, 0)
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y][:3]
            lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
            if lum > best[0]:
                best = (lum, x, y)
    return best


def dump(dir_, label):
    files = sorted(f for f in os.listdir(dir_) if f.lower().endswith('.png'))
    out = []
    for f in files:
        im = Image.open(os.path.join(dir_, f)).convert('RGB')
        w, h = im.size
        px = im.load()
        lum, x, y = brightest(im)
        # 3x3 邻域
        neigh = []
        for dy in (-1, 0, 1):
            row = []
            for dx in (-1, 0, 1):
                xx, yy = min(max(x + dx, 0), w - 1), min(max(y + dy, 0), h - 1)
                row.append(px[xx, yy])
            neigh.append(row)
        r, g, b = px[x, y]
        out.append((f, x, y, (r, g, b), neigh, lum / 255))
        print(f'[{label}] {f} @({x},{y}) core RGB=({r/255:.3f},{g/255:.3f},{b/255:.3f}) lum={lum/255:.3f}')
        for row in neigh:
            print('         ', ['%3d/%3d/%3d' % v for v in row])
    return out


u = dump(sys.argv[1], 'Unity')
o = dump(sys.argv[2], 'ours')

print('\n== 逐帧最亮点逐通道比值 Unity/ours（未 clip 通道才可比） ==')
for (uf, ux, uy, uc, _, ul), (of, ox, oy, oc, _, ol) in zip(u, o):
    ru = [uc[i] / oc[i] if oc[i] > 0 else float('inf') for i in range(3)]
    print(f'{uf} vs {of}: core U={tuple(round(v/255,3) for v in uc)} O={tuple(round(v/255,3) for v in oc)} '
          f'ratio R/G/B={[round(v,3) for v in ru]}')
