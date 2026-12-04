# uv 探针帧解码：Assets/Debug/UvProbe.shader 的输出 → 逐顶点 uv0 分量真值分布。
#
# 编码（shader 写死）：R=1 覆盖标记，G=0，A = saturate(uv0[ch] * scale)。
# 数值放在 alpha 通道是为了绕开 URP Linear 色彩空间的 linear→sRGB 编码（RGB 会被 gamma 弯折，
# 直接读 RGB 会把 uv0.w 读高 1.2~1.5 倍）。
#
# 用法：
#   py -3 tools/uv-probe-decode.py .vfx/tmp/uvprobe/w 0.25
#     第 2 个参数是 _ProbeScale（默认 0.25）
import os, sys, glob
from collections import Counter
from PIL import Image

def decode(d, scale=0.25):
    files = sorted(glob.glob(os.path.join(d, '*.png')))
    if not files:
        print(f'[uv] {d} 没有 png'); return
    for f in files:
        im = Image.open(f).convert('RGBA')
        px = im.load()
        w_, h_ = im.size
        cnt = Counter()
        for y in range(h_):
            for x in range(w_):
                r, g, b, a = px[x, y]
                if not (r > 200 and g < 40 and b < 40):   # 只统计被探针着色的像素
                    continue
                cnt[round(a / 255.0 / scale, 3)] += 1
        covered = sum(cnt.values())
        print(f'\n=== {os.path.basename(f)}  {w_}x{h_}  覆盖 {covered} px ({covered / (w_ * h_) * 100:.2f}%) ===')
        if not covered:
            continue
        vals = sorted(cnt)
        tot = covered
        print('  最小 %.3f  中位 %.3f  最大 %.3f  均值 %.3f' % (
            vals[0], vals[len(vals) // 2], vals[-1],
            sum(v * c for v, c in cnt.items()) / tot))
        for v, c in cnt.most_common(10):
            print(f'  uv0 = {v:+.3f}   {c} px ({c / tot * 100:5.1f}%)')

if __name__ == '__main__':
    scale = 0.25
    dirs = []
    for a in sys.argv[1:]:
        if os.path.isdir(a):
            dirs.append(a)
        else:
            scale = float(a)
    for d in dirs:
        decode(d, scale)
