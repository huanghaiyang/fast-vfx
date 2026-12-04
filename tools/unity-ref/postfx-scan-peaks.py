# 扫描 Unity 参考帧 #2 solo：峰值像素 RGB、纯白/高亮占比、bright>60 占比。
# 用法：python tools/unity-ref/postfx-scan-peaks.py <dir-with-pngs>
import sys, os, glob
from PIL import Image

def scan(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    top = []
    white = 0
    hi = 0          # max channel >= 240
    bright = 0      # lum > 0.6*255
    lum_sum = 0.0
    n = w * h
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            lum = 0.2126*r + 0.7152*g + 0.0722*b
            lum_sum += lum
            if r >= 255 and g >= 255 and b >= 255:
                white += 1
            if max(r, g, b) >= 240:
                hi += 1
            if lum > 0.6*255:
                bright += 1
            top.append((lum, r, g, b, x, y))
    top.sort(reverse=True)
    print(f"== {os.path.basename(path)}  {w}x{h}")
    for lum, r, g, b, x, y in top[:6]:
        print(f"   ({x:4d},{y:4d}) lum={lum/255:.3f} RGB=({r/255:.3f},{g/255:.3f},{b/255:.3f})")
    print(f"   meanLum={lum_sum/n/255:.4f} bright>60={bright/n:.4f} hi(>=240)={hi/n:.4f} white255={white/n:.5f}")

for p in sorted(glob.glob(os.path.join(sys.argv[1], "*.png"))):
    scan(p)
