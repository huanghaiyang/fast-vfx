# gow 单粒强度同坐标采样对照：Unity solo 帧 vs 我方 solo 帧（既有存档，不起 dev server）。
# 口径同 qa-perframe：BG=(0.02,0.02,0.03) 容差 12；亮度 0.2126R+0.7152G+0.0722B。
# 输出 docs/unity-probe/gow-sample-compare.json，含逐帧 mask 统计 + 每帧最多 20 个重叠/亮部采样点。
import json, os, statistics
from PIL import Image

ROOT = r'D:\sgames\fast-vfx'
U_DIR = os.path.join(ROOT, 'docs', 'unity-ref', 'holy_buff_crystals_aoe_solo_cam46',
                     'mat_GOW_Flare_Cross_Add', 'mat_GOW_Flare_Cross_Add')
O_DIR = os.path.join(ROOT, 'tmp-holy_buff_crystals_aoe-ours16', 'solo', 'mat_GOW_Flare_Cross_Add')
OUT = os.path.join(ROOT, 'docs', 'unity-probe', 'gow-sample-compare.json')

BG = (0.02 * 255, 0.02 * 255, 0.03 * 255)
TOL = 12
N_PER_FRAME = 20

def is_bg(r, g, b):
    return abs(r - BG[0]) <= TOL and abs(g - BG[1]) <= TOL and abs(b - BG[2]) <= TOL

def lum(r, g, b):
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0

def load(d, idx):
    cands = [f for f in os.listdir(d) if f.lower().endswith('.png')]
    cands.sort()
    p = os.path.join(d, cands[idx])
    im = Image.open(p).convert('RGB')
    return im, p

frames = []
all_ratios = []
for k in range(8):
    ui, up = load(U_DIR, k)
    oi, op = load(O_DIR, k)
    if ui.size != oi.size:
        oi = oi.resize(ui.size)
    upx = ui.tobytes(); opx = oi.tobytes(); w, h = ui.size
    u_mask, o_mask = [], []
    u_lum_sum = o_lum_sum = 0.0
    u_peak = o_peak = 0.0
    for y in range(h):
        for x in range(w):
            i = (y * w + x) * 3
            ur, ug, ub = upx[i], upx[i+1], upx[i+2]
            orr, og, ob = opx[i], opx[i+1], opx[i+2]
            ul, ol = lum(ur, ug, ub), lum(orr, og, ob)
            if ul > u_peak: u_peak = ul
            if ol > o_peak: o_peak = ol
            ubg = is_bg(ur, ug, ub); obg = is_bg(orr, og, ob)
            if not ubg:
                u_mask.append((x, y)); u_lum_sum += ul
            if not obg:
                o_mask.append((x, y)); o_lum_sum += ol

    # 重叠掩膜：两边都非背景；不足则用 Unity 掩膜亮部补
    overlap = [p for p in u_mask if p in set(o_mask)]
    pool = overlap if len(overlap) >= N_PER_FRAME else u_mask

    # 按 Unity 亮度分层选点（亮/中/暗各取一部分），保证覆盖 20 点
    scored = []
    for x, y in pool:
        i = (y * w + x) * 3
        scored.append((lum(upx[i], upx[i+1], upx[i+2]), x, y))
    scored.sort(reverse=True)
    sel = scored[:N_PER_FRAME]
    # 再混入暗部若干
    if len(scored) > N_PER_FRAME:
        sel += scored[-5:]

    samples = []
    for L, x, y in sel:
        i = (y * w + x) * 3
        ur, ug, ub = upx[i], upx[i+1], upx[i+2]
        orr, og, ob = opx[i], opx[i+1], opx[i+2]
        ul, ol = lum(ur, ug, ub), lum(orr, og, ob)
        samples.append({
            'x': x, 'y': y,
            'uRGB': [round(ur/255, 4), round(ug/255, 4), round(ub/255, 4)],
            'oRGB': [round(orr/255, 4), round(og/255, 4), round(ob/255, 4)],
            'uLum': round(ul, 4), 'oLum': round(ol, 4),
            'bothMask': (not is_bg(orr, og, ob)),
            'lumRatio': round(ul / ol, 4) if ol > 0.02 else None,
            'rRatio': round((ur/255)/(orr/255), 4) if orr > 6 else None,
            'gRatio': round((ug/255)/(og/255), 4) if og > 6 else None,
            'bRatio': round((ub/255)/(ob/255), 4) if ob > 6 else None,
        })
        if ol > 0.02:
            all_ratios.append(ul / ol)

    frames.append({
        'frame': k, 'size': [w, h],
        'uMask': len(u_mask), 'oMask': len(o_mask), 'overlap': len(overlap),
        'uMaskMean': round(u_lum_sum / len(u_mask), 4) if u_mask else 0,
        'oMaskMean': round(o_lum_sum / len(o_mask), 4) if o_mask else 0,
        'uPeak': round(u_peak, 4), 'oPeak': round(o_peak, 4),
        'samples': samples,
    })

def agg(vals):
    vals = [v for v in vals if v is not None]
    if not vals: return None
    return {'n': len(vals), 'mean': round(statistics.mean(vals), 4),
            'median': round(statistics.median(vals), 4),
            'min': round(min(vals), 4), 'max': round(max(vals), 4)}

out = {
    'basis': '既有存档：Unity docs/unity-ref/.../mat_GOW_Flare_Cross_Add；我方 tmp-holy.../solo/mat_GOW_Flare_Cross_Add；同坐标采样，未起 dev server',
    'bg': list(BG), 'tol': TOL, 'pointsPerFrame': N_PER_FRAME,
    'frames': frames,
    'overallLumRatio': agg(all_ratios),
}
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('written', OUT)
print('overall lum ratio', out['overallLumRatio'])
for f in frames:
    print(f"f{f['frame']}: uMask={f['uMask']} oMask={f['oMask']} overlap={f['overlap']} uMean={f['uMaskMean']} oMean={f['oMaskMean']} uPeak={f['uPeak']} oPeak={f['oPeak']}")
