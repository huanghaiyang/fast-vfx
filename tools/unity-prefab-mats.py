"""prefab → 每个粒子系统 GameObject 用到的材质 guid。

输出 public/unity-presets/prefab-mats.json：
  { "<prefab slug>": { "<gameObject 名>": ["<matGuid>", ...] } }

用法：python tools/unity-prefab-mats.py .vfx/pkg public/unity-presets
"""
import os, sys, json, glob, re
import yaml

def strip_tags(txt):
    txt = re.sub(r'^%TAG.*$', '', txt, flags=re.M)
    txt = re.sub(r'^---\s*!u!\d+\s*&[-0-9]+', '---', txt, flags=re.M)
    txt = re.sub(r'^---\s*!u!\d+', '---', txt, flags=re.M)
    return txt


def slug(s):
    s = re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_').lower()
    return re.sub(r'_+', '_', s)


def parse_prefab(path):
    """纯正则扫描，不跑 YAML：prefab 动辄几十 MB，SafeLoader 太慢。"""
    with open(path, encoding='utf-8', errors='ignore') as f:
        txt = f.read()
    # 文档切分：--- &<fileID>
    docs = re.split(r'^---\s*(?:!u!\d+\s*)?&?([-0-9]*)', txt, flags=re.M)
    # docs = [前导, fid1, body1, fid2, body2, ...]
    names = {}
    renderers = []
    for i in range(1, len(docs) - 1, 2):
        fid, body = docs[i], docs[i + 1]
        head = body.lstrip()[:40]
        if head.startswith('GameObject:'):
            m = re.search(r'^  m_Name: (.+)$', body, flags=re.M)
            if m:
                names[fid] = m.group(1).strip()
        elif head.startswith('ParticleSystemRenderer:'):
            gm = re.search(r'm_GameObject: \{fileID: ([-0-9]+)\}', body)
            mats = re.search(r'm_Materials:([\s\S]*?)(?=\n  \w)', body)
            if gm:
                guids = re.findall(r'guid: ([0-9a-f]{32})', mats.group(1)) if mats else []
                renderers.append((gm.group(1), guids))

    out = {}
    for gid, guids in renderers:
        name = names.get(gid)
        if not name:
            continue
        if guids:
            out[name] = guids
        else:
            out.setdefault(name, [])
    return out


def main():
    pkg = sys.argv[1] if len(sys.argv) > 1 else '.vfx/pkg'
    out = sys.argv[2] if len(sys.argv) > 2 else 'public/unity-presets'
    result = {}
    n = 0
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
            rec = parse_prefab(asset)
        except Exception as e:
            print('skip', first, e)
            continue
        result[slug(os.path.basename(first)[:-7])] = rec
        n += 1
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, 'prefab-mats.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'count': n, 'prefabs': result}, f, ensure_ascii=False, separators=(',', ':'))
    print('prefab', n, '→', path)


if __name__ == '__main__':
    main()
