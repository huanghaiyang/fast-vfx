#!/usr/bin/env python3
"""
unitypackage（YAML 序列化）→ unity-dump.json

背景：这个包里的 .prefab/.mat 是 Unity YAML 文本（`--- !u!198 &...`），
UnityPy 只能读二进制序列化文件，会对它们返回 0 个对象，所以单独写这个解析器。

用法：
  python tools/unity-yaml-dump.py <解包后的包目录> <输出目录> [--max-tex=512]
  （包目录 = 把 .unitypackage 当 tar.gz 解开后的目录，里面是 <guid>/asset|pathname）

做的事：
  - 按 guid 建索引，解析每个 prefab 里的 GameObject / Transform / ParticleSystem / Renderer
  - 材质 → 贴图（GUID 链）解析，把用到的贴图导出并压到 ≤512
  - 子发射按 GUID/名字接线
  - 输出与 tools/unity-dump.py 相同 schema 的 unity-dump.json，可直接喂 unity-convert.mjs
"""

import json
import math
import os
import re
import sys
import time

import yaml

try:
    from PIL import Image
except ImportError:
    Image = None

TEX_MAX = 512

SHAPE_ENUM = {
    0: "Sphere",
    1: "Sphere",
    2: "Hemisphere",
    3: "Hemisphere",
    4: "Cone",
    5: "Box",
    6: "Mesh",
    7: "Cone",
    8: "ConeVolume",
    9: "ConeVolume",
    10: "Circle",
    11: "CircleEdge",
    12: "CircleEdge",
    13: "Mesh",
    14: "Mesh",
    15: "Box",
    16: "Box",
    17: "Donut",
    18: "Rectangle",
    19: "Sprite",
    20: "Sprite",
}

CID_GO = "1"
CID_TRANSFORM = "4"
CID_PS = "198"
CID_RENDERER = "199"
CID_MATERIAL = "21"


def log(m):
    print(m, flush=True)


def safe(fn, d=None):
    try:
        return fn()
    except Exception:
        return d


def fnum(v, d=0.0):
    """YAML 里同名字段有时是标量、有时是 MinMaxCurve 字典，这里只取真数字"""
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else d


