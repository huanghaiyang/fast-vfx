#!/usr/bin/env python3
"""
prefab YAML → Custom Data 模块真值（Custom1 四分量），离线出表。

背景：`unity-api/*.json` 直到 r38 才带 `customData`，而 r38 只重导了 8 个回归 preset，
全库其余 676 个仍缺该字段（缺口 15）。整库重导要写盘 343MB、且要走 Unity 批处理，
所以这里改从**包内 prefab YAML 原文**取同一条真值：CustomDataModule 是序列化资产的一部分，
与 Unity API 读出来的东西同源，只是解析路径不同。

产物 schema 刻意对齐 `BatchRenderVFX.DumpSystems` 的 `customData` 块，方便直接对账：
    { enabled, mode1, mode2, comp1, custom1: [MinMaxCurve ×4] }
其中 MinMaxCurve = { modeName, curveMultiplier, constant, constantMin, constantMax,
                     curve, curveMin, curveMax }，curve = { length, preWrap, postWrap, keys[] }。

用法：
  python tools/unity-customdata-yaml.py <pkgDir> <outJson> [--only=<slug,...>]
  python tools/unity-customdata-yaml.py .vfx/pkg public/unity-presets/customdata.json

对账（拿 8 个已有 Unity 真值的 preset 逐系统比对）：
  python tools/unity-customdata-yaml.py --verify
"""

import json
import os
import re
import sys

import yaml

DOC_RE = re.compile(r"^--- !u!(\d+) &(\d+).*$", re.M)
LOADER = getattr(yaml, "CSafeLoader", yaml.SafeLoader)

CID_GO = "1"
CID_TRANSFORM = "4"
CID_PS = "198"

# Unity ParticleSystemCurveMode：0=Constant 1=Curve 2=TwoCurves 3=TwoConstants
MODE_NAME = {0: "Constant", 1: "Curve", 2: "TwoCurves", 3: "TwoConstants"}
# Unity CustomDataModule.CustomDataMode 序列化值：本包 mode0 只有 0/1，实测 1=Vector（与
# Unity API `GetMode()` 的 "Vector" 对齐）、0=未启用；2 在全库只出现在 stream1 的两处，
# 按 Color 记（不入 custom1，见下）。全部 17236 个系统里没有 enabled=1 且 mode0=2 的样本。
DATA_MODE = {0: "Off", 1: "Vector", 2: "Color"}


def clean_path(raw):
    return raw.split("\n")[0].strip().replace("\\", "/")


def parse_yaml_docs(path, cids):
    txt = open(path, encoding="utf-8", errors="ignore").read()
    docs = {}
    marks = list(DOC_RE.finditer(txt))
    for i, m in enumerate(marks):
        cid, fid = m.group(1), m.group(2)
        if cid not in cids:
            continue
        start = m.end()
        end = marks[i + 1].start() if i + 1 < len(marks) else len(txt)
        try:
            tree = yaml.load(txt[start:end], Loader=LOADER)
        except Exception:
            continue
        if isinstance(tree, dict) and tree:
            key = next(iter(tree))
            docs[fid] = (cid, tree[key] or {})
    return docs


def curve_desc(curve):
    """m_Curve（Unity AnimationCurve）→ dump 同构 {length, preWrap, postWrap, keys[]}"""
    if not isinstance(curve, dict):
        return None
    keys = []
    for k in curve.get("m_Curve") or []:
        if not isinstance(k, dict):
            continue
        keys.append(
            {
                "t": round(float(k.get("time", 0) or 0), 6),
                "v": round(float(k.get("value", 0) or 0), 6),
                "inT": round(float(k.get("inSlope", 0) or 0), 6),
                "outT": round(float(k.get("outSlope", 0) or 0), 6),
                "inW": round(float(k.get("inWeight", 0) or 0), 6),
                "outW": round(float(k.get("outWeight", 0) or 0), 6),
                "weightedMode": int(k.get("weightedMode", 0) or 0),
            }
        )
    return {
        "length": len(keys),
        "preWrap": int(curve.get("m_PreInfinity", 0) or 0),
        "postWrap": int(curve.get("m_PostInfinity", 0) or 0),
        "keys": keys,
    }


