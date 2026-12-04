# 检查目标贴图的通道/alpha 分布：模式、各 band 均值/中心像素/峰值/覆盖率。
# 用法：python tools/qa-tex-inspect.py
from PIL import Image
import os, statistics

ROOT = r"D:\sgames\fast-vfx\public\unity-presets\textures"
FILES = [
    "flare1_flare2.png", "flare1_flare2_mask.png",
    "Tx_Noise_18.png", "Tx_Noise_18_mask.png",
    "Smoke_loop_thingy_alpha2025-05-30.png",
    "Tx_Noise_31.png", "Tx_Noise_31_mask.png",
    "Gradient_Quad02_nomipmap.png", "Gradient_Quad02_nomipmap_mask.png",
]

for fn in FILES:
    p = os.path.join(ROOT, fn)
    if not os.path.exists(p):
        print(f"{fn}: MISSING")
        continue
    im = Image.open(p).convert("RGBA")
    w, h = im.size
    px = im.load()
    bands = [[] for _ in range(4)]
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            bands[0].append(r); bands[1].append(g); bands[2].append(b); bands[3].append(a)
    center = px[w // 2, h // 2]
    parts = []
    names = ["R", "G", "B", "A"]
    for i, ch in enumerate(bands):
        mean = sum(ch) / len(ch) / 255
        mx = max(ch) / 255
        cov = sum(1 for v in ch if v > 127) / len(ch)
        parts.append(f"{names[i]}:mean={mean:.3f} max={mx:.3f} cov>.5={cov:.3f}")
    print(f"{fn}  {w}x{h} | " + " | ".join(parts) + f" | center={center}")
