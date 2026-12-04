"""抽取 prefab 里的启用状态：GameObject.m_IsActive + ParticleSystemRenderer.m_Enabled。

Unity 里大量粒子系统是默认关闭的（预览/变体/未启用），我们之前全画出来，
于是同名系统会同时出现（比如 Orb_Multi_Nova 里两个 Fuzz_Dark，尺寸 15 和 8）。

输出 public/unity-presets/visibility.json：
  { "<prefab slug>": { "<gameObject 名>": {"active":bool, "renderer":bool} } }

用法：python tools/unity-visibility.py .vfx/pkg public/unity-presets
"""
import os, sys, json, glob, re


def slug(s):
    s = re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_').lower()
    return re.sub(r'_+', '_', s)


def parse(path):
    with open(path, encoding='utf-8', errors='ignore') as f:
        txt = f.read()
    docs = re.split(r'^---\s*(?:!u!\d+\s*)?&?([-0-9]*)', txt, flags=re.M)
    names, active, rend = {}, {}, {}
    for i in range(1, len(docs) - 1, 2):
        fid, body = docs[i], docs[i + 1]
        head = body.lstrip()[:40]
        if head.startswith('GameObject:'):
            m = re.search(r'^  m_Name: (.+)$', body, flags=re.M)
            a = re.search(r'^  m_IsActive: (\d)', body, flags=re.M)
            if m:
                names[fid] = m.group(1).strip()
                active[m.group(1).strip()] = (a is None or a.group(1) == '1')
        elif head.startswith('ParticleSystemRenderer:'):
            gm = re.search(r'm_GameObject: \{fileID: ([-0-9]+)\}', body)
            en = re.search(r'^  m_Enabled: (\d)', body, flags=re.M)
            if gm:
                rend[gm.group(1)] = (en is None or en.group(1) == '1')

    out = {}
    for gid, enabled in rend.items():
        name = names.get(gid)
        if not name:
            continue
        out[name] = {'active': active.get(name, True), 'renderer': enabled}
    return out


def main():
    pkg = sys.argv[1] if len(sys.argv) > 1 else '.vfx/pkg'
    dst = sys.argv[2] if len(sys.argv) > 2 else 'public/unity-presets'
    res, n = {}, 0
    for pn in sorted(glob.glob(os.path.join(pkg, '*', 'pathname'))):
        gd = os.path.dirname(pn)
        try:
            with open(pn, encoding='utf-8', errors='ignore') as f:
                first = f.readline().strip()
        except Exception:
            continue
        if not first.endswith('.prefab'):
            continue
        asset = os.path.join(gd, 'asset')
        if not os.path.exists(asset):
            continue
        try:
            res[slug(os.path.basename(first)[:-7])] = parse(asset)
        except Exception as e:
            print('skip', first, e)
            continue
        n += 1
    os.makedirs(dst, exist_ok=True)
    out = os.path.join(dst, 'visibility.json')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'count': n, 'prefabs': res}, f, ensure_ascii=False, separators=(',', ':'))
    print('prefab', n, '→', out)


if __name__ == '__main__':
    main()