def mm_curve_desc(v):
    """MinMaxCurve / MinMaxGradient 里单个曲线分量 → dump 同构描述符"""
    if not isinstance(v, dict):
        return {
            "modeName": "Constant",
            "curveMultiplier": 1,
            "constant": 0,
            "constantMin": 0,
            "constantMax": 0,
            "curve": None,
            "curveMin": None,
            "curveMax": None,
        }
    state = int(v.get("minMaxState", 0) or 0)
    scalar = v.get("scalar")
    min_scalar = v.get("minScalar")
    mult = float(scalar) if isinstance(scalar, (int, float)) and not isinstance(scalar, bool) else 1.0
    out = {
        "modeName": MODE_NAME.get(state, "Constant"),
        "curveMultiplier": mult,
        "constant": 0.0,
        "constantMin": 0.0,
        "constantMax": 0.0,
        "curve": None,
        "curveMin": None,
        "curveMax": None,
    }
    if state == 0:
        # 常量：Unity 把值放在 scalar（minScalar 是 TwoConstants 的下界）
        out["constant"] = round(float(scalar or 0), 6)
        out["constantMax"] = out["constant"]
        out["curveMultiplier"] = 1.0
    elif state == 3:
        lo = float(min_scalar or 0)
        hi = float(scalar if scalar is not None else lo)
        out["constant"] = round(hi, 6)
        out["constantMin"] = round(lo, 6)
        out["constantMax"] = round(hi, 6)
        out["curveMultiplier"] = 1.0
    else:
        out["curve"] = curve_desc(v.get("maxCurve"))
        out["curveMax"] = curve_desc(v.get("maxCurve"))
        if state == 2:
            out["curveMin"] = curve_desc(v.get("minCurve"))
    return out


def custom_data_of(ps):
    cd = ps.get("CustomDataModule")
    if not isinstance(cd, dict):
        return None
    enabled = bool(int(cd.get("enabled", 0) or 0))
    m0 = DATA_MODE.get(int(cd.get("mode0", 0) or 0), "Off")
    m1 = DATA_MODE.get(int(cd.get("mode1", 0) or 0), "Off")
    cnt = int(cd.get("vectorComponentCount0", 0) or 0)
    if not enabled:
        # 模块关闭时 Unity API 的读数全为 0（Unity 不初始化关闭模块的曲线对象），
        # 序列化里却留着作者当初调的值。以「关闭即无 Custom1」为准，与 dump 同语义。
        return {
            "enabled": False,
            "mode1": "Off",
            "mode2": "Off",
            "comp1": 0,
            "custom1": [
                {
                    "modeName": "Constant",
                    "curveMultiplier": 0,
                    "constant": 0,
                    "constantMin": 0,
                    "constantMax": 0,
                    "curve": None,
                    "curveMin": None,
                    "curveMax": None,
                }
                for _ in range(4)
            ],
        }
    return {
        # 与 BatchRenderVFX 的命名对齐：启用时 API 报 "Vector"/"Color" 与分量数
        "enabled": True,
        "mode1": m0,
        "mode2": m1,
        "comp1": cnt,
        "custom1": [mm_curve_desc(cd.get(f"vector0_{i}")) for i in range(4)],
    }


