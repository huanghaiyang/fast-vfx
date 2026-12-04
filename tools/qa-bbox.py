"""Solo 参考帧轮廓/峰值探针：与 qa-lum 同口径，输出非背景掩膜的 bbox 占比、峰值亮度、掩膜内均值。

用法: python tools/qa-bbox.py <dir>
背景按 (0.02,0.02,0.03) 容差判定；掩膜 = 与背景差值大于阈值的像素。
"""
import sys, os
from PIL import Image

BG = (0.02 * 255, 0.02 * 255, 0.03 * 255)


def stats(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.tobytes()
    minx, miny, maxx, maxy = w, h, -1, -1
    n = 0
    lum_sum = 0.0
    peak = 0.0
    for y in range(h):
        for x in range(w):
            i = (y * w + x) * 3
            r, g, b = px[i], px[i + 1], px[i + 2]
            if abs(r - BG[0]) > 12 or abs(g - BG[1]) > 12 or abs(b - BG[2]) > 12:
                n += 1
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
                l = 0.2126 * r + 0.7152 * g + 0.0722 * b
                lum_sum += l
                if l > peak: peak = l
    frac = n / (w * h)
    bbox = (
        (maxx - minx + 1) / w if n else 0,
        (maxy - miny + 1) / h if n else 0,
        minx / w if n else 0, miny / h if n else 0,
        maxx / w if n else 0, maxy / h if n else 0,
    )
    mean = lum_sum / 255.0 / n if n else 0
    return frac, mean, peak / 255.0, bbox


def main():
    d = sys.argv[1]
    files = sorted(f for f in os.listdir(d) if f.lower().endswith('.png'))
    fr, mn, pk = [], [], []
    bw = bh = 0.0
    max_w = max_h = 0.0
    for f in files:
        frac, mean, peak, bbox = stats(os.path.join(d, f))
        fr.append(frac); mn.append(mean); pk.append(peak)
        bw, bh = bbox[0], bbox[1]
        max_w = max(max_w, bw)
        max_h = max(max_h, bh)
    k = len(files) or 1
    # bbox 取 8 帧最大包络（旧版只留末帧，弱带末帧近背景阈值会把宽高打成 0）。
    print(f'{d}: frames={len(files)} maskFrac={sum(fr)/k:.4f} maskMean={sum(mn)/k:.4f} peak={sum(pk)/k:.4f} bboxW={max_w:.3f} bboxH={max_h:.3f}')


if __name__ == '__main__':
    main()
