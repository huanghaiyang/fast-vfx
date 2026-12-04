#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
r52 / ROADMAP P1-2 · A/B 回退协议验证（§0 规则 2 / 6）

输入：tmp-r52/silver/ 下的 3 组 200ms 帧
  product_*          = r52 修复前产品基线（08:28 抓，必须保留作 legacy 对照）
  r52fix-legacy_*    = 修复后 + ?legacyAlphaFromGray=1（应逐位复现修复前）
  r52fix-product_*   = 修复后产品路径（应相对 legacy 有语义级改善）
以及 cmp-<tag>-<g>/report.json（qa-grid200-compare.py 的逐时刻报告）。

输出：tmp-r52/silver/ab-verify.txt
  1) 逐位吻合：legacy vs pre-fix 必须 30/30 identical(>0)、maxDelta=0
  2) 语义差异：product vs legacy 必须 0/30 identical、有可观像素差
  3) 逐时刻归因：product 相对 legacy 的 score 改善/变差/持平，变差时刻如实列出
"""
from PIL import Image
import numpy as np
import json, glob, os

ROOT = 'tmp-r52/silver'
GROUPS = ['full', 'idx06', 'idx10', 'idx12']
TAGS = ['product', 'r52fix-legacy', 'r52fix-product']
OUT = os.path.join(ROOT, 'ab-verify.txt')


def frames(tag, g):
    return sorted(glob.glob(os.path.join(ROOT, f'{tag}_{g}', '*.png')))


def bitwise(pa, pb):
    A = np.array(Image.open(pa).convert('RGB')).astype(np.int16)
    B = np.array(Image.open(pb).convert('RGB')).astype(np.int16)
    if A.shape != B.shape:
        return None
    d = np.abs(A - B).max(2)
    return dict(identical=int((d == 0).all()), sum0=int((d > 0).sum()),
                sum12=int((d > 12).sum()), maxDelta=int(d.max()))


def compare_pair(tagA, tagB):
    """返回每个 group 的逐帧统计；逐位吻合要求 identical 全帧成立"""
    res = {}
    for g in GROUPS:
        fa, fb = frames(tagA, g), frames(tagB, g)
        if len(fa) != len(fb) or not fa:
            res[g] = dict(error=f'frames {len(fa)} vs {len(fb)}')
            continue
        rows = [bitwise(x, y) for x, y in zip(fa, fb)]
        if any(r is None for r in rows):
            res[g] = dict(error='shape mismatch')
            continue
        res[g] = dict(
            frames=len(rows),
            identical=int(sum(r['identical'] for r in rows)),
            sum0=int(sum(r['sum0'] for r in rows)),
            sum12=int(sum(r['sum12'] for r in rows)),
            maxDelta=max(r['maxDelta'] for r in rows),
        )
    return res


lines = []
lines.append('r52 / P1-2  A/B 回退协议验证  (BG=[5,5,8], 1024x1024, 30 ticks x 4 groups)')
lines.append('')

pairs = [
    ('legacy-vs-prefix   (期望逐位吻合)', 'r52fix-legacy', 'product'),
    ('product-vs-legacy  (期望有语义差异)', 'r52fix-product', 'r52fix-legacy'),
    ('product-vs-prefix  (修复净效果)', 'r52fix-product', 'product'),
]
allres = {}
for title, ta, tb in pairs:
    r = compare_pair(ta, tb)
    allres[(ta, tb)] = r
    lines.append(f'=== {title} ===')
    for g in GROUPS:
        d = r[g]
        if 'error' in d:
            lines.append(f'  {g:<7s} ERROR {d["error"]}')
        else:
            lines.append(f'  {g:<7s} frames={d["frames"]:2d} identical(>0)={d["identical"]:2d}/{d["frames"]:2d} '
                         f'sum(>0)={d["sum0"]:>9d} sum(>12)={d["sum12"]:>9d} maxDelta={d["maxDelta"]:>3d}')
    lines.append('')

# ---- 逐时刻归因：product 相对 legacy 的 score / meanLum / cover / IoU ----
lines.append('=== 逐时刻 score 归因（product 相对 legacy，负值=改善）===')
attrib = {}
for g in GROUPS:
    rp = os.path.join(ROOT, f'cmp-r52fix-product-{g}', 'report.json')
    rl = os.path.join(ROOT, f'cmp-r52fix-legacy-{g}', 'report.json')
    if not (os.path.exists(rp) and os.path.exists(rl)):
        lines.append(f'  {g}: 缺 report.json，跳过')
        continue
    P = json.load(open(rp, encoding='utf8'))
    L = json.load(open(rl, encoding='utf8'))
    pr, lr = P['rows'], L['rows']
    better = worse = same = 0
    wticks, bticks = [], []
    dScore, dIoU, dAbsLum = [], [], []
    for p, l in zip(pr, lr):
        ds = p['score'] - l['score']
        dScore.append(ds)
        dIoU.append(p['bboxIoU'] - l['bboxIoU'])
        dAbsLum.append(abs(p['d_meanLum']) - abs(l['d_meanLum']))
        if ds < -1e-6:
            better += 1; bticks.append(p['t'])
        elif ds > 1e-6:
            worse += 1; wticks.append((p['t'], round(ds, 5), p['u_cover'], p['o_cover'], l['o_cover']))
        else:
            same += 1
    sp, sl = P['summary'], L['summary']
    lines.append(f'  --- {g} ---  改善 {better:2d} / 变差 {worse:2d} / 持平 {same:2d}  (共 {len(pr)})')
    lines.append(f'    meanDiffPx   legacy={sl["meanDiffPx"]:.1f}  product={sp["meanDiffPx"]:.1f}')
    lines.append(f'    meanAbsDLum  legacy={sl["meanAbsDLum"]:.5f}  product={sp["meanAbsDLum"]:.5f}')
    lines.append(f'    meanIoU      legacy={sl["meanIoU"]:.4f}  product={sp["meanIoU"]:.4f}   worstScore legacy={sl["worstScore"]:.5f} product={sp["worstScore"]:.5f}')
    lines.append(f'    oursMeanLum  legacy={sl["oursMeanLum"]:.5f}  product={sp["oursMeanLum"]:.5f}   unity={sp["unityMeanLum"]:.5f}')
    lines.append(f'    emptyMismatch legacy={sl["emptyMismatchTicks"]}  product={sp["emptyMismatchTicks"]}')
    lines.append(f'    mean(dScore)={np.mean(dScore):+.5f}  mean(dIoU)={np.mean(dIoU):+.4f}  mean(d|dLum|)={np.mean(dAbsLum):+.5f}')
    if wticks:
        lines.append(f'    变差时刻 (t, dScore, U_cover, O_cover_product, O_cover_legacy): {wticks}')
    lines.append('')
    attrib[g] = dict(better=better, worse=worse, same=same, worseTicks=wticks,
                     meanDScore=float(np.mean(dScore)), meanDIoU=float(np.mean(dIoU)))

txt = '\n'.join(lines) + '\n'
open(OUT, 'w', encoding='utf8').write(txt)
json.dump({'pairs': {f'{a}|{b}': v for (a, b), v in allres.items()}, 'attrib': attrib},
          open(os.path.join(ROOT, 'ab-verify.json'), 'w', encoding='utf8'),
          ensure_ascii=False, indent=1)
print(txt)
