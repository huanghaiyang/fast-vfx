# flare 亮像素布局：核心 blob vs 十字划痕；纯 PIL。
from PIL import Image
import sys, collections

p = sys.argv[1] if len(sys.argv) > 1 else 'public/unity-presets/textures/flare1_flare2.png'
im = Image.open(p).convert('RGB')
w, h = im.size
px = im.load()
pts = []
for y in range(h):
    for x in range(w):
        r, g, b = px[x, y]
        if max(r, g, b) > 230:
            pts.append((x, y))
print('size', w, h, 'bright>230:', len(pts))
if pts:
    xs = [q[0] for q in pts]; ys = [q[1] for q in pts]
    print('bbox x', min(xs), max(xs), 'y', min(ys), max(ys))
    row = collections.Counter(y // 128 for y in ys)
    col = collections.Counter(x // 128 for x in xs)
    print('rows(128bin) top', row.most_common(6))
    print('cols(128bin) top', col.most_common(6))
    cx, cy = w // 2, h // 2
    outside = sum(1 for x, y in pts if abs(x - cx) > 64 or abs(y - cy) > 64)
    print('bright outside center128:', outside)
    # 水平/垂直划痕：过中心的整行/整列亮像素占比
    def line(y):
        return sum(1 for x in range(w) if max(px[x, y]) > 120)
    def vline(x):
        return sum(1 for y in range(h) if max(px[x, y]) > 120)
    print('center row lit:', line(cy), 'center col lit:', vline(cx))
