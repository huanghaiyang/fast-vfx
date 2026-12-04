"""第九轮对照条带：上排 Unity cam46 参考，下排我方 R9 1024² 抓帧，8 帧并排。

用法: python tools/qa-strip-r9.py
输出: docs/cmp-csb-r9-full.png 与 docs/cmp-csb-r9-solo-<Name>.png
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF_SOLO = os.path.join(ROOT, 'docs', 'unity-ref', '1_speed_buff_loop_solo_cam46')
REF_FULL = os.path.join(ROOT, 'docs', 'unity-ref', '1_speed_buff_loop_cam46')
OUR = os.path.join(ROOT, 'tmp-final-round9')

CELL = 256
GAP = 6
LABEL = 70
N = 8

STRIPS = {
    'full': {
        'ref_dir': REF_FULL, 'ref_prefix': '1_character_speed_buff_loop',
        'our_dir': os.path.join(OUR, 'full'),
    },
    'Radial': {
        'ref_dir': os.path.join(REF_SOLO, 'Radial_Flare2_add'), 'ref_prefix': 'Radial_Flare2_add',
        'our_dir': os.path.join(OUR, 'solo', 'Radial_Flare2_add'),
    },
    'Smoke': {
        'ref_dir': os.path.join(REF_SOLO, 'Smoke_loop_flipbook_thingy_Clean_alpha_soft'),
        'ref_prefix': 'Smoke_loop_flipbook_thingy_Clean_alpha_soft',
        'our_dir': os.path.join(OUR, 'solo', 'Smoke_loop_flipbook_thingy_Clean_alpha_soft'),
    },
    'Wind': {
        'ref_dir': os.path.join(REF_SOLO, 'Wind_Blade_Pickbook_Add'), 'ref_prefix': 'Wind_Blade_Pickbook_Add',
        'our_dir': os.path.join(OUR, 'solo', 'Wind_Blade_Pickbook_Add'),
    },
    'CS': {
        'ref_dir': os.path.join(REF_SOLO, 'CS_Trail_Wind_soft'), 'ref_prefix': 'CS_Trail_Wind_soft',
        'our_dir': os.path.join(OUR, 'solo', 'CS_Trail_Wind_soft'),
    },
    'Shockwave': {
        'ref_dir': os.path.join(REF_SOLO, 'Desat_Ice_Shockwave_wide_add_Soft_1'),
        'ref_prefix': 'Desat_Ice_Shockwave_wide_add_Soft_1',
        'our_dir': os.path.join(OUR, 'solo', 'Desat_Ice_Shockwave_wide_add_Soft_1'),
    },
    'Fuzz': {
        'ref_dir': os.path.join(REF_SOLO, 'FuzzAlpha'), 'ref_prefix': 'FuzzAlpha',
        'our_dir': os.path.join(OUR, 'solo', 'FuzzAlpha'),
    },
}


def load_ref(ref_dir, prefix, i):
    p = os.path.join(ref_dir, f'{prefix}_{i:02d}.png')
    return Image.open(p).convert('RGB').resize((CELL, CELL))


def load_our(our_dir, i):
    p = os.path.join(our_dir, f'frame_{i:02d}.png')
    return Image.open(p).convert('RGB').resize((CELL, CELL))


def build(spec, out_path):
    w = LABEL + N * CELL + (N - 1) * GAP
    h = 2 * CELL + GAP
    canvas = Image.new('RGB', (w, h), (18, 18, 22))
    draw = ImageDraw.Draw(canvas)
    for i in range(N):
        x = LABEL + i * (CELL + GAP)
        canvas.paste(load_ref(spec['ref_dir'], spec['ref_prefix'], i), (x, 0))
        canvas.paste(load_our(spec['our_dir'], i), (x, CELL + GAP))
    draw.text((10, CELL // 2 - 6), 'Unity', fill=(220, 220, 220))
    draw.text((10, CELL + GAP + CELL // 2 - 6), 'Ours', fill=(220, 220, 220))
    canvas.save(out_path)
    print('wrote', os.path.relpath(out_path, ROOT))


for name, spec in STRIPS.items():
    if name == 'full':
        out = os.path.join(ROOT, 'docs', 'cmp-csb-r9-full.png')
    else:
        out = os.path.join(ROOT, 'docs', f'cmp-csb-r9-solo-{name}.png')
    build(spec, out)
