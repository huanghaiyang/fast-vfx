"""扫 .mat 里的 _AlphaOverride 贴图槽（UberFXSG 用它 + _AlphaOverrideChannel 覆盖透明度）。
用法: python tools/unity-alpha-override.py .vfx/pkg public/unity-presets
"""
import json, os, re, sys

pkg_root = sys.argv[1] if len(sys.argv) > 1 else '.vfx/pkg'
out_dir = sys.argv[2] if len(sys.argv) > 2 else 'public/unity-presets'

mat_meta = os.path.join(out_dir, 'materials.json')
with open(mat_meta, 'r', encoding='utf-8') as f:
    mats = json.load(f)
tex_names = mats.get('texNames', {})

# .vfx/pkg/<guid>/pathname 给出材质原始路径，同目录 asset 是 YAML
pat = re.compile(r'- _AlphaOverride:\s*\n\s*m_Texture:\s*\{fileID:\s*\d+,\s*guid:\s*([a-f0-9]+)')

result = {}
for guid in mats.get('materials', {}).keys():
    d = os.path.join(pkg_root, guid)
    asset = os.path.join(d, 'asset')
    if not os.path.exists(asset):
        continue
    try:
        with open(asset, 'r', encoding='utf-8', errors='ignore') as f:
            head = f.read(200000)
    except Exception:
        continue
    m = pat.search(head)
    if not m:
        continue
    tex_guid = m.group(1)
    name = tex_names.get(tex_guid)
    if name:
        result[guid] = {'texGuid': tex_guid, 'name': name}

with open(os.path.join(out_dir, 'alpha-override.json'), 'w', encoding='utf-8') as f:
    json.dump({'count': len(result), 'mats': result}, f, ensure_ascii=False)
print('alpha override:', len(result))
