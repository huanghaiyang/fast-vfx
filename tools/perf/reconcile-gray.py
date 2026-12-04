"""离线对账：index alphaSource=gray vs pkg meta alphaUsage=2；烘焙 A vs Rec.709 重算 A。
临时核对脚本，验收后可删除。"""
import json, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IDX = os.path.join(ROOT, 'public', 'unity-presets', 'textures-index.json')
PKG = os.path.join(ROOT, '.vfx', 'pkg')
TEXDIR = os.path.join(ROOT, 'public', 'unity-presets', 'textures')

idx = json.load(open(IDX, encoding='utf-8'))['textures']
by_guid = {v.get('guid'): k for k, v in idx.items()}

index_gray = {k for k, v in idx.items() if v.get('alphaSource') == 'gray'}

meta_gray_guids = set()
meta_total = 0
for dirpath, _, files in os.walk(PKG):
    for f in files:
        if f != 'asset.meta':
            continue
        p = os.path.join(dirpath, f)
        try:
            text = open(p, encoding='utf-8', errors='ignore').read()
        except OSError:
            continue
        guid_m = re.search(r'^guid:\s*([0-9a-f]+)', text, re.M)
        if re.search(r'alphaUsage:\s*2\b', text):
            if guid_m:
                meta_gray_guids.add(guid_m.group(1))
        meta_total += 1

meta_gray = {by_guid[g] for g in meta_gray_guids if g in by_guid}
unmapped = meta_gray_guids - set(by_guid)

print(f'meta files scanned: {meta_total}')
print(f'index alphaSource=gray: {len(index_gray)}')
print(f'meta alphaUsage=2: {len(meta_gray)} (unmapped guid: {len(unmapped)})')
print(f'index only (index\\meta): {sorted(index_gray - meta_gray)}')
print(f'meta only (meta\\index): {sorted(meta_gray - index_gray)}')

WHITELIST = {'GhostTrail_Clamped2'}
derive = sorted(index_gray - WHITELIST)

def pixel_check(name):
    p = os.path.join(TEXDIR, name + '.png')
    im = Image.open(p).convert('RGBA')
    d = im.getdata()
    maxd = 0
    ndiff = 0
    n = len(d)
    for r, g, b, a in d:
        rec = round(0.2126 * r + 0.7152 * g + 0.0722 * b)
        dd = abs(rec - a)
        if dd > maxd:
            maxd = dd
        if dd > 0:
            ndiff += 1
    return maxd, ndiff, n

print('\n-- derive 名单逐像素等价性（磁盘烘焙 A vs Rec.709 重算 A）--')
worst = None
for name in derive:
    maxd, ndiff, n = pixel_check(name)
    if worst is None or maxd > worst[1]:
        worst = (name, maxd, ndiff, n)
print(f'derive count: {len(derive)}; worst: {worst}')

for name in sorted(index_gray & WHITELIST):
    maxd, ndiff, n = pixel_check(name)
    print(f'whitelist {name}: maxAbsDiff={maxd} diffPx={ndiff}/{n}')
