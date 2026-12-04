# ③b solo 指标聚合：Unity solo cam46 参考帧 × 7 指标，挂接 DumpSystems 语义字段。
# 口径与 tools/qa-perframe.py 一致：BG=(0.02,0.02,0.03) 容差 12；亮度阈值 60。
# 聚合：meanLum/bright60/cover/maskMean/peak 取 8 帧均值；bboxW/bboxH 取 8 帧最大包络。
import json, os, re, sys
from PIL import Image

ROOT = r'D:\sgames\fast-vfx'
REF = os.path.join(ROOT, 'docs', 'unity-ref')
DUMP = os.path.join(ROOT, 'docs', 'unity-probe', 'solo-dump')
RUNS = os.path.join(ROOT, 'docs', 'unity-probe', 'regression-solo-runs.json')
OURS = os.path.join(ROOT, 'docs', 'unity-probe', 'regression-ours')
OUT_JSON = os.path.join(ROOT, 'docs', 'unity-probe', 'regression-solo.json')

# 补帧轮：holy 三层 rune 的我方 solo 帧目录（cam46 / seed1234 / 1024²）
OURS_DIR = {
    'Holy_AOE_Cbuff_rune_bright_Add': 'holy_buff_crystals_aoe-solo',
    'Holy_AOE_CBuff_rune_blue_Add': 'holy_buff_crystals_aoe-solo-rune-blue',
    'Holy_AOE_Strike_Cbuff_dark_Alpha': 'holy_buff_crystals_aoe-solo-rune-dark',
}

BG = (0.02 * 255, 0.02 * 255, 0.03 * 255)
METRICS = ['meanLum', 'bright60', 'cover', 'maskMean', 'peak', 'bboxW', 'bboxH']

DUMP_FILE = {
    'embers': 'embers.json',
    'deathice_tripleconefrezing': 'deathice_tripleconefrezing.json',
    'aoe_spear_sword_blue': '4_aoe_spear_sword_blue.json',
    'mini_shock_nova_buff': '10_mini_shock_nova_buff.json',
    'curse_debuff': '5_curse_debuff.json',
    'holy_buff_crystals_aoe': 'holy_buff_crystals_aoe.json',
}

def sanitize(s: str) -> str:
    return ''.join(c if (c.isalnum() or c in '_-') else '_' for c in s)

