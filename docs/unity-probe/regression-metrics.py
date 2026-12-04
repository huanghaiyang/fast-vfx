# ③ 回归基线指标聚合：Unity 参考帧 / 我方当前帧 / r21 历史基线（统一后首次基线）三列对照。
# 口径与 tools/qa-lum.py、tools/qa-bbox.py、tools/qa-perframe.py 一致：
#   BG=(0.02,0.02,0.03) 容差 12；亮度阈值 60；cover=非背景占比；maskMean=掩膜内亮度均值；
#   peak=最亮像素归一化；bboxW/H=非背景外接框占画幅比例（8 帧最大包络，qa-bbox 口径）。
# 聚合：meanLum/bright60/cover/maskMean/peak 取 8 帧均值；bboxW/bboxH 取 8 帧最大包络。
import json, os, sys
from PIL import Image

ROOT = r'D:\sgames\fast-vfx'
REF = os.path.join(ROOT, 'docs', 'unity-ref')
OURS = os.path.join(ROOT, 'docs', 'unity-probe', 'regression-ours')
OUT_JSON = os.path.join(ROOT, 'docs', 'unity-probe', 'regression-baseline.json')

BG = (0.02 * 255, 0.02 * 255, 0.03 * 255)
METRICS = ['meanLum', 'bright60', 'cover', 'maskMean', 'peak', 'bboxW', 'bboxH']

# r0 §11 表：语义统一后首次基线（我方 O21，5276 dev，seed1234，1024²）。无 meanLum/bright60 历史值。
R21 = {
    'embers': {
        'full': {'cover': 0.0010, 'maskMean': 0.1363, 'peak': 0.4042, 'bboxW': 0.920, 'bboxH': 0.779},
        'solo': {'cover': 0.0027, 'maskMean': 0.1257, 'peak': 0.4011, 'bboxW': 0.932, 'bboxH': 0.741},
    },
    'deathice_tripleconefrezing': {
        'full': {'cover': 0.0017, 'maskMean': 0.0656, 'peak': 0.2904, 'bboxW': 0.244, 'bboxH': 0.124},
        'solo': {'cover': 0.0000, 'maskMean': 0.0784, 'peak': 0.1019, 'bboxW': 0.110, 'bboxH': 0.019},
    },
    'aoe_spear_sword_blue': {
        'full': {'cover': 0.4981, 'maskMean': 0.2671, 'peak': 0.9653, 'bboxW': 1.000, 'bboxH': 1.000},
        'solo': {'cover': 0.0000, 'maskMean': 0.0000, 'peak': 0.0000, 'bboxW': 0.000, 'bboxH': 0.000},
    },
    'mini_shock_nova_buff': {
        'full': {'cover': 0.2201, 'maskMean': 0.3125, 'peak': 0.9003, 'bboxW': 1.000, 'bboxH': 0.718},
        'solo': {'cover': 0.0735, 'maskMean': 0.3391, 'peak': 0.9271, 'bboxW': 0.323, 'bboxH': 0.330},
    },
    'curse_debuff': {
        'full': {'cover': 0.0060, 'maskMean': 0.1199, 'peak': 0.2549, 'bboxW': 0.138, 'bboxH': 0.128},
        'solo': {'cover': 0.0174, 'maskMean': 0.0993, 'peak': 0.1814, 'bboxW': 1.000, 'bboxH': 0.614},
    },
}

PRESETS = [
    ('embers', 'Embers', 'Flecks_Shiny_Additive', 'force/velocityOL'),
    ('deathice_tripleconefrezing', 'DeathIce_TripleConeFrezing', 'trail_SHINY_1', 'trail'),
    ('aoe_spear_sword_blue', '4) AoE Spear_sword Blue', 'Lightning_Sword_thingy_dark_fres_alpha', 'mesh/Stretched（优先项）'),
    ('mini_shock_nova_buff', '10) Mini Shock Nova Buff', 'FuzzAdd_Soft', 'flipbook（TAS 顶替）'),
    ('curse_debuff', '5) Curse Debuff', 'DefaultHDParticleMaterial', '普通 sprite'),
    # 补帧轮：Unity 参考帧已补齐，solo 未渲，仅做全幅双机位方向判定。
    ('simple_flames', 'Simple_Flames', 'Fire_Flames_v2_add_soft', '火焰 / 未判方向'),
    ('vortex', 'Vortex', 'Water_Vortrex_Fill_2__Alpha', '涡旋 / 未判方向'),
]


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
    return {'meanLum': mean, 'bright60': bright / n, 'cover': cover,
            'maskMean': mask_mean, 'peak': peak / 255.0, 'bboxW': bw, 'bboxH': bh}


def aggregate(directory):
    if not os.path.isdir(directory):
        return None
    files = sorted(f for f in os.listdir(directory) if f.lower().endswith('.png'))
    if not files:
        return None
    per = [frame_stats(os.path.join(directory, f)) for f in files]
    agg = {}
    for k in METRICS:
        vals = [p[k] for p in per]
        agg[k] = max(vals) if k in ('bboxW', 'bboxH') else sum(vals) / len(vals)
    agg['frames'] = len(files)
    agg['perFrame'] = per
    return agg


def deviation(ours, unity):
    if ours is None or unity is None:
        return None
    diffs = {k: abs(ours[k] - unity[k]) for k in METRICS}
    return {'perMetric': diffs, 'sumAbs': round(sum(diffs.values()), 4)}


def main():
    result = {'seed': 1234, 'res': 1024, 'note': 'bg=(0.02,0.02,0.03) tol12; bbox 为 8 帧最大包络；其余为 8 帧均值', 'presets': {}}
    for slug, prefab, solo, kind in PRESETS:
        doc_path = os.path.join(ROOT, 'public', 'unity-presets', 'effects', f'{slug}.vfx.json')
        doc = json.load(open(doc_path, encoding='utf-8'))
        unity_auto = aggregate(os.path.join(REF, f'{slug}_auto'))
        unity_cam = aggregate(os.path.join(REF, f'{slug}_cam46'))
        ours_full = aggregate(os.path.join(OURS, f'{slug}-full'))
        ours_solo = aggregate(os.path.join(OURS, f'{slug}-solo'))
        result['presets'][slug] = {
            'kind': kind,
            'prefab': prefab,
            'objects': len(doc['objects']),
            'duration': doc.get('duration'),
            'camera': doc.get('camera'),
            'soloLayer': solo,
            'unity': {'auto': unity_auto, 'cam46': unity_cam},
            'ours': {'full': ours_full, 'solo': ours_solo},
            'ours_r21_baseline': R21.get(slug),
            'deviation_cam46': deviation(ours_full, unity_cam),
            'deviation_auto': deviation(ours_full, unity_auto),
        }
    with open(OUT_JSON, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
    print('written', OUT_JSON)
    for slug, *_ in PRESETS:
        p = result['presets'][slug]
        d = p['deviation_cam46']
        print(slug, 'cam46 L1=', d['sumAbs'] if d else 'NA', '| auto L1=',
              p['deviation_auto']['sumAbs'] if p['deviation_auto'] else 'NA')


if __name__ == '__main__':
    main()