def prefab_systems(asset_path, prefab_path):
    """→ [{name, goPath, customData}]，goPath 与 api dump 的 goPath 同口径（不含 prefab 根）"""
    docs = parse_yaml_docs(asset_path, {CID_GO, CID_TRANSFORM, CID_PS})
    go_name = {}
    go_by_fid = {}
    tr_parent = {}   # transform fid → parent transform fid
    tr_children = {}
    go_tr = {}       # gameobject fid → transform fid
    for fid, (cid, tree) in docs.items():
        if cid == CID_GO:
            go_name[fid] = str(tree.get("m_Name") or prefab_path)
            go_by_fid[fid] = tree
        elif cid == CID_TRANSFORM:
            father = (tree.get("m_Father") or {}).get("fileID")
            tr_parent[fid] = str(father) if father is not None else ""
            kids = []
            for c in tree.get("m_Children") or []:
                if isinstance(c, dict):
                    kids.append(str(c.get("fileID", "")))
            tr_children[fid] = kids
    tr_go = {}
    for go_fid, tree in go_by_fid.items():
        for c in tree.get("m_Component") or []:
            comp = c.get("component") if isinstance(c, dict) else None
            if not isinstance(comp, dict):
                continue
            fid = str(comp.get("fileID", ""))
            if fid in docs and docs[fid][0] == CID_TRANSFORM:
                go_tr[go_fid] = fid
                tr_go[fid] = go_fid
                break

    # Unity 的 GetComponentsInChildren 是深度优先的层级序；api dump 的系统顺序同此口径，
    # 同名同父的重复系统（vortex 的 DefaultHDParticleMaterial/Flare 等）靠这个序对齐。
    order = {}
    roots = [t for t, p in tr_parent.items() if not p or p not in tr_parent]
    stack = list(reversed(roots))
    while stack:
        t = stack.pop()
        if t in order:
            continue
        order[t] = len(order)
        for k in reversed(tr_children.get(t, [])):
            if k in tr_parent and k not in order:
                stack.append(k)

    def path_of(go_fid):
        names = []
        cur = go_tr.get(go_fid)
        seen = set()
        while cur and cur not in seen:
            seen.add(cur)
            owner = tr_go.get(cur)
            if owner is None:
                break
            names.append(str(go_name.get(owner, "")))
            cur = tr_parent.get(cur, "")
        names.reverse()
        # 根节点是 prefab 本体的容器（与 prefab 同名）时不计入命令空间，与 dump 的 goPath 对齐
        if names and names[0] == prefab_path:
            names = names[1:]
        return "/".join(names)

    out = []
    for fid, (cid, tree) in docs.items():
        if cid != CID_PS:
            continue
        go_fid = str((tree.get("m_GameObject") or {}).get("fileID", ""))
        out.append(
            {
                "name": go_name.get(go_fid, "") or prefab_path,
                "goPath": path_of(go_fid),
                "customData": custom_data_of(tree),
                "_order": order.get(go_tr.get(go_fid, ""), 1 << 30),
            }
        )
    out.sort(key=lambda s: s["_order"])
    for i, s in enumerate(out):
        s.pop("_order", None)
        # 全量列表（未过滤）中的 0-based 下标，与 api dump 的 systems 出现序一致；
        # 消费侧据此精确对齐，避免同名桶被压缩后 clamp 复用最后一条。
        s["idx"] = i
    return out


def build_index(pkg_dir):
    guid_asset, guid_path = {}, {}
    for g in os.listdir(pkg_dir):
        d = os.path.join(pkg_dir, g)
        if not os.path.isdir(d):
            continue
        pn = os.path.join(d, "pathname")
        a = os.path.join(d, "asset")
        if os.path.exists(pn) and os.path.exists(a):
            guid_asset[g] = a
            guid_path[g] = clean_path(open(pn, encoding="utf-8", errors="ignore").read())
    return guid_asset, guid_path


def key_of(go_path, name):
    return f"{go_path}|{name}"


def _component_value_max(c):
    """一个分量在整条寿命上的最大绝对值；0 表示对渲染无影响（中性）"""
    if not isinstance(c, dict):
        return 0.0
    vals = [abs(float(c.get(k) or 0)) for k in ("constant", "constantMin", "constantMax")]
    mult = c.get("curveMultiplier")
    mult = float(mult) if isinstance(mult, (int, float)) else 1.0
    for cu in (c.get("curve"), c.get("curveMin"), c.get("curveMax")):
        if isinstance(cu, dict):
            for k in cu.get("keys") or []:
                if isinstance(k, dict):
                    vals.append(abs(float(k.get("v") or 0) * mult))
    return max(vals) if vals else 0.0


