"""补 dump 漏掉的一层：ParticleSystem.main.startColor（主模块颜色）。

之前 dump 只取了 colorOverLifetime，没有 startColor，于是所有系统都渲染成白色。
Unity 里 `ParticleSystem.main.startColor` 是粒子出厂颜色，和 colorOverLifetime 相乘。

输出 public/unity-presets/start-colors.json：
  { "<prefab slug>": { "<gameObject 名>": {"color":[r,g,b,a], "grad":[{"t":..,"color":[..]} ...]|null} } }

用法：python tools/unity-startcolor.py .vfx/pkg public/unity-presets
"""
import os, sys, json, glob, re

DEF = {'x': 0.0, 'y': 0.0, 'z': 0.0, 'w': 0.0}


def num(s):
    try:
        return float(s)
    except Exception:
        return 0.0


def parse_color(body):
    def grab(key):
        m = re.search(key + r': \{r: ([-0-9.e]+), g: ([-0-9.e]+), b: ([-0-9.e]+), a: ([-0-9.e]+)\}', body)
        return [num(m.group(1)), num(m.group(2)), num(m.group(3)), num(m.group(4))] if m else None

    mode = re.search(r'minMaxState: (\d+)', body)
    return {
        'mode': int(mode.group(1)) if mode else 0,
        'min': grab('minColor'),
        'max': grab('maxColor'),
    }


def parse_prefab(path):
    with open(path, encoding='utf-8', errors='ignore') as f:
        txt = f.read()
    docs = re.split(r'^---\s*(?:!u!\d+\s*)?&?([-0-9]*)', txt, flags=re.M)
    names, out = {}, {}
    for i in range(1, len(docs) - 1, 2):
        fid, body = docs[i], docs[i + 1]
        head = body.lstrip()[:30]
        if head.startswith('GameObject:'):
            m = re.search(r'^  m_Name: (.+)$', body, flags=re.M)
            if m:
                names[fid] = m.group(1).strip()
        elif head.startswith('ParticleSystem:'):
            gm = re.search(r'm_GameObject: \{fileID: ([-0-9]+)\}', body)
            im = re.search(r'InitialModule:([\s\S]*?)(?=\n  \w)', body)
            if not gm or not im:
                continue
            nm = names.get(gm.group(1))
            if not nm:
                continue
            sc = re.search(r'startColor:([\s\S]*?)(?=\n    \w+)', im.group(1))
            if not sc:
                continue
            out[nm] = parse_color(sc.group(1))
    return out


def slug(s):
    s = re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_').lower()
    return re.sub(r'_+', '_', s)


def main():
    pkg = sys.argv[1] if len(sys.argv) > 1 else '.vfx/pkg'
    out = sys.argv[2] if len(sys.argv) > 2 else 'public/unity-presets'
    res, n = {}, 0
    for pn in sorted(glob.glob(os.path.join(pkg, '*', 'pathname'))):
        guid_dir = os.path.dirname(pn)
        try:
            with open(pn, encoding='utf-8', errors='ignore') as f:
                first = f.readline().strip()
        except Exception:
            continue
        if not first.endswith('.prefab'):
            continue
        asset = os.path.join(guid_dir, 'asset')
        if not os.path.exists(asset):
            continue
        try:
            res[slug(os.path.basename(first)[:-7])] = parse_prefab(asset)
        except Exception as e:
            print('skip', first, e)
            continue
        n += 1
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, 'start-colors.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'count': n, 'prefabs': res}, f, ensure_ascii=False, separators=(',', ':'))
    print('prefab', n, '→', path)


if __name__ == '__main__':
    main()
