# 回归指标（numpy 版，口径与 docs/unity-probe/regression-metrics.py 完全一致）：
#   BG=(0.02,0.02,0.03)*255 容差 12；亮度阈值 60；cover=非背景占比；maskMean=掩膜内亮度均值/255；
#   peak=掩膜内最大亮度/255；bboxW/H=非背景外接框占画幅比例。8 帧：均值，bbox 取最大包络。
# 用法：py -3 tools/regression-l1.py <oursRoot> <slug>[,<slug>...]
#   <oursRoot>/<slug>-full/*.png 与 docs/unity-ref/<slug>_cam46/*.png 对比
import os, sys, json
import numpy as np
from PIL import Image

ROOT = r'D:\sgames\fast-vfx'
BG = np.array([0.02 * 255, 0.02 * 255, 0.03 * 255])
METRICS = ['meanLum', 'bright60', 'cover', 'maskMean', 'peak', 'bboxW', 'bboxH']


def frame_stats(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    mask = (np.abs(a - BG) > 12).any(axis=2)
    cnt = int(mask.sum())
    ys, xs = np.nonzero(mask)
    return {
        'meanLum': float(lum.mean() / 255.0),
        'bright60': float((lum > 60).sum() / (w * h)),
        'cover': cnt / (w * h),
        'maskMean': float(lum[mask].mean() / 255.0) if cnt else 0.0,
        'peak': float(lum[mask].max() / 255.0) if cnt else 0.0,
        'bboxW': float((xs.max() - xs.min() + 1) / w) if cnt else 0.0,
        'bboxH': float((ys.max() - ys.min() + 1) / h) if cnt else 0.0,
    }


def aggregate(d):
    files = sorted(f for f in os.listdir(d) if f.lower().endswith('.png'))
    if not files:
        return None
    per = [frame_stats(os.path.join(d, f)) for f in files]
    agg = {k: (max(p[k] for p in per) if k in ('bboxW', 'bboxH') else float(np.mean([p[k] for p in per])))
           for k in METRICS}
    agg['frames'] = len(files)
    return agg


def main():
    ours_root = sys.argv[1]
    slugs = sys.argv[2].split(',')
    base = json.load(open(os.path.join(ROOT, 'docs/unity-probe/regression-baseline.json'), encoding='utf-8'))
    for slug in slugs:
        ours = aggregate(os.path.join(ours_root, f'{slug}-full'))
        ref = aggregate(os.path.join(ROOT, 'docs/unity-ref', f'{slug}_cam46'))
        if not ours or not ref:
            print(f'{slug}: 缺帧 ours={bool(ours)} ref={bool(ref)}')
            continue
        d = {k: abs(ours[k] - ref[k]) for k in METRICS}
        l1 = sum(d.values())
        old = base['presets'].get(slug, {}).get('full') or {}
        old_l1 = old.get('sumAbs')
        print(f'{slug:26s} L1 {l1:.4f}' + (f' (旧 {old_l1:.4f} → {l1 - old_l1:+.4f})' if old_l1 else ''))
        print('    ' + '  '.join(f'{k} {ours[k]:.4f}/{ref[k]:.4f}' for k in METRICS))


if __name__ == '__main__':
    main()