def inum(v, d=0):
    return int(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else d


def slugify(name):
    s = re.sub(r"[^A-Za-z0-9_.-]+", "_", name or "asset").strip("_")
    return s or "asset"


def clean_path(raw):
    """pathname 内容末尾带二进制残留（\\n00），取第一行"""
    return raw.split("\n")[0].strip().replace("\\", "/")


# ----------------------------- YAML 文档切分 -----------------------------

DOC_RE = re.compile(r"^--- !u!(\d+) &(\d+).*$", re.M)
LOADER = getattr(yaml, "CSafeLoader", yaml.SafeLoader)
WANT_CID = {"1", "4", "198", "199"}


def parse_yaml_docs(path, cids=None):
    txt = open(path, encoding="utf-8", errors="ignore").read()
    docs = {}
    marks = list(DOC_RE.finditer(txt))
    for i, m in enumerate(marks):
        cid, fid = m.group(1), m.group(2)
        if cids is not None and cid not in cids:
            continue
        start = m.end()
        end = marks[i + 1].start() if i + 1 < len(marks) else len(txt)
        body = txt[start:end]
        try:
            tree = yaml.load(body, Loader=LOADER)
        except Exception:
            continue
        if isinstance(tree, dict) and tree:
            key = next(iter(tree))
            docs[fid] = (cid, tree[key] or {})
    return docs


# ----------------------------- MinMaxCurve / 渐变 -----------------------------

def curve_points(curve, total):
    """maxCurve / minCurve 的 m_Curve 采样点 → 归一化 t"""
    if not isinstance(curve, dict):
        return None
    keys = curve.get("m_Curve") or []
    out = []
    for k in keys:
        if not isinstance(k, dict):
            continue
        t = float(k.get("time", 0) or 0)
        v = float(k.get("value", 0) or 0)
        out.append({"t": max(0.0, min(1.0, t / total if total > 0 and t > 1.0 else t)), "v": v})
    out.sort(key=lambda p: p["t"])
    if out and out[0]["t"] > 0.001:
        out.insert(0, {"t": 0.0, "v": out[0]["v"]})
    if out and out[-1]["t"] < 0.999:
        out.append({"t": 1.0, "v": out[-1]["v"]})
    return out or None


def mm_points(v, total):
    """MinMaxCurve → 采样点；常量模式返回两点直线"""
    if not isinstance(v, dict):
        return None
    state = int(v.get("minMaxState", 0) or 0)
    scalar = v.get("scalar")
    min_scalar = v.get("minScalar")
    if state == 0:
        val = max(float(scalar or 0), float(min_scalar or 0))
        return [{"t": 0.0, "v": val}, {"t": 1.0, "v": val}]
    if state == 2:
        lo = float(min_scalar or 0)
        hi = float(scalar if scalar is not None else lo)
        mid = (lo + hi) / 2
        return [{"t": 0.0, "v": mid}, {"t": 1.0, "v": mid}]
    mult = float(scalar) if isinstance(scalar, (int, float)) else 1.0
    pts = curve_points(v.get("maxCurve"), total)
    if pts:
        return [{"t": p["t"], "v": p["v"] * mult} for p in pts]
    return None


def mm_range(v, total):
    if not isinstance(v, dict):
        return [0.0, 0.0]
    state = int(v.get("minMaxState", 0) or 0)
    scalar = v.get("scalar")
    min_scalar = v.get("minScalar")
    if state == 0:
        val = max(float(scalar or 0), float(min_scalar or 0))
        return [val, val]
    if state == 2:
        lo = float(min_scalar or 0)
        hi = float(scalar if scalar is not None else lo)
        return [min(lo, hi), max(lo, hi)]
    mult = float(scalar) if isinstance(scalar, (int, float)) else 1.0
    lo_pts = curve_points(v.get("minCurve"), total) or []
    hi_pts = curve_points(v.get("maxCurve"), total) or []
    vals = [p["v"] * mult for p in lo_pts + hi_pts]
    if not vals:
        return [0.0, 0.0]
    return [min(vals), max(vals)]


def gradient_stops(grad):
    """Unity 渐变 key0..7 + ctime/atime（0..65535）→ [{t,color:[r,g,b,a]}]"""
    if not isinstance(grad, dict):
        return None
    m = grad.get("maxGradient") or grad
    stops = []
    n_col = int(m.get("m_NumColorKeys", 0) or 0)
    n_alpha = int(m.get("m_NumAlphaKeys", 0) or 0)
    for i in range(max(1, min(8, n_col))):
        c = m.get(f"key{i}")
        if not isinstance(c, dict):
            continue
        t = float(m.get(f"ctime{i}", 0) or 0) / 65535.0
        stops.append({"t": max(0.0, min(1.0, t)), "color": [float(c.get("r", 1)), float(c.get("g", 1)), float(c.get("b", 1)), 1.0]})
    if not stops:
        for i in range(max(1, min(8, n_alpha))):
            c = m.get(f"key{i}")
            if isinstance(c, dict):
                t = float(m.get(f"atime{i}", 0) or 0) / 65535.0
                stops.append({"t": t, "color": [1, 1, 1, float(c.get("a", 1))]})
    if not stops:
        return None
    # 把 alpha 并到最近的色标
    for i in range(max(0, min(8, n_alpha))):
        c = m.get(f"key{i}")
        if not isinstance(c, dict):
            continue
        t = max(0.0, min(1.0, float(m.get(f"atime{i}", 0) or 0) / 65535.0))
        a = float(c.get("a", 1))
        best = min(stops, key=lambda s: abs(s["t"] - t))
        best["color"][3] = a
    stops.sort(key=lambda s: s["t"])
    return stops


# ----------------------------- 包索引 -----------------------------

def build_index(pkg_dir, dump):
    guid_path = {}
    guid_asset = {}
    for g in os.listdir(pkg_dir):
        d = os.path.join(pkg_dir, g)
        if not os.path.isdir(d):
            continue
        pn = os.path.join(d, "pathname")
        if os.path.exists(pn):
            guid_path[g] = clean_path(open(pn, encoding="utf-8", errors="ignore").read())
        a = os.path.join(d, "asset")
        if os.path.exists(a):
            guid_asset[g] = a
    log(f"  资产索引 {len(guid_path)} 条")
    return guid_path, guid_asset


# ----------------------------- 材质 / 贴图 -----------------------------

def load_material(guid, guid_asset, guid_path, cache):
    if guid in cache:
        return cache[guid]
    info = {
        "name": "",
        "shaderName": "",
        "keywords": [],
        "texture": "",
        "textureGuid": "",
        "uvScale": [1.0, 1.0],
        "uvOffset": [0.0, 0.0],
    }
    path = guid_asset.get(guid)
    if path:
        docs = parse_yaml_docs(path, {CID_MATERIAL})
        for cid, tree in docs.values():
            props = tree.get("m_SavedProperties") or {}
            info["name"] = str(tree.get("m_Name") or "")
            kws = tree.get("m_ValidKeywords")
            if isinstance(kws, list):
                info["keywords"] = [str(k) for k in kws if k]
            texenvs = props.get("m_TexEnvs") or []
            picked = None
            placeholders = {"none", "default", "white", "black", "grey", "gray", "empty"}
            for entry in texenvs:
                if not isinstance(entry, dict):
                    continue
                prop = str(next(iter(entry))) if entry else ""
                inner = entry.get(prop) if entry else None
                tex = (inner or {}).get("m_Texture") if isinstance(inner, dict) else None
                if not isinstance(tex, dict) or not tex.get("guid"):
                    continue
                tguid = str(tex["guid"])
                if tguid.startswith("0000000000000000"):
                    continue
                tex_name = os.path.splitext(os.path.basename(guid_path.get(tguid, "")))[0]
                if tex_name.strip().lower() in placeholders:
                    continue
                p = prop.lower()
                if p in ("_maintex", "_maintexture", "_basemap"):
                    score = 4
                elif "alpha" in p or "decal" in p:
                    score = 3
                elif "main" in p or "detail" in p or "noise" in p:
                    score = 2
                else:
                    score = 1
                if picked is None or score > picked[0]:
                    sc = (inner or {}).get("m_Scale") if isinstance(inner, dict) else None
                    of = (inner or {}).get("m_Offset") if isinstance(inner, dict) else None
                    uv_s = [fnum((sc or {}).get("x"), 1.0), fnum((sc or {}).get("y"), 1.0)]
                    uv_o = [fnum((of or {}).get("x"), 0.0), fnum((of or {}).get("y"), 0.0)]
                    picked = (score, tguid, uv_s, uv_o)
                if score >= 4:
                    break
            if picked:
                info["textureGuid"] = picked[1]
                info["texture"] = os.path.splitext(os.path.basename(guid_path.get(picked[1], "")))[0]
                if len(picked) > 2:
                    info["uvScale"] = picked[2]
                    info["uvOffset"] = picked[3]
            shader = tree.get("m_Shader") or {}
            shader_guid = shader.get("guid") if isinstance(shader, dict) else None
            if shader_guid:
                info["shaderName"] = os.path.splitext(os.path.basename(guid_path.get(shader_guid, "")))[0]
            # 混合模式线索：材质名 / 关键字 / 渲染队列
            hint = (info["name"] + " " + info["shaderName"] + " " + " ".join(info["keywords"])).lower()
            if "add" in hint or "oneone" in hint:
                info["keywords"].append("additive")
            if "alpha" in hint or "soft" in hint or "transparent" in hint:
                info["keywords"].append("alpha")
            break
    cache[guid] = info
    return info


def export_texture(guid, guid_asset, guid_path, out_dir, dump, copied, cache):
    if guid in cache:
        return cache[guid]
    src = guid_asset.get(guid)
    rel = guid_path.get(guid, "")
    name = os.path.splitext(os.path.basename(rel))[0]
    file_name = slugify(name) + ".png"
    dst = os.path.join(out_dir, "textures", file_name)
    res = {"name": name, "file": "textures/" + file_name}
    try:
        os.makedirs(os.path.join(out_dir, "textures"), exist_ok=True)
        if not os.path.exists(dst) and src:
            data = open(src, "rb").read()
            if rel.lower().endswith(".png"):
                img = Image.open(src) if Image else None
                if img:
                    if max(img.size) > TEX_MAX:
                        img = img.convert("RGBA") if img.mode != "RGBA" else img
                        img.thumbnail((TEX_MAX, TEX_MAX), Image.LANCZOS)
                    img.save(dst, optimize=True)
                else:
                    open(dst, "wb").write(data)
            elif Image:
                img = Image.open(src)
                if max(img.size) > TEX_MAX:
                    img.thumbnail((TEX_MAX, TEX_MAX), Image.LANCZOS)
                img.save(dst, optimize=True)
        if os.path.exists(dst):
            dump["textures"].append(res)
            copied.add(file_name)
    except Exception as e:
        dump["warnings"].append(f"贴图导出失败 {name}: {e}")
    cache[guid] = res
    return res


# ----------------------------- 单个 prefab -----------------------------

def local_xf(go_fid, go_tree, docs):
    """单个 GameObject 的 local transform（四元数形式，便于父链累乘）
    返回 (transform_fid, xf)"""
    for c in go_tree.get("m_Component") or []:
        comp = c.get("component") if isinstance(c, dict) else None
        if not isinstance(comp, dict):
            continue
        fid = str(comp.get("fileID", ""))
        if fid in docs and docs[fid][0] == CID_TRANSFORM:
            tr = docs[fid][1]
            pos = tr.get("m_LocalPosition") or {}
            rot = tr.get("m_LocalRotation") or {}
            scl = tr.get("m_LocalScale") or {}
            q = [float(rot.get(k, 0) or 0) for k in ("x", "y", "z", "w")]
            if abs(q[0]) + abs(q[1]) + abs(q[2]) + abs(q[3]) < 1e-8:
                q = [0.0, 0.0, 0.0, 1.0]
            return fid, {
                "pos": [float(pos.get("x", 0)), float(pos.get("y", 0)), float(pos.get("z", 0))],
                "quat": q,
                "scale": [float(scl.get("x", 1)), float(scl.get("y", 1)), float(scl.get("z", 1))],
            }
    return None, None


def qmul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return [
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    ]


def qrot(q, v):
    x, y, z, w = q
    # v' = v + 2w(q×v) + 2(q×(q×v))
    qv = [x, y, z]
    uv = [qv[1] * v[2] - qv[2] * v[1], qv[2] * v[0] - qv[0] * v[2], qv[0] * v[1] - qv[1] * v[0]]
    uuv = [qv[1] * uv[2] - qv[2] * uv[1], qv[2] * uv[0] - qv[0] * uv[2], qv[0] * uv[1] - qv[1] * uv[0]]
    return [
        v[0] + 2.0 * (w * uv[0] + uuv[0]),
        v[1] + 2.0 * (w * uv[1] + uuv[1]),
        v[2] + 2.0 * (w * uv[2] + uuv[2]),
    ]


def world_xf(go_fid, go_by_fid, tr_owner, docs, cache, depth=0):
    """沿 m_Father 链累乘，得到世界位置 / 世界旋转 / 世界缩放。
    注意 Unity prefab 里 GameObject 的 m_Father 指向的是父级 Transform 组件，
    必须先用 tr_owner 反查成父级 GameObject，否则父链全部断掉。"""
    if go_fid in cache:
        return cache[go_fid]
    if depth > 32:
        cache[go_fid] = None
        return None
    go_tree = go_by_fid.get(go_fid) or {}
    tr_fid, xf = local_xf(go_fid, go_tree, docs)
    if not xf:
        cache[go_fid] = None
        return None
    father_tr = str((go_tree.get("m_Father") or {}).get("fileID", "0"))
    parent = None
    if father_tr not in ("0", "", "None"):
        parent_go = tr_owner.get(father_tr)
        if parent_go and parent_go != go_fid:
            parent = world_xf(parent_go, go_by_fid, tr_owner, docs, cache, depth + 1)
    if parent:
        scaled = [xf["pos"][i] * parent["scale"][i] for i in range(3)]
        xf = {
            "pos": [parent["pos"][i] + qrot(parent["quat"], scaled)[i] for i in range(3)],
            "quat": qmul(parent["quat"], xf["quat"]),
            "scale": [parent["scale"][i] * xf["scale"][i] for i in range(3)],
        }
    cache[go_fid] = xf
    return xf


def quat_to_euler(q):
    x, y, z, w = [float(q.get(k, 0) or 0) for k in ("x", "y", "z", "w")]
    if w == 0 and x == 0 and y == 0 and z == 0:
        return [0, 0, 0]
    sinr = 2 * (w * x + y * z)
    cosr = 1 - 2 * (x * x + y * y)
    roll = math.degrees(math.atan2(sinr, cosr))
    sinp = 2 * (w * y - z * x)
    pitch = math.degrees(math.asin(max(-1.0, min(1.0, sinp))))
    siny = 2 * (w * z + x * y)
    cosy = 1 - 2 * (y * y + z * z)
    yaw = math.degrees(math.atan2(siny, cosy))
    return [pitch, yaw, roll]


def shape_of(sm):
    raw = sm.get("type", 0)
    try:
        name = SHAPE_ENUM.get(int(raw), "Sphere")
    except Exception:
        name = "Sphere"
    scale = sm.get("m_Scale") or {}
    radius = sm.get("radius", 0.1)
    return {
        "type": name,
        "radius": fnum(radius, 0.1),
        "angle": fnum(sm.get("angle"), 0.0),
        "scale": [float(scale.get("x", 1)), float(scale.get("y", 1)), float(scale.get("z", 1))],
        "box": None,
        "surface": fnum(sm.get("radiusThickness"), 1.0) < 0.5,
    }


def prefab_particles(guid, docs, guid_path, guid_asset, mat_cache, tex_cache, tex_copied, out_dir, dump, prefab_ps_names):
    """返回该系统列表（未接线子发射）"""
    go_by_fid = {fid: tree for fid, (cid, tree) in docs.items() if cid == CID_GO}
    ps_by_fid = {fid: tree for fid, (cid, tree) in docs.items() if cid == CID_PS}
    r_by_go = {}
    for fid, (cid, tree) in docs.items():
        if cid != CID_RENDERER:
            continue
        go = tree.get("m_GameObject") or {}
        r_by_go[str(go.get("fileID", ""))] = tree

    rel = guid_path.get(guid, "")
    prefab_name = os.path.splitext(os.path.basename(rel))[0]
    folder = "/".join(rel.split("/")[:-1])
    entries = []
    name_by_ps = {}
    world_cache = {}
    tr_owner = {}
    for go_fid, go_tree in go_by_fid.items():
        for c in go_tree.get("m_Component") or []:
            comp = c.get("component") if isinstance(c, dict) else None
            if not isinstance(comp, dict):
                continue
            fid = str(comp.get("fileID", ""))
            if fid in docs and docs[fid][0] == CID_TRANSFORM:
                tr_owner[fid] = go_fid
    for ps_fid, ps in ps_by_fid.items():
        go_ref = ps.get("m_GameObject") or {}
        go_fid = str(go_ref.get("fileID", ""))
        go_tree = go_by_fid.get(go_fid, {})
        name = go_tree.get("m_Name") or prefab_name
        tr = None
        xf = world_xf(go_fid, go_by_fid, tr_owner, docs, world_cache) if go_fid else None
        r = r_by_go.get(go_fid, {})
        renderer = r.get("ParticleSystemRenderer", r) if isinstance(r, dict) and "ParticleSystemRenderer" in r else r

        length = max(0.1, float(ps.get("lengthInSec", 2) or 2))
        initial = ps.get("InitialModule") or {}
        emission = ps.get("EmissionModule") or {}
        shape = ps.get("ShapeModule") or {}
        size_m = ps.get("SizeModule") or {}
        vel_m = ps.get("VelocityModule") or {}
        noise_m = ps.get("NoiseModule") or {}
        rot_m = ps.get("RotationModule") or {}
        color_m = ps.get("ColorModule") or {}
        uv_m = ps.get("UVModule") or {}
        collision_m = ps.get("CollisionModule") or {}
        sub_m = ps.get("SubModule") or {}

        entry = {
            "name": name,
            "gameObject": name,
            "lengthInSec": length,
            "looping": bool(int(ps.get("looping", 1) or 0)),
            "maxParticles": int(float(initial.get("maxNumParticles", 1000) or 1000)),
            "duration": mm_range(ps.get("startDelay"), length)[1],
            "emission": {"rate": 0, "bursts": []},
            "shape": shape_of(shape),
            "lifetime": mm_range(initial.get("startLifetime"), length),
            "speed": mm_range(initial.get("startSpeed"), length),
            "size": mm_range(initial.get("startSize"), length),
            # Unity 粒子是 3D 尺寸（startSize 为 X，startSizeY/Z 单独给），
            # 只取 X 会把长条火舌/水花压成正方形贴片——形状错的主因之一
            "size3D": bool(int(initial.get("startSize3D", 0) or 0)),
            "sizeY": mm_range(initial.get("startSizeY"), length),
            "sizeZ": mm_range(initial.get("startSizeZ"), length),
            "startDelay": mm_range(ps.get("startDelay"), length),
            "simulationSpace": int(ps.get("moveWithTransform", 1) or 0),
            "prewarm": bool(int(ps.get("prewarm", 0) or 0)),
            "gravityModifier": fnum(initial.get("gravityModifier"), 0.0),
            "damping": 0.2,
            "sizeOverLifetime": None,
            "colorOverLifetime": None,
            "rotation": None,
            "startRotation": mm_range(initial.get("startRotation"), length),
            "velocity": None,
            "noise": None,
            "textureSheet": None,
            "collision": None,
            "renderMode": "Billboard",
            "meshName": "",
            "texture": "",
            "material": {"shaderName": "", "keywords": []},
            "subEmitters": [],
            "position": xf["pos"] if xf else [0, 0, 0],
            "rotationEuler": quat_to_euler(dict(zip(("x", "y", "z", "w"), xf["quat"]))) if xf else [0, 0, 0],
            "scale": xf["scale"] if xf else [1, 1, 1],
            "root": prefab_name,
            "folder": folder,
            "warnings": [],
        }

        if int(emission.get("enabled", 1) or 0):
            entry["emission"]["rate"] = mm_range(emission.get("rateOverTime"), length)[1]
        for b in emission.get("m_Bursts") or []:
            if not isinstance(b, dict):
                continue
            cnt = mm_range(b.get("countCurve"), length)[1]
            entry["emission"]["bursts"].append(
                {
                    "time": fnum(b.get("time"), 0.0),
                    "count": int(round(cnt)),
                    "cycles": int(b.get("cycleCount", 1) or 1),
                }
            )

        if int(size_m.get("enabled", 0) or 0):
            entry["sizeOverLifetime"] = mm_points(size_m.get("curve"), length)

        if int(color_m.get("enabled", 0) or 0):
            entry["colorOverLifetime"] = gradient_stops(color_m.get("gradient"))
        if not entry["colorOverLifetime"]:
            entry["colorOverLifetime"] = gradient_stops({"maxGradient": (initial.get("startColor") or {}).get("maxGradient")})

        if int(rot_m.get("enabled", 0) or 0):
            rng = mm_range(rot_m.get("curve") or rot_m.get("x"), length)
            entry["rotation"] = {"speed": [rng[0] * 57.2958, rng[1] * 57.2958]}

        if int(vel_m.get("enabled", 0) or 0):
            entry["velocity"] = {
                "space": "world" if int(vel_m.get("inWorldSpace", 0) or 0) else "local",
                "x": mm_points(vel_m.get("x"), length),
                "y": mm_points(vel_m.get("y"), length),
                "z": mm_points(vel_m.get("z"), length),
                "orbital": vel_m.get("orbitalZ"),
                "radial": vel_m.get("radial"),
            }

        if int(noise_m.get("enabled", 0) or 0):
            entry["noise"] = {
                "strength": fnum(noise_m.get("strength"), 0.0),
                "frequency": fnum(noise_m.get("frequency"), 1.0),
                "scroll": fnum(noise_m.get("scrollSpeed"), 0.0),
                "damping": 0.4 if int(noise_m.get("damping", 0) or 0) else 0.0,
                "octaves": int(noise_m.get("octaves", 1) or 1),
            }

        if int(uv_m.get("enabled", 0) or 0):
            entry["textureSheet"] = {
                "cols": int(fnum(uv_m.get("tilesX"), 1)),
                "rows": int(fnum(uv_m.get("tilesY"), 1)),
                "fps": fnum(uv_m.get("fps"), 20.0),
                "cycleCount": int(uv_m.get("cycles", 1) or 1),
            }

        if int(collision_m.get("enabled", 0) or 0):
            entry["collision"] = {
                "enabled": True,
                "floor": 0.0,
                "bounce": fnum(collision_m.get("m_Bounce"), 0.3),
                "friction": 0.7,
                "kill": fnum(collision_m.get("m_EnergyLossOnCollision"), 0.0) > 0.5,
            }

        mode = int(renderer.get("m_RenderMode", 0) or 0)
        # Unity ParticleSystemRenderMode 的枚举顺序是
        # 0 Billboard / 1 Stretch / 2 HorizontalBillboard / 3 VerticalBillboard / 4 Mesh / 5 None
        # 之前把 2 当成 Mesh、3 当成 Trail，导致水平地面片被实例化成实体网格、真网格反而变贴片。
        entry["renderMode"] = {
            0: "Billboard",
            1: "Stretch",
            2: "HorizontalBillboard",
            3: "VerticalBillboard",
            4: "Mesh",
            5: "None",
        }.get(mode, "Billboard")
        # 渲染器语义：朝向对齐 / 枢轴 / UV 翻转 / 拉伸长度 / 软粒子，这些决定贴片怎么摆
        entry["renderAlignment"] = int(renderer.get("m_RenderAlignment", 0) or 0)
        piv = renderer.get("m_Pivot") or {}
        entry["pivot"] = [fnum(piv.get("x"), 0.0), fnum(piv.get("y"), 0.0), fnum(piv.get("z"), 0.0)]
        flip = renderer.get("m_Flip") or {}
        entry["uvFlip"] = [int(fnum(flip.get("x"), 0)), int(fnum(flip.get("y"), 0))]
        entry["lengthScale"] = fnum(renderer.get("m_LengthScale"), 1.0)
        entry["velocityScale"] = fnum(renderer.get("m_CameraVelocityScale"), 0.0)
        entry["minParticleSize"] = fnum(renderer.get("m_MinParticleSize"), 0.0)
        entry["maxParticleSize"] = fnum(renderer.get("m_MaxParticleSize"), 1000.0)
        mesh_ref = renderer.get("m_Mesh") or {}
        mesh_guid = mesh_ref.get("guid")
        entry["meshGuid"] = str(mesh_guid or "")
        entry["meshFileID"] = str(mesh_ref.get("fileID") or "")
        if mesh_guid:
            entry["meshName"] = os.path.splitext(os.path.basename(guid_path.get(mesh_guid, "")))[0]

        mats = renderer.get("m_Materials") or []
        if mats and isinstance(mats[0], dict) and mats[0].get("guid"):
            m = load_material(str(mats[0]["guid"]), guid_asset, guid_path, mat_cache)
            entry["material"] = {"shaderName": m["shaderName"], "keywords": m["keywords"]}
            entry["uvScale"] = m.get("uvScale", [1.0, 1.0])
            entry["uvOffset"] = m.get("uvOffset", [0.0, 0.0])
            if m["textureGuid"]:
                tex = export_texture(m["textureGuid"], guid_asset, guid_path, out_dir, dump, tex_copied, tex_cache)
                entry["texture"] = tex["name"]

        # 子发射：记录原始引用，稍后统一接线
        for s in sub_m.get("subEmitters") or []:
            if not isinstance(s, dict):
                continue
            em = s.get("emitter") or {}
            if not em.get("fileID"):
                continue
            entry["subEmitters"].append(
                {
                    "_guid": str(em.get("guid") or guid),
                    "_fid": str(em.get("fileID")),
                    "trigger": {0: "death", 1: "ground", 2: "death"}.get(int(s.get("type", 0) or 0), "death"),
                    "count": 5,
                    "inherit": 0.3,
                    "spread": 45,
                }
            )

        name_by_ps[ps_fid] = name
        entries.append(entry)

    prefab_ps_names[guid] = name_by_ps
    return entries


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    pkg_dir = sys.argv[1]
    out_dir = sys.argv[2]
    global TEX_MAX
    shard = 0
    of = 1
    for a in sys.argv[3:]:
        if a.startswith("--max-tex="):
            TEX_MAX = int(a.split("=", 1)[1])
        elif a.startswith("--shard="):
            shard = int(a.split("=", 1)[1])
        elif a.startswith("--of="):
            of = max(1, int(a.split("=", 1)[1]))
    os.makedirs(out_dir, exist_ok=True)

    dump = {
        "generator": "fastvfx-unity-yaml-dump",
        "version": 1,
        "source": os.path.basename(os.path.abspath(pkg_dir)),
        "name": "Super Realistic ARPG FX Bundle",
        "textures": [],
        "meshes": [],
        "particles": [],
        "animations": [],
        "warnings": [],
    }

    log("① 建索引…")
    guid_path, guid_asset = build_index(pkg_dir, dump)
    prefabs = [g for g, p in guid_path.items() if p.lower().endswith(".prefab")]
    if of > 1:
        prefabs = [g for i, g in enumerate(prefabs) if i % of == shard]
    log(f"  prefab {len(prefabs)} 个（分片 {shard + 1}/{of}）")

    mat_cache = {}
    tex_cache = {}
    tex_copied = set()
    prefab_ps_names = {}
    raw_subs = []

    log("② 解析 prefab…")
    done = 0
    for guid in prefabs:
        path = guid_asset.get(guid)
        if not path:
            continue
        t0 = time.time()
        try:
            docs = parse_yaml_docs(path)
        except Exception as e:
            dump["warnings"].append(f"prefab 解析失败 {guid}: {e}")
            continue
        cost = time.time() - t0
        if cost > 2:
            log(f"  慢文件 {cost:.1f}s {round(os.path.getsize(path)/1e6,1)}MB {guid_path.get(guid)}")
        try:
            entries = prefab_particles(guid, docs, guid_path, guid_asset, mat_cache, tex_cache, tex_copied, out_dir, dump, prefab_ps_names)
        except Exception as e:
            dump["warnings"].append(f"系统解析失败 {guid_path.get(guid)}: {e}")
            continue
        if not entries:
            continue
        dump["particles"].extend(entries)
        for e in entries:
            if e["subEmitters"]:
                raw_subs.append(e)
        done += 1
        if done % 50 == 0 or done < 5:
            log(f"  已解析 {done} 个 prefab / 粒子系统 {len(dump['particles'])}")

    log("③ 子发射接线…")
    for entry in raw_subs:
        for s in entry["subEmitters"]:
            g = s.pop("_guid", "")
            fid = s.pop("_fid", "")
            name = prefab_ps_names.get(g, {}).get(fid, "")
            if name:
                s["target"] = name

    path = os.path.join(out_dir, f"unity-dump.shard{shard}.json" if of > 1 else "unity-dump.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(dump, f, ensure_ascii=False, indent=1)

    log(f"✓ {path}")
    log(f"  粒子系统 {len(dump['particles'])} / prefab {done} / 贴图 {len(dump['textures'])} / 警告 {len(dump['warnings'])}")


if __name__ == "__main__":
    main()
