# A/B 后处理对比：postfx=0 与 postfx=1 两组 #2 solo 帧，逐帧统计峰值/亮度/高亮占比。
# 阈值口径（与既有 bright>60 基线一致）：相对亮度 lum = 0.2126R+0.7152G+0.0722B（0..255），
# bright>60 = lum > 60（即 > 0.235）。另报纯 255 白核占比与 top 像素 RGB。
# 用法：python tools/unity-ref/ab-postfx-compare.py <dir0> <dir1> <out.json>
import sys, os, glob, json, statistics
from PIL import Image

THRESH = 60.0

def scan_dir(path):
    frames = []
    for p in sorted(glob.glob(os.path.join(path, "*.png"))):
        im = Image.open(p).convert("RGB")
        w, h = im.size
        px = im.load()
        top = []
        white = hi = bright = 0
        lum_sum = 0.0
        n = w * h
        for y in range(h):
            for x in range(w):
                r, g, b = px[x, y]
                lum = 0.2126*r + 0.7152*g + 0.0722*b
                lum_sum += lum
                if lum > THRESH: bright += 1
                if max(r, g, b) >= 240: hi += 1
                if r >= 255 and g >= 255 and b >= 255: white += 1
                top.append((lum, r, g, b, x, y))
        top.sort(reverse=True)
        pl, pr, pg, pb, px0, py0 = top[0]
        frames.append({
            "file": os.path.basename(p),
            "meanLum": round(lum_sum/n/255, 4),
            "bright_gt60": round(bright/n, 4),
            "hi_ge240": round(hi/n, 4),
            "white255": round(white/n, 5),
            "peak": {"lum": round(pl/255, 4),
                     "rgb": [round(pr/255, 3), round(pg/255, 3), round(pb/255, 3)],
                     "xy": [px0, py0]},
        })
    return frames

def agg(frames, key):
    vals = [f[key] for f in frames]
    return round(statistics.mean(vals), 4) if vals else None

def main():
    d0, d1, out = sys.argv[1], sys.argv[2], sys.argv[3]
    f0, f1 = scan_dir(d0), scan_dir(d1)
    report = {
        "threshold": "lum > 60/255 (~0.235); lum=0.2126R+0.7152G+0.0722B",
        "dir_postfx0": d0,
        "dir_postfx1": d1,
        "frames0": f0,
        "frames1": f1,
        "summary": {},
    }
    for key in ("meanLum", "bright_gt60", "hi_ge240", "white255"):
        a, b = agg(f0, key), agg(f1, key)
        report["summary"][key] = {
            "postfx0": a, "postfx1": b,
            "delta_1_minus_0": None if (a is None or b is None) else round(b - a, 4),
        }
    p0 = [f["peak"]["lum"] for f in f0]
    p1 = [f["peak"]["lum"] for f in f1]
    report["summary"]["peakLum"] = {
        "postfx0": round(max(p0), 4) if p0 else None,
        "postfx1": round(max(p1), 4) if p1 else None,
    }
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    print(json.dumps(report["summary"], ensure_ascii=False, indent=2))
    print("written:", out)

if __name__ == "__main__":
    main()
