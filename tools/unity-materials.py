"""从 .vfx/pkg 抽出 UberFXSG 材质参数（颜色渐变 + 混合 + 贴图平铺/滚动 + 裁剪）。

输出 public/unity-presets/materials.json：
  { "<matGuid>": { name, shaderGuid, colors:{...}, floats:{...}, mainTexGuid, mainTexStd:[sx,sy,ox,oy] } }

用法：python tools/unity-materials.py .vfx/pkg public/unity-presets
"""
import os, sys, json, glob, re
import yaml

CS = getattr(yaml, 'CSafeLoader', yaml.SafeLoader)


class UnityLoader(CS):
    """忽略 Unity 的 !u!<classID> 标签，直接把文档当普通映射读。"""


def _any_tag(loader, tag_suffix, node):
    if isinstance(node, yaml.MappingNode):
        return loader.construct_mapping(node)
    if isinstance(node, yaml.SequenceNode):
        return loader.construct_sequence(node)
    return loader.construct_scalar(node)


UnityLoader.add_multi_constructor('tag:unity3d.com,2011:', _any_tag)

COLOR_KEYS = (('_WhiteColor', '_MidColor', '_LastColor'), ('_Color1', '_Color2', '_Color3', '_Color4'),
              ('_TintColor', '_Color', '_EmissionColor', '_FresnelColor', '_MainColor', '_BaseColor'))
FLOAT_KEYS = ('_SrcBlend', '_DstBlend', '_Blend', '_BlendMode', '_AlphaClip', '_BUILTIN_AlphaClip',
              '_Alpha_Clip_Threshold', '_AlphaCutoff', '_SoftFadeFactor', '_UseSoftAlpha', '_Fresnel',
              '_FresnelPower', '_FresnelScale', '_Invert_Fresnel', '_DistortionEnable', '_DistortionIntensity',
              '_Brightness', '_MainTexturePanning_x', '_DetailNoisePanning_x',
              # _USERAMP 三色带（HLSL L871-901）的两个中点与去饱和：只在 .mat YAML 的 m_Floats 里，
              # unity-api dump 没导出。全库 142 个 _USERAMP 材质 100% 有此三项真值。
              '_MiddlePointPos', '_MiddlePointPos1', '_Desaturate')


def tex_ref(entry):
    t = entry.get('m_Texture') or {}
    return t.get('guid'), entry.get('m_Scale'), entry.get('m_Offset')


def parse_mat(path, guid):
    with open(path, encoding='utf-8', errors='ignore') as f:
        txt = f.read()
    # Unity 的 !u!<classID> &<fileID> 是自定义标签，先抹掉再按普通 YAML 解析
    txt = re.sub(r'^%TAG.*$', '', txt, flags=re.M)
    txt = re.sub(r'^---\s*!u!\d+\s*&[-0-9]+', '---', txt, flags=re.M)
    txt = re.sub(r'^---\s*!u!\d+', '---', txt, flags=re.M)
    docs = list(yaml.load_all(txt, Loader=yaml.SafeLoader))
    for d in docs:
        if not isinstance(d, dict) or 'Material' not in d:
            continue
        m = d['Material']
        sp = m.get('m_SavedProperties') or {}
        colors = {}

        def pairs(seq):
            for it in (seq or []):
                if isinstance(it, dict):
                    for k, v in it.items():
                        yield k, v

        for name, v in pairs(sp.get('m_Colors')):
            if not isinstance(v, dict):
                continue
            colors[name] = [round(float(v.get('r', 0)), 4), round(float(v.get('g', 0)), 4),
                            round(float(v.get('b', 0)), 4), round(float(v.get('a', 0)), 4)]
        floats = {}
        for name, v in pairs(sp.get('m_Floats')):
            if isinstance(v, (int, float)):
                floats[name] = float(v)
        texenvs = dict(pairs(sp.get('m_TexEnvs')))
        main = texenvs.get('_MainTex') or {}
        mg, ms, mo = tex_ref(main)
        if mg and mg.startswith('0000000'):
            mg = None  # 内置白图
        sh = m.get('m_Shader') or {}
        keep = {}
        for group in COLOR_KEYS:
            for k in group:
                if k in colors:
                    keep[k] = colors[k]
        for k in colors:
            if 'Pann' in k or 'Channel' in k or 'Flipbook' in k:
                keep[k] = colors[k]
        for k in FLOAT_KEYS:
            if k in floats:
                keep[k] = floats[k]
        return {
            'guid': guid,
            'name': m.get('m_Name') or '',
            'shaderGuid': sh.get('guid'),
            'keywords': list(m.get('m_ValidKeywords') or []),
            'colors': keep,
            'floats': {k: v for k, v in floats.items() if k in FLOAT_KEYS},
            'mainTexGuid': mg,
            'mainTexStd': ([round(float(ms['x']), 4), round(float(ms['y']), 4),
                            round(float(mo['x']), 4), round(float(mo['y']), 4)] if ms and mo else [1, 1, 0, 0]),
        }
    return None


def main():
    pkg = sys.argv[1] if len(sys.argv) > 1 else '.vfx/pkg'
    out = sys.argv[2] if len(sys.argv) > 2 else 'public/unity-presets'
    out_path = os.path.join(out, 'materials.json')
    result = {}
    texnames = {}
    n = 0
    for pn in sorted(glob.glob(os.path.join(pkg, '*', 'pathname'))):
        guid_dir = os.path.dirname(pn)
        try:
            with open(pn, encoding='utf-8', errors='ignore') as f:
                first = f.readline().strip()
        except Exception:
            continue
        guid = os.path.basename(guid_dir)
        if first.lower().endswith(('.png', '.tga', '.psd', '.jpg', '.tif')):
            texnames[guid] = os.path.basename(first).rsplit('.', 1)[0]
            continue
        if not first.endswith('.mat'):
            continue
        asset = os.path.join(guid_dir, 'asset')
        if not os.path.exists(asset):
            continue
        rec = parse_mat(asset, guid)
        if not rec:
            continue
        rec['path'] = first
        result[guid] = rec
        n += 1
    os.makedirs(out, exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump({'count': n, 'materials': result, 'texNames': texnames}, f, ensure_ascii=False, separators=(',', ':'))
    # _USERAMP 三色带侧表：unity-api dump 只有色带颜色 + userRamp(恒 1)，缺两个中点与去饱和。
    # 与 customdata 侧表同构（dump 缺字段时按名字补），运行时在 mergeRampMid 里合并。
    ramp = {}
    for m in result.values():
        if '_USERAMP' not in (m.get('keywords') or []):
            continue
        f = m.get('floats') or {}
        if '_MiddlePointPos' not in f or '_MiddlePointPos1' not in f:
            continue
        ramp[m['name']] = {
            'mp': f['_MiddlePointPos'],
            'mp1': f['_MiddlePointPos1'],
            'ds': f.get('_Desaturate', 0.0),
        }
    ramp_path = os.path.join(out, 'ramp-mid.json')
    with open(ramp_path, 'w', encoding='utf-8') as f:
        json.dump({'count': len(ramp), 'materials': ramp}, f, ensure_ascii=False, separators=(',', ':'))
    print('材质', n, '贴图 guid', len(texnames), '→', out_path)
    print('_USERAMP 三色带侧表', len(ramp), '→', ramp_path)


if __name__ == '__main__':
    main()

