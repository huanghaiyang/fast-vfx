"""客观亮度统计（与 Unity 参考帧同口径）。

用法:
  python tools/qa-lum.py <dir> [dir2 ...]
每帧:
  meanLum   = 帧内所有像素相对亮度均值 (0~1)，lum = 0.2126R+0.7152G+0.0722B (0~255)
  brightFrac= 亮度 > 60 (0~255) 的像素占比
输出 8 帧均值。另支持 --cmp <dirA> <dirB> 做逐帧像素级比对（MAE / 完全一致像素占比）。
"""
import sys, os
from PIL import Image

def frame_stats(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.tobytes()
    n = w * h
    s = 0.0
    bright = 0
    for i in range(0, len(px), 3):
        r, g, b = px[i], px[i+1], px[i+2]
        l = 0.2126 * r + 0.7152 * g + 0.0722 * b
        s += l
        if l > 60:
            bright += 1
    return s / 255.0 / n, bright / n

def list_png(d):
    return sorted(f for f in os.listdir(d) if f.lower().endswith('.png'))

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--cmp' in sys.argv:
        i = sys.argv.index('--cmp')
        a, b = sys.argv[i+1], sys.argv[i+2]
        fa, fb = list_png(a), list_png(b)
        print(f'cmp {a} vs {b}: {len(fa)} / {len(fb)} frames')
        for x, y in zip(fa, fb):
            ia = Image.open(os.path.join(a, x)).convert('RGB')
            ib = Image.open(os.path.join(b, y)).convert('RGB')
            if ia.size != ib.size:
                ib = ib.resize(ia.size)
            pa, pb = ia.tobytes(), ib.tobytes()
            n = len(pa) // 3
            mae = 0.0
            same = 0
            for k in range(0, len(pa), 3):
                d = abs(pa[k]-pb[k]) + abs(pa[k+1]-pb[k+1]) + abs(pa[k+2]-pb[k+2])
                mae += d / 3.0
                if pa[k] == pb[k] and pa[k+1] == pb[k+1] and pa[k+2] == pb[k+2]:
                    same += 1
            print(f'  {x}: MAE={mae/n:.4f}  samePx={same/n*100:.2f}%')
        return
    for d in args:
        files = list_png(d)
        ml, bf = [], []
        for f in files:
            m, b = frame_stats(os.path.join(d, f))
            ml.append(m); bf.append(b)
        print(f'{d}: frames={len(files)} meanLum={sum(ml)/len(ml):.4f} brightFrac>60={sum(bf)/len(bf):.4f}')

if __name__ == '__main__':
    main()