def frame_stats(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.tobytes(); n = w * h
    lum_sum = bright = cnt = 0; mask_lum = 0.0; peak = 0.0
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            i = (y * w + x) * 3
            r, g, b = px[i], px[i+1], px[i+2]
            l = 0.2126*r + 0.7152*g + 0.0722*b
            lum_sum += l
            if l > 60: bright += 1
            if abs(r-BG[0]) > 12 or abs(g-BG[1]) > 12 or abs(b-BG[2]) > 12:
                cnt += 1; mask_lum += l
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
                if l > peak: peak = l
    mean = lum_sum/255.0/n
    cover = cnt/n
    mask_mean = mask_lum/255.0/cnt if cnt else 0.0
    bw = (maxx-minx+1)/w if cnt else 0.0
    bh = (maxy-miny+1)/h if cnt else 0.0
    return dict(meanLum=mean, bright60=bright/n, cover=cover, maskMean=mask_mean,
                peak=peak/255.0, bboxW=bw, bboxH=bh)

def aggregate(frame_dir):
    files = sorted(f for f in os.listdir(frame_dir) if f.lower().endswith('.png'))
    per = [frame_stats(os.path.join(frame_dir, f)) for f in files]
    if not per:
        return {'frames': 0, **{m: None for m in METRICS}}
    agg = {'frames': len(per)}
    for m in ['meanLum', 'bright60', 'cover', 'maskMean', 'peak']:
        agg[m] = round(sum(p[m] for p in per)/len(per), 4)
    agg['bboxW'] = round(max(p['bboxW'] for p in per), 3)
    agg['bboxH'] = round(max(p['bboxH'] for p in per), 3)
    agg['perFrame'] = [{m: round(p[m], 4) for m in METRICS} for p in per]
    return agg

def dump_index(slug):
    j = json.load(open(os.path.join(DUMP, DUMP_FILE[slug]), encoding='utf-8'))
    by = {}
    for s in j['systems']:
        by.setdefault(s['name'], []).append(s)
    return j, by

def sys_fields(arr):
    if not arr: return None
    s = arr[0]; r = s.get('render') or {}
    ls = sorted({round(x['render']['lengthScale'], 3) for x in arr if x.get('render')})
    vs = sorted({round(x['render']['velocityScale'], 3) for x in arr if x.get('render')})
    sz = sorted({round(x['size']['max'], 3) for x in arr if x.get('size')})
    life = sorted({round(x['lifetime'].get('constantMax', x['lifetime'].get('max', 0)), 3) for x in arr})
    return {
        'instances': len(arr),
        'renderMode': r.get('renderModeName'),
        'lengthScale': ls, 'velocityScale': vs,
        'sizeMax': sz, 'lifeMax': life,
        'mesh': r.get('mesh'),
        'meshBounds': (r.get('meshBounds') or {}).get('size'),
        'active': all(x['active'] and x['activeInHierarchy'] and x['rendererEnabled'] for x in arr),
    }

# Windows PowerShell 5.1 写出的台账带 UTF-8 BOM，utf-8-sig 同时兼容有/无 BOM
runs = json.load(open(RUNS, encoding='utf-8-sig'))['runs']
result = {'seed': 1234, 'res': 1024, 'note': 'BG=(0.02,0.02,0.03) tol12; bbox 8 帧最大包络; 其余 8 帧均值; solo 为 cam46 固定机位', 'presets': {}}

for slug, fname in DUMP_FILE.items():
    j, by = dump_index(slug)
    preset_runs = [r for r in runs if r['slug'] == slug]
    layers = []
    for r in preset_runs:
        name = r['layer']; arr = by.get(name, [])
        frame_dir = r['frameDir']
        agg = aggregate(frame_dir) if os.path.isdir(frame_dir) else {'frames': 0}
        ours_rel = OURS_DIR.get(name)
        ours_dir = os.path.join(OURS, ours_rel) if ours_rel else None
        ours_agg = aggregate(ours_dir) if ours_dir and os.path.isdir(ours_dir) else None
        dev = None
        if ours_agg and agg and agg.get('frames', 0):
            dev = {k: round(abs(ours_agg[k] - agg[k]), 4) for k in METRICS
                   if agg.get(k) is not None and ours_agg.get(k) is not None}
            dev['sumAbs'] = round(sum(dev.values()), 4)
        layers.append({
            'layer': name, 'san': r['san'], 'hitCount': r.get('hitCount'),
            'fields': sys_fields(arr), 'metrics': agg, 'frameDir': os.path.relpath(frame_dir, ROOT),
            'ours': {'dir': ours_rel, 'metrics': ours_agg, 'deviation': dev},
        })
    # 全量 Stretch 分组（spear 归因用）
    stretch_groups = {}
    for s in j['systems']:
        if (s.get('render') or {}).get('renderModeName') == 'Stretch':
            stretch_groups.setdefault(s['name'], []).append(s)
    stretch_table = []
    for name, arr in stretch_groups.items():
        f = sys_fields(arr)
        stretch_table.append({'layer': name, **f})
    stretch_table.sort(key=lambda x: -x['instances'])
    result['presets'][slug] = {
        'systems': len(j['systems']),
        'stretchTotal': len(stretch_groups) and sum(x['instances'] for x in stretch_table),
        'layers': layers,
        'stretchGroups': stretch_table,
    }

json.dump(result, open(OUT_JSON, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('written', OUT_JSON)
for slug, p in result['presets'].items():
    print(f"\n== {slug} systems={p['systems']} stretch={p['stretchTotal']}")
    for l in p['layers']:
        m = l['metrics']; f = l['fields'] or {}
        print(f"  [{l['hitCount']}] {l['layer']} {f.get('renderMode')} ls={f.get('lengthScale')} vs={f.get('velocityScale')} cover={m.get('cover')} peak={m.get('peak')} bboxW={m.get('bboxW')} bboxH={m.get('bboxH')}")
