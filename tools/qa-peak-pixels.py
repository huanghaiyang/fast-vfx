# 采样参考帧 vs 我方帧的最亮像素 RGB/亮度，看单点峰值构成。
# 用法：python tools/qa-peak-pixels.py <unity_png> <ours_png>
import sys
from PIL import Image

def top(path, n=12):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    vals = []
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            lum = 0.2126*r + 0.7152*g + 0.0722*b
            vals.append((lum, r, g, b, x, y))
    vals.sort(reverse=True)
    print(f"== {path}")
    for lum, r, g, b, x, y in vals[:n]:
        print(f"  ({x:4d},{y:4d}) lum={lum/255:.3f} RGB=({r/255:.3f},{g/255:.3f},{b/255:.3f})")

top(sys.argv[1])
top(sys.argv[2])
