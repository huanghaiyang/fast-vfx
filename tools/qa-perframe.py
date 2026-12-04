"""逐帧亮度/包络探针（qa-lum / qa-bbox 同口径，但逐帧输出，不做 8 帧均值）。

用法: python tools/qa-perframe.py <dir>
输出每帧: frame meanLum bright60 cover maskMean peak bboxW bboxH（按文件名排序）。
"""
import sys, os
from PIL import Image

BG = (0.02 * 255, 0.02 * 255, 0.03 * 255)


def frame_stats(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.tobytes()
    n = w * h
    lum_sum = 0.0
    bright = 0
    minx, miny, maxx, maxy = w, h, -1, -1
    cnt = 0
    peak = 0.0
    mask_lum = 0.0
    for y in range(h):
        for x in range(w):
            i = (y * w + x) * 3
            r, g, b = px[i], px[i + 1], px[i + 2]
            l = 0.2126 * r + 0.7152 * g + 0.0722 * b
            lum_sum += l
            if l > 60:
                bright += 1
            if abs(r - BG[0]) > 12 or abs(g - BG[1]) > 12 or abs(b - BG[2]) > 12:
                cnt += 1
                mask_lum += l
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
                if l > peak: peak = l
    mean = lum_sum / 255.0 / n
    cover = cnt / n
    mask_mean = mask_lum / 255.0 / cnt if cnt else 0.0
    bw = (maxx - minx + 1) / w if cnt else 0.0
    bh = (maxy - miny + 1) / h if cnt else 0.0
    return mean, bright / n, cover, mask_mean, peak / 255.0, bw, bh


def main():
    d = sys.argv[1]
    files = sorted(f for f in os.listdir(d) if f.lower().endswith('.png'))
    print(f'{d}: frames={len(files)}')
    for f in files:
        ml, br, cov, mm, pk, bw, bh = frame_stats(os.path.join(d, f))
        print(f'  {f}: meanLum={ml:.4f} bright60={br:.4f} cover={cov:.4f} maskMean={mm:.4f} peak={pk:.4f} bboxW={bw:.3f} bboxH={bh:.3f}')


if __name__ == '__main__':
    main()
