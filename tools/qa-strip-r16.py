"""第十六轮对照条带：上排 Unity cam46 参考，下排我方抓帧（r16 位置链修复后 ours16），8 帧并排。

用法: python tools/qa-strip-r16.py
输出: docs/cmp-holy-r16-full.png 与 docs/cmp-holy-r16-solo-<Name>.png（不入库）
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLUG = 'holy_buff_crystals_aoe'
REF_FULL = os.path.join(ROOT, 'docs', 'unity-ref', f'{SLUG}_cam46')
REF_SOLO = os.path.join(ROOT, 'docs', 'unity-ref', f'{SLUG}_solo_cam46')
OUR = os.path.join(ROOT, f'tmp-{SLUG}-ours16')

CELL = 256
GAP = 6
LABEL = 70
N = 8

SOLOS = [
    'Fire_Flames_Green_add_soft',
    'mat_GOW_Flare_Cross_Add',
    'Flecks_Clipped_Alpha_1',
    'Simple_StarDust_Noise',
    'Geometric_Shield_Border_Add_soft',
    'Add_Glow_1',
    'RandomShape_Rainbow_particle_Alpha_soft',
    'Flecks_Goopy_Alpha',
]


def leaf(d):
    if not os.path.isdir(d):
        return None
    if any(f.lower().endswith('.png') for f in os.listdir(d)):
        return d
    for sub in os.listdir(d):
        r = leaf(os.path.join(d, sub))
        if r:
            return r
    return None


def load(dir_, prefix, i):
    p = os.path.join(dir_, f'{prefix}_{i:02d}.png')
    return Image.open(p).convert('RGB').resize((CELL, CELL))


def build(ref_dir, ref_prefix, our_dir, out_path, label):
    w = LABEL + N * CELL + (N - 1) * GAP
    h = 2 * CELL + GAP
    canvas = Image.new('RGB', (w, h), (18, 18, 22))
    draw = ImageDraw.Draw(canvas)
    for i in range(N):
        x = LABEL + i * (CELL + GAP)
        canvas.paste(load(ref_dir, ref_prefix, i), (x, 0))
        canvas.paste(load(our_dir, SLUG, i), (x, CELL + GAP))
    draw.text((10, CELL // 2 - 6), 'Unity', fill=(220, 220, 220))
    draw.text((10, CELL + GAP + CELL // 2 - 6), 'Ours', fill=(220, 220, 220))
    canvas.save(out_path)
    print('wrote', os.path.relpath(out_path, ROOT), f'[{label}]')


# full
build(leaf(REF_FULL), SLUG, os.path.join(OUR, 'full'),
      os.path.join(ROOT, 'docs', 'cmp-holy-r16-full.png'), 'full')

for d in SOLOS:
    ref = leaf(os.path.join(REF_SOLO, d))
    our = os.path.join(OUR, 'solo', d)
    if not ref or not os.path.isdir(our):
        print('skip', d, 'ref=', bool(ref), 'our=', os.path.isdir(our))
        continue
    build(ref, os.path.basename(ref), our,
          os.path.join(ROOT, 'docs', f'cmp-holy-r16-solo-{d}.png'), d)
