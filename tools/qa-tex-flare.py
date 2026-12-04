# #2 flare1_flare2 贴图通道深挖：位深/模式、全图与中心 32×32 的 max/mean/高分位覆盖、亮核定位。
# 用法：python tools/qa-tex-flare.py
from PIL import Image
import os, math

ROOT = r"D:\sgames\fast-vfx\public\unity-presets\textures"
FILES = ["flare1_flare2.png", "flare1_flare2_mask.png"]


def stats(px, w, h, x0, y0, x1, y1):
    bands = [[] for _ in range(4)]
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b, a = px[x, y]
            bands[0].append(r); bands[1].append(g); bands[2].append(b); bands[3].append(a)
    out = []
    names = ["R", "G", "B", "A"]
    for i, ch in enumerate(bands):
        ch_sorted = sorted(ch)
        n = len(ch)
        p99 = ch_sorted[int(n * 0.99)]
        out.append(f"{names[i]}:mean={sum(ch)/n/255:.3f} max={max(ch)/255:.3f} p99={p99/255:.3f} cov>.8={sum(1 for v in ch if v>204)/n:.3f}")
    return out


for fn in FILES:
    p = os.path.join(ROOT, fn)
    if not os.path.exists(p):
        print(f"{fn}: MISSING"); continue
    im = Image.open(p)
    w, h = im.size
    print(f"== {fn}  size={w}x{h} mode={im.mode} bits={im.info.get('bits', 'n/a')} extrema={im.getextrema()}")
    rgba = im.convert("RGBA")
    px = rgba.load()
    print("  full : " + " | ".join(stats(px, w, h, 0, 0, w, h)))
    cw, ch = 32, 32
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    print(f"  center {cw}x{ch} @({x0},{y0}): " + " | ".join(stats(px, w, h, x0, y0, x0 + cw, y0 + ch)))
    # 四象限 + 中心十字，看亮核是光斑还是环
    regions = {
        "center": (w//4, h//4, 3*w//4, 3*h//4),
        "top": (0, 0, w, h//4), "bottom": (0, 3*h//4, w, h),
        "left": (0, 0, w//4, h), "right": (3*w//4, 0, w, h),
    }
    for rn, (a, b, c, d) in regions.items():
        bands = [[] for _ in range(4)]
        for y in range(b, d):
            for x in range(a, c):
                r, g, bl, al = px[x, y]
                bands[0].append(r); bands[1].append(g); bands[2].append(bl); bands[3].append(al)
        lum = [0.2126*bands[0][i]+0.7152*bands[1][i]+0.0722*bands[2][i] for i in range(len(bands[0]))]
        print(f"  {rn:7s} lum mean={sum(lum)/len(lum)/255:.3f} max={max(lum)/255:.3f}")