def is_effective(cd):
    """enabled 且 x/y 至少一路对渲染有实际影响（全 0 = 等于没有 Custom1）"""
    if not cd or not cd.get("enabled"):
        return False
    comps = cd.get("custom1") or []
    # shader 只消费 Custom1.x（亮度 ×(x+1)）与 Custom1.y（erosion 窗口）
    return any(_component_value_max(comps[i]) > 1e-6 for i in (0, 1) if i < len(comps))


def _worker(job):
    prefab, asset, slug, keep_all = job
    name = os.path.splitext(os.path.basename(prefab))[0]
    try:
        systems = prefab_systems(asset, name)
    except Exception as e:  # noqa: BLE001
        return slug, prefab, [], str(e)
    # 保留全量 systems（含非 effective）：每条已带 idx = 全量下标，消费侧按 idx 精确对齐，
    # 不再依赖「同名桶 + 出现序」这种会被压缩打乱的对齐方式。
    # --verify（keep_all=True）原本就取全量，此处行为不变，逐字段对账不受影响。
    keep = systems
    return slug, prefab, keep, ""


def main():
    argv = sys.argv[1:]
    pkg_dir = ".vfx/pkg"
    out_dir = "public/unity-presets/customdata"
    only = None
    verify = "--verify" in argv
    combined = None
    positional = []
    for a in argv:
        if a.startswith("--only="):
            only = {x.strip() for x in a.split("=", 1)[1].split(",") if x.strip()}
        elif a.startswith("--combined="):
            combined = a.split("=", 1)[1]
        elif not a.startswith("--"):
            positional.append(a)
    # 位置参数按顺序解释（不看目录是否存在——outDir 建过之后 isdir 也为真）
    if len(positional) >= 1:
        pkg_dir = positional[0]
    if len(positional) >= 2:
        out_dir = positional[1]
    if len(positional) >= 3:
        print("多余位置参数：", positional[2:])

    guid_asset, guid_path = build_index(pkg_dir)
    path_guid = {}
    for g, p in guid_path.items():
        path_guid[p] = g

    # api dump 里登记过的 prefab 路径（真值清单），只解析这些
    api_dir = "public/unity-presets/unity-api"
    wanted = {}
    if os.path.isdir(api_dir):
        for fn in sorted(os.listdir(api_dir)):
            if not fn.endswith(".json") or fn == "manifest.json":
                continue
            try:
                d = json.load(open(os.path.join(api_dir, fn), encoding="utf-8"))
            except Exception:
                continue
            p = d.get("prefab")
            if p and (only is None or fn[:-5] in only or d.get("id") in only):
                wanted.setdefault(p, []).append(fn[:-5])
    if not wanted:
        for g, p in guid_path.items():
            if p.endswith(".prefab"):
                wanted.setdefault(p, []).append(os.path.splitext(os.path.basename(p))[0])

    jobs = []
    for prefab, slugs in sorted(wanted.items()):
        g = path_guid.get(prefab)
        if not g:
            print(f"  [miss] {prefab}")
            continue
        for slug in slugs:
            jobs.append((prefab, guid_asset[g], slug, verify))

    prefabs = {}
    import concurrent.futures as cf

    workers = max(1, min(8, (os.cpu_count() or 4)))
    done = 0
    with cf.ProcessPoolExecutor(max_workers=workers) as ex:
        for slug, prefab, keep, err in ex.map(_worker, jobs):
            done += 1
            if err:
                print(f"  [err] {prefab}: {err}")
            prefabs[slug] = {"prefab": prefab, "systems": keep}
            if done % 50 == 0:
                print(f"  {done}/{len(jobs)} …", flush=True)

    total = sum(len(v["systems"]) for v in prefabs.values())
    print(f"prefabs={len(prefabs)} effective_systems={total}")
    if verify:
        verify_against_api(prefabs)
        return

    os.makedirs(out_dir, exist_ok=True)
    written = 0
    for slug, v in prefabs.items():
        payload = {"prefab": v["prefab"], "systems": [{"idx": s["idx"], "name": s["name"], "goPath": s["goPath"], "customData": s["customData"]} for s in v["systems"]]}
        path = os.path.join(out_dir, slug + ".json")
        json.dump(payload, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        if v["systems"]:
            written += 1
    print(f"→ {out_dir}/ （有内容的 {written} 个文件）")
    if combined:
        json.dump({"prefabs": prefabs}, open(combined, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        print(f"→ {combined}")


def _cmp_fields(a, b):
    """逐字段对账：返回不一致的字段名列表（wrap 不参与，见下）"""
    diffs = []
    for f in ("enabled", "mode1", "comp1"):
        if (a or {}).get(f) != (b or {}).get(f):
            diffs.append(f)
    ca = (a or {}).get("custom1") or []
    cb = (b or {}).get("custom1") or []
    for i in range(4):
        x = ca[i] if i < len(ca) else {}
        y = cb[i] if i < len(cb) else {}
        for f in ("modeName", "curveMultiplier", "constant", "constantMin", "constantMax"):
            vx, vy = x.get(f), y.get(f)
            if isinstance(vx, (int, float)) and isinstance(vy, (int, float)):
                if abs(float(vx) - float(vy)) > 1e-4:
                    diffs.append(f"c{i}.{f}")
            elif vx != vy:
                diffs.append(f"c{i}.{f}")
        kx = ((x.get("curve") or {}).get("keys")) or []
        ky = ((y.get("curve") or {}).get("keys")) or []
        if len(kx) != len(ky):
            diffs.append(f"c{i}.keys.len")
        else:
            for j, (p, q) in enumerate(zip(kx, ky)):
                for f in ("t", "v", "inT", "outT", "inW", "outW"):
                    if abs(float(p.get(f, 0)) - float(q.get(f, 0))) > 1e-4:
                        diffs.append(f"c{i}.k{j}.{f}")
    return diffs


def verify_against_api(prefabs):
    """对账：8 个 r38 重导过的 preset，逐系统比 customData（YAML 解析 vs Unity API 真值）"""
    api_dir = "public/unity-presets/unity-api"
    by_slug = prefabs
    tot = same = miss = 0
    field_hits = {}
    bad = []
    for slug, v in sorted(by_slug.items()):
        f = os.path.join(api_dir, slug + ".json")
        if not os.path.exists(f):
            continue
        d = json.load(open(f, encoding="utf-8"))
        api_sys = d.get("systems") or []
        if not any(s.get("customData") for s in api_sys):
            continue
        buckets = {}
        for s in v["systems"]:
            buckets.setdefault(key_of(s["goPath"], s["name"]), []).append(s)
        used = {}
        for s in api_sys:
            k = key_of(s.get("goPath", ""), s.get("name", ""))
            cand = buckets.get(k)
            if not cand:
                miss += 1
                print(f"  [miss] {slug} {k}")
                continue
            idx = used.get(k, 0)
            used[k] = idx + 1
            y = cand[min(idx, len(cand) - 1)]
            a = s.get("customData")
            tot += 1
            diffs = _cmp_fields(a, y["customData"])
            if diffs:
                bad.append((slug, k, diffs, a, y["customData"]))
                for x in diffs:
                    field_hits[x] = field_hits.get(x, 0) + 1
            else:
                same += 1
    print(f"verify: systems={tot} match={same} diff={len(bad)} miss={miss}")
    if field_hits:
        print("  不一致字段分布：", json.dumps(field_hits, ensure_ascii=False, sort_keys=True))
    for slug, k, diffs, a, b in bad[:6]:
        print(f"  [diff] {slug} {k} :: {diffs[:6]}")
        print("    api:", json.dumps(a, ensure_ascii=False)[:260])
        print("    yml:", json.dumps(b, ensure_ascii=False)[:260])


if __name__ == "__main__":
    main()
