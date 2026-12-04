#!/usr/bin/env python3
"""
unitypackage → unity-dump.json（供 tools/unity-convert.mjs 转成 FastVFX 工程）

依赖：pip install UnityPy
用法：
    python tools/unity-dump.py <xxx.unitypackage | 解包后的目录> [输出目录] [--max-tex=512]

约定：
  - .unitypackage 是 tar.gz，UnityPy 能直接读；也可以先用 tar 解包再给目录
  - 本脚本不做「还原」，只做「读懂 + 扁平化」：把 Unity 的 typetree 拆成
    曲线采样点、颜色渐变、模块开关，输出与 Unity 无关的中性 JSON
  - 只导出被粒子材质真正引用到的贴图 / 网格（大包里不相关的 UI、场景贴图一律跳过）
  - 贴图最大边长默认压到 512，避免上千张 4K 贴图把仓库撑爆
  - 所有解析失败都记进 dump["warnings"]，不会中断整个包
"""

import json
import math
import os
import re
import sys
import tarfile

try:
    import UnityPy
except ImportError:
    print("需要 UnityPy：pip install UnityPy", file=sys.stderr)
    sys.exit(2)

try:
    from PIL import Image
except ImportError:
    Image = None


# ----------------------------- 基础工具 -----------------------------

def safe(fn, default=None):
    try:
        return fn()
    except Exception:
        return default


def num(v, d=0.0):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else d


def get(d, *keys, default=None):
    """按多个候选键取值：Unity 不同版本字段名有 m_ 前缀 / 无前缀两种"""
    if not isinstance(d, dict):
        return default
    for k in keys:
        if k in d and d[k] is not None:
            return d[k]
    return default


def enabled(module):
    v = get(module, "enabled", "m_Enabled", default=True)
    return bool(v)


def slugify(name):
    s = re.sub(r"[^A-Za-z0-9_.-]+", "_", name or "asset").strip("_")
    return s or "asset"


def log(msg):
    print(msg, flush=True)


def quat_to_euler_deg(q):
    x, y, z, w = [num(v) for v in (q or [0, 0, 0, 1])]
    # Unity 四元数 → 欧拉（ZXY 顺序再转成 XYZ 度，够贴片摆位用）
    sinr = 2 * (w * x + y * z)
    cosr = 1 - 2 * (x * x + y * y)
    roll = math.degrees(math.atan2(sinr, cosr))
    sinp = 2 * (w * y - z * x)
    pitch = math.degrees(math.asin(max(-1.0, min(1.0, sinp))))
    siny = 2 * (w * z + x * y)
    cosy = 1 - 2 * (y * y + z * z)
    yaw = math.degrees(math.atan2(siny, cosy))
    return [pitch, yaw, roll]


# ----------------------------- 曲线 -----------------------------

def _curve_inner(obj, total):
    """把 {m_Curve:[{time,value}]} / [{time,value}] 统一成采样点"""
    if isinstance(obj, list):
        keys = obj
    elif isinstance(obj, dict):
        keys = get(obj, "m_Curve", "curve", default=None)
        if isinstance(keys, dict):
            keys = get(keys, "m_Curve", "curve", default=None)
    else:
        return None
    if not isinstance(keys, list):
        return None
    out = []
    for k in keys:
        if not isinstance(k, dict):
            continue
        t = num(get(k, "time", "m_Time", default=0))
        v = num(get(k, "value", "m_Value", default=0))
        out.append({"t": max(0.0, min(1.0, t / total if total > 0 and t > 1.0 else t)), "v": v})
    out.sort(key=lambda p: p["t"])
    # 补首尾，抽样的曲线不会缺端点
    if out and out[0]["t"] > 0.001:
        out.insert(0, {"t": 0.0, "v": out[0]["v"]})
    if out and out[-1]["t"] < 0.999:
        out.append({"t": 1.0, "v": out[-1]["v"]})
    return out or None


def curve_points(v, total=1.0):
    """MinMaxCurve → 采样点（优先曲线，其次标量）"""
    if isinstance(v, (int, float)):
        return [{"t": 0.0, "v": float(v)}, {"t": 1.0, "v": float(v)}]
    if not isinstance(v, dict):
        return None
    for key in ("m_Curve", "curve", "m_MinCurve", "minCurve", "m_MaxCurve", "maxCurve"):
        if key in v:
            got = _curve_inner(v[key], total)
            if got:
                return got
    for key in ("m_Scalar", "scalar"):
        if key in v:
            return [{"t": 0.0, "v": num(v[key])}, {"t": 1.0, "v": num(v[key])}]
    return None


def curve_range(v, total=1.0):
    pts = curve_points(v, total)
    if pts:
        return [min(p["v"] for p in pts), max(p["v"] for p in pts)]
    return [num(v), num(v)]


def minmax_range(module_field, total=1.0):
    """MinMaxCurve：分别取 minCurve / maxCurve，缺就退回标量"""
    lo = curve_range(get(module_field, "m_MinCurve", "minCurve", default=module_field), total)
    hi = curve_range(get(module_field, "m_MaxCurve", "maxCurve", default=module_field), total)
    mn = get(module_field, "m_Min", "min", default=None) if isinstance(module_field, dict) else None
    mx = get(module_field, "m_Max", "max", default=None) if isinstance(module_field, dict) else None
    if mn is not None:
        lo = [min(lo[0], num(mn)), max(lo[1], num(mn))]
    if mx is not None:
        hi = [min(hi[0], num(mx)), max(hi[1], num(mx))]
    return [min(lo[0], hi[0]), max(lo[1], hi[1])]


# ----------------------------- 颜色 -----------------------------

def color_of(c):
    if isinstance(c, (list, tuple)):
        vals = [num(v, 1.0) for v in c[:4]]
        while len(vals) < 4:
            vals.append(1.0)
        return vals
    if isinstance(c, dict):
        return [num(c.get("r", 1)), num(c.get("g", 1)), num(c.get("b", 1)), num(c.get("a", 1))]
    return [1.0, 1.0, 1.0, 1.0]


def find_gradient(obj, depth=0):
    """在 MinMaxGradient 里挖出第一个真正的渐变（含 m_ColorKeys）"""
    if not isinstance(obj, dict) or depth > 3:
        return None
    for key in ("m_Gradient", "gradient", "m_MaxGradient", "maxGradient"):
        g = obj.get(key)
        if isinstance(g, dict) and (get(g, "m_ColorKeys", "colorKeys") is not None):
            return g
    for key in ("m_Gradient", "gradient", "m_MaxGradient", "maxGradient"):
        g = obj.get(key)
        if isinstance(g, dict):
            got = find_gradient(g, depth + 1)
            if got:
                return got
    return None


def gradient_stops(module):
    if not isinstance(module, dict):
        return None
    g = find_gradient(module)
    if not g:
        col = get(module, "m_StartColor", "startColor", default=None)
        return [{"t": 0.0, "color": color_of(col)}, {"t": 1.0, "color": color_of(col)}] if col else None
    keys = get(g, "m_ColorKeys", "colorKeys", default=[]) or []
    stops = []
    for k in keys:
        t = num(get(k, "m_Time", "time", default=0))
        c = color_of(get(k, "m_Color", "color", default=[1, 1, 1, 1]))
        stops.append({"t": max(0.0, min(1.0, t)), "color": c})
    alphas = get(g, "m_AlphaKeys", "alphaKeys", default=[]) or []
    for k in alphas:
        t = max(0.0, min(1.0, num(get(k, "m_Time", "time", default=0))))
        a = num(get(k, "m_Alpha", "alpha", default=1))
        if not stops:
            stops.append({"t": t, "color": [1, 1, 1, a]})
            continue
        nearest = min(stops, key=lambda s: abs(s["t"] - t))
        nearest["color"] = nearest["color"][:3] + [a]
    stops.sort(key=lambda s: s["t"])
    return stops or None


# ----------------------------- 形状 / 枚举 -----------------------------

SHAPE_ENUM = {
    0: "Sphere",
    1: "Hemisphere",
    2: "Cone",
    3: "Box",
    4: "Mesh",
    5: "ConeVolume",
    6: "Circle",
    7: "CircleEdge",
    8: "Donut",
    9: "Rectangle",
    10: "Sprite",
    11: "Sprite",
}


def shape_of(module):
    raw = get(module, "m_ShapeType", "shapeType", default=0)
    if isinstance(raw, str):
        name = raw
    else:
        name = SHAPE_ENUM.get(int(num(raw)), "Sphere")
    return {
        "type": name,
        "radius": num(get(module, "m_Radius", "radius", default=0.1)),
        "angle": num(get(module, "m_Angle", "angle", default=0)),
        "scale": get(module, "m_Scale", "scale", default=None),
        "box": get(module, "m_Box", "box", default=None),
        "surface": False,
    }


# ----------------------------- 对象定位 -----------------------------

def build_object_index(env):
    idx = {}
    for obj in env.objects:
        try:
            idx[obj.path_id] = obj
        except Exception:
            pass
    return idx


def pptr_path_id(p):
    if isinstance(p, dict):
        return p.get("m_PathID") or p.get("pathID")
    return None


def transform_of_go(go_tree, index):
    comps = get(go_tree, "m_Component", "components", default=[]) or []
    for c in comps:
        ptr = get(c, "component", "second", default=c)
        pid = pptr_path_id(ptr)
        if not pid or pid not in index:
            continue
        node = index[pid]
        try:
            tree = node.read_typetree()
        except Exception:
            continue
        if "m_LocalPosition" in tree or "m_LocalRotation" in tree:
            pos = get(tree, "m_LocalPosition", default={"x": 0, "y": 0, "z": 0})
            rot = get(tree, "m_LocalRotation", default={"x": 0, "y": 0, "z": 0, "w": 1})
            scl = get(tree, "m_LocalScale", default={"x": 1, "y": 1, "z": 1})
            return {
                "position": [num(get(pos, "x")), num(get(pos, "y")), num(get(pos, "z"))],
                "rotation": quat_to_euler_deg([get(rot, "x"), get(rot, "y"), get(rot, "z"), get(rot, "w")]),
                "scale": [num(get(scl, "x", default=1), 1), num(get(scl, "y", default=1), 1), num(get(scl, "z", default=1), 1)],
            }
    return None


# ----------------------------- 资源路径（unitypackage 内的 Assets/... 路径） -----------------------------

def collect_paths(src):
    """从 .unitypackage 的 pathname 文件里收集 资源文件名 → Assets 目录，用于按目录分组、命名。"""
    if not src.lower().endswith(".unitypackage"):
        return {}
    mapping = {}
    try:
        with tarfile.open(src, "r:gz") as tar:
            n = 0
            for m in tar:
                n += 1
                if n % 5000 == 0:
                    log(f"  扫描包内路径 {n} 项…")
                if not m.isfile() or not m.name.endswith("/pathname"):
                    continue
                try:
                    fh = tar.extractfile(m)
                    raw = fh.read(4096) if fh else b""
                    rel = raw.decode("utf-8", "ignore").strip()
                except Exception:
                    continue
                if not rel:
                    continue
                rel = rel.replace("\\", "/")
                folder = "/".join(rel.split("/")[:-1])
                base = rel.split("/")[-1]
                base = re.sub(r"\.(prefab|mat|asset|png|tga|psd|jpg|jpeg)$", "", base, flags=re.I)
                mapping.setdefault(base.lower(), folder)
        log(f"  包内路径 {len(mapping)} 条")
    except Exception as e:
        log(f"  ⚠ 读取包内路径失败：{e}")
    return mapping


def folder_for(name, paths):
    return paths.get((name or "").lower(), "")


# ----------------------------- 各类资产 -----------------------------

def export_textures(env, out_dir, dump, used_pids, max_size=512):
    tex_dir = os.path.join(out_dir, "textures")
    os.makedirs(tex_dir, exist_ok=True)
    used_slugs = {}
    by_pid = {}
    total = len(used_pids)
    done = 0
    for obj in env.objects:
        if obj.type.name != "Texture2D":
            continue
        if used_pids and obj.path_id not in used_pids:
            continue
        done += 1
        if done % 100 == 0:
            log(f"  贴图 {done}/{total}…")
        try:
            data = obj.read()
            name = getattr(data, "m_Name", None) or getattr(data, "name", "texture")
            img = data.image
            base = slugify(name)
            if base in used_slugs and used_slugs[base] != obj.path_id:
                base = f"{base}_{obj.path_id % 9973}"
            used_slugs[base] = obj.path_id
            if max_size and max(img.width, img.height) > max_size:
                ratio = max_size / float(max(img.width, img.height))
                size = (max(1, int(img.width * ratio)), max(1, int(img.height * ratio)))
                resample = getattr(Image, "LANCZOS", 1)
                img = img.resize(size, resample)
            file_name = base + ".png"
            img.save(os.path.join(tex_dir, file_name), optimize=True)
            by_pid[obj.path_id] = file_name
            dump["textures"].append(
                {
                    "name": name,
                    "file": "textures/" + file_name,
                    "width": getattr(img, "width", 0),
                    "height": getattr(img, "height", 0),
                }
            )
        except Exception as e:
            dump["warnings"].append(f"贴图导出失败 {getattr(obj, 'path_id', '?')}: {e}")
    return by_pid


def export_meshes(env, out_dir, dump, used_pids):
    mesh_dir = os.path.join(out_dir, "meshes")
    os.makedirs(mesh_dir, exist_ok=True)
    used = {}
    for obj in env.objects:
        if obj.type.name != "Mesh":
            continue
        if used_pids and obj.path_id not in used_pids:
            continue
        try:
            data = obj.read()
            name = getattr(data, "m_Name", None) or "mesh"
            base = slugify(name)
            if base in used and used[base] != obj.path_id:
                base = f"{base}_{obj.path_id % 9973}"
            used[base] = obj.path_id
            payload = data.export()
            if isinstance(payload, str):
                text = payload
            elif isinstance(payload, bytes):
                text = payload.decode("utf-8", "ignore")
            else:
                text = "\n".join(payload.get("obj", []))
            file_name = base + ".obj"
            with open(os.path.join(mesh_dir, file_name), "w", encoding="utf-8") as f:
                f.write(text)
            dump["meshes"].append({"name": name, "file": "meshes/" + file_name})
        except Exception as e:
            dump["warnings"].append(f"网格导出失败 {getattr(obj, 'path_id', '?')}: {e}")


def root_of_go(go_tree, index):
    """沿 Transform 的 m_Father 上溯，返回最顶层 GameObject 名字（= 特效 prefab 名）"""
    try:
        tr_pid = None
        for c in get(go_tree, "m_Component", "components", default=[]) or []:
            ptr = get(c, "component", "second", default=c)
            pid = pptr_path_id(ptr)
            if pid and pid in index:
                tree = index[pid].read_typetree()
                if "m_Father" in tree or "m_Children" in tree:
                    tr_pid = pid
                    break
        top = None
        depth = 0
        while tr_pid and tr_pid in index and depth < 32:
            tree = index[tr_pid].read_typetree()
            go_pid = pptr_path_id(get(tree, "m_GameObject", default={}))
            if go_pid and go_pid in index:
                try:
                    top = get(index[go_pid].read_typetree(), "m_Name", default=top)
                except Exception:
                    pass
            father = get(tree, "m_Father", default=None)
            tr_pid = pptr_path_id(father)
            depth += 1
        return top or ""
    except Exception:
        return ""


def snapshot_particles(env, index, dump, mats, paths, used):
    # 先把 ParticleSystemRenderer 按 GameObject 归堆，后面按 m_GameObject 匹配
    renderers = {}
    for obj in env.objects:
        if obj.type.name != "ParticleSystemRenderer":
            continue
        try:
            tree = obj.read_typetree()
            go = get(tree, "m_GameObject", default={})
            pid = pptr_path_id(go)
            if pid:
                renderers[pid] = tree
        except Exception as e:
            dump["warnings"].append(f"ParticleSystemRenderer 读取失败: {e}")

    ps_by_path = {}
    for obj in env.objects:
        if obj.type.name != "ParticleSystem":
            continue
        try:
            tree = obj.read_typetree()
            entry = normalize_particles(tree, obj, index, renderers, mats, paths, used)
            ps_by_path[obj.path_id] = entry
            dump["particles"].append(entry)
        except Exception as e:
            dump["warnings"].append(f"ParticleSystem 读取失败 {getattr(obj, 'path_id', '?')}: {e}")

    # 第二遍：子发射的 PPtr → 目标系统名字
    for obj in env.objects:
        if obj.type.name != "ParticleSystem":
            continue
        try:
            tree = obj.read_typetree()
            entry = ps_by_path.get(obj.path_id)
            if not entry:
                continue
            subs = get(get(tree, "SubEmittersModule", default={}), "m_SubEmitters", "subEmitters", default=[]) or []
            for s in subs:
                pptr = get(s, "emitter", "m_Emitter", "second", default=None)
                pid = pptr_path_id(pptr)
                target = ps_by_path.get(pid)
                if target:
                    entry["subEmitters"].append(
                        {
                            "target": target["name"],
                            "trigger": "ground" if int(num(get(s, "emitterType", default=0))) == 2 else "death",
                            "count": int(num(get(s, "count", default=5), 5)),
                            "inherit": num(get(s, "inheritance", default=0.3), 0.3),
                            "spread": 45,
                        }
                    )
        except Exception:
            pass


def normalize_particles(tree, obj, index, renderers, mats, paths, used):
    name = "粒子系统"
    go_tree = {}
    try:
        go_read = get(tree, "m_GameObject", default={})
        pid = pptr_path_id(go_read)
        if pid and pid in index:
            go_tree = index[pid].read_typetree()
            name = get(go_tree, "m_Name", default=name)
    except Exception:
        pass

    length = max(0.1, num(get(tree, "m_LengthInSec", "lengthInSec", default=2.0), 2.0))
    initial = get(tree, "InitialModule", "initialModule", default={}) or {}
    emission = get(tree, "EmissionModule", "emissionModule", default={}) or {}
    shape = get(tree, "ShapeModule", "shapeModule", default={}) or {}
    size_lt = get(tree, "SizeOverLifetimeModule", "sizeOverLifetimeModule", default={}) or {}
    vel_lt = get(tree, "VelocityOverLifetimeModule", "velocityOverLifetimeModule", default={}) or {}
    noise_m = get(tree, "NoiseModule", "noiseModule", default={}) or {}
    rot_lt = get(tree, "RotationOverLifetimeModule", "rotationOverLifetimeModule", default={}) or {}
    color_lt = get(tree, "ColorOverLifetimeModule", "colorOverLifetimeModule", default={}) or {}
    sheet = get(tree, "TextureSheetAnimationModule", "textureSheetAnimationModule", default={}) or {}
    collision = get(tree, "CollisionModule", "collisionModule", default={}) or {}

    entry = {
        "name": name,
        "gameObject": name,
        "lengthInSec": length,
        "looping": bool(num(get(tree, "m_Looping", "looping", default=1), 1)),
        "maxParticles": int(num(get(initial, "maxNumParticles", "m_MaxNumParticles", default=1000), 1000)),
        "duration": num(get(tree, "m_Duration", "duration", default=0)),
        "emission": {
            "rate": minmax_range(get(emission, "m_RateOverTime", "rateOverTime", default=0), length)[1]
            if enabled(emission)
            else 0,
            "bursts": [],
        },
        "shape": shape_of(shape),
        "lifetime": minmax_range(get(initial, "startLifetime", "m_StartLifetime", default=1), length),
        "speed": minmax_range(get(initial, "startSpeed", "m_StartSpeed", default=1), length),
        "size": minmax_range(get(initial, "startSize", "m_StartSize", default=0.3), length),
        "gravityModifier": num(get(initial, "gravityModifier", "m_GravityModifier", default=0)),
        "damping": 0.2,
        "sizeOverLifetime": curve_points(get(size_lt, "size", "m_Size", default=None), length)
        if enabled(size_lt)
        else None,
        "colorOverLifetime": gradient_stops(get(color_lt, "gradient", "m_Gradient", default=color_lt))
        if enabled(color_lt)
        else gradient_stops(initial.get("startColor")),
        "rotation": None,
        "startRotation": minmax_range(get(initial, "startRotation", "m_StartRotation", default=0), length),
        "velocity": None,
        "noise": None,
        "textureSheet": None,
        "collision": None,
        "renderMode": "Billboard",
        "meshName": "",
        "texture": "",
        "material": {"shaderName": "", "keywords": []},
        "subEmitters": [],
        "position": [0, 0, 0],
        "rotationEuler": [0, 0, 0],
        "scale": [1, 1, 1],
        "folder": "",
        "root": "",
        "warnings": [],
    }

    # 曲线模块
    if enabled(rot_lt):
        rng = minmax_range(get(rot_lt, "angularVelocity", "m_AngularVelocity", default=0), length)
        entry["rotation"] = {"speed": rng}

    if enabled(vel_lt):
        entry["velocity"] = {
            "space": "world" if int(num(get(vel_lt, "space", "m_Space", default=1), 1)) else "local",
            "x": curve_points(get(vel_lt, "x", "m_X", default=None), length),
            "y": curve_points(get(vel_lt, "y", "m_Y", default=None), length),
            "z": curve_points(get(vel_lt, "z", "m_Z", default=None), length),
            "orbital": get(vel_lt, "orbitalZ", default=None),
            "radial": get(vel_lt, "radial", default=None),
        }

    if enabled(noise_m):
        entry["noise"] = {
            "strength": num(get(noise_m, "strength", "m_Strength", default=0)),
            "frequency": num(get(noise_m, "frequency", "m_Frequency", default=1)),
            "scroll": num(get(noise_m, "scrollSpeed", "m_ScrollSpeed", default=0)),
            "damping": num(get(noise_m, "damping", "m_Damping", default=0)),
            "octaves": int(num(get(noise_m, "octaveCount", "m_OctaveCount", default=3), 3)),
        }

    if enabled(sheet):
        entry["textureSheet"] = {
            "cols": int(num(get(sheet, "numTilesX", "m_NumTilesX", default=1), 1)),
            "rows": int(num(get(sheet, "numTilesY", "m_NumTilesY", default=1), 1)),
            "fps": num(get(sheet, "fps", "m_Fps", default=20), 20),
            "cycleCount": int(num(get(sheet, "cycleCount", "m_CycleCount", default=1), 1)),
        }

    if enabled(collision):
        entry["collision"] = {
            "enabled": True,
            "floor": 0.0,
            "bounce": num(get(collision, "m_Bounce", "bounce", default=0.3), 0.3),
            "friction": num(get(collision, "m_Friction", "friction", default=0.7), 0.7),
            "kill": bool(int(num(get(collision, "m_LifetimeLoss", default=0))) > 0 or num(get(collision, "m_Dampen", default=0)) > 0.95),
        }

    # 爆发
    bursts = get(emission, "m_Bursts", "bursts", default=[]) or []
    for b in bursts:
        entry["emission"]["bursts"].append(
            {
                "time": num(get(b, "time", "m_Time", default=0)),
                "count": int(num(get(b, "count", "m_Count", default=10), 10)),
                "cycles": int(num(get(b, "cycleCount", "m_CycleCount", default=1), 1)),
            }
        )

    # 渲染器：模式 / 网格 / 材质
    go_pid = pptr_path_id(get(tree, "m_GameObject", default={}))
    r = renderers.get(go_pid)
    if r:
        mode = int(num(get(r, "m_RenderMode", "renderMode", default=0)))
        entry["renderMode"] = {0: "Billboard", 1: "Stretch", 2: "Mesh", 3: "Trail"}.get(mode, "Billboard")
        mesh = get(r, "m_Mesh", "mesh", default=None)
        mpid = pptr_path_id(mesh)
        if mpid and mpid in index:
            used["mesh"].add(mpid)
            try:
                entry["meshName"] = get(index[mpid].read_typetree(), "m_Name", default="")
            except Exception:
                pass
        mat = get(r, "m_Materials", "materials", default=None)
        if isinstance(mat, list) and mat:
            mid = pptr_path_id(mat[0])
            if mid in mats:
                entry["material"] = mats[mid]
                if mats[mid].get("texture"):
                    entry["texture"] = mats[mid]["texture"]
                if mats[mid].get("texturePid"):
                    used["tex"].add(mats[mid]["texturePid"])
        if bool(num(get(r, "m_AlignToDirection", default=0))) or bool(num(get(r, "alignToDirection", default=0))):
            entry["renderAlign"] = 1
        entry["lengthScale"] = num(get(r, "m_LengthScale", "lengthScale", default=0))
        tr = transform_of_go(go_tree, index) if go_tree else None
        if tr:
            entry["position"] = tr["position"]
            entry["rotationEuler"] = tr["rotation"]
            entry["scale"] = tr["scale"]

    # 特效归属：最顶层 GameObject 名（prefab 名）
    root = root_of_go(go_tree, index) if go_tree else ""
    entry["root"] = root or name
    entry["folder"] = folder_for(entry["root"], paths)

    return entry


# ----------------------------- 主流程 -----------------------------

def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith("--") else os.path.join(os.path.dirname(os.path.abspath(src)), "unity-dump")
    max_tex = 512
    for a in sys.argv[2:]:
        if a.startswith("--max-tex="):
            max_tex = int(a.split("=", 1)[1])
    os.makedirs(out_dir, exist_ok=True)

    dump = {
        "generator": "fastvfx-unity-dump",
        "version": 1,
        "source": os.path.basename(src),
        "name": os.path.splitext(os.path.basename(src))[0],
        "textures": [],
        "meshes": [],
        "particles": [],
        "animations": [],
        "warnings": [],
    }

    log("① 扫描包内资源路径…")
    paths = collect_paths(src)

    log("② 加载 Unity 包（大包需要几分钟）…")
    env = UnityPy.load(src)
    index = build_object_index(env)
    log(f"  对象 {len(index)} 个")

    log("③ 索引材质与贴图引用…")
    mats = {}
    tex_name_cache = {}
    for obj in env.objects:
        if obj.type.name != "Material":
            continue
        try:
            tree = obj.read_typetree()
            info = {
                "shaderName": get(get(tree, "m_Shader", default={}), "m_Name", default=""),
                "keywords": get(tree, "m_ShaderKeywords", "m_ValidKeywords", default=[]),
                "texture": "",
                "texturePid": 0,
            }
            texenvs = get(get(tree, "m_SavedProperties", default={}), "m_TexEnvs", default=[]) or []
            for env_entry in texenvs:
                pptr = get(get(env_entry, "second", default={}), "m_Texture", default=None)
                tpid = pptr_path_id(pptr)
                if not tpid:
                    continue
                if tpid not in tex_name_cache:
                    try:
                        tex_name_cache[tpid] = get(index[tpid].read_typetree(), "m_Name", default="")
                    except Exception:
                        tex_name_cache[tpid] = ""
                if tex_name_cache[tpid]:
                    info["texture"] = tex_name_cache[tpid]
                    info["texturePid"] = tpid
                    break
            mats[obj.path_id] = info
        except Exception:
            pass
    log(f"  材质 {len(mats)} 个，其中带贴图 {sum(1 for m in mats.values() if m['texture'])} 个")

    log("④ 解析粒子系统…")
    used = {"tex": set(), "mesh": set()}
    snapshot_particles(env, index, dump, mats, paths, used)
    log(f"  粒子系统 {len(dump['particles'])} 个 / 引用贴图 {len(used['tex'])} 张 / 网格 {len(used['mesh'])} 个")

    log("⑤ 导出贴图…")
    export_textures(env, out_dir, dump, used["tex"], max_tex)
    log("⑥ 导出网格…")
    export_meshes(env, out_dir, dump, used["mesh"])

    # 动画片段只记名字，还原靠关键帧手工/后续批次
    for obj in env.objects:
        if obj.type.name != "AnimationClip":
            continue
        try:
            tree = obj.read_typetree()
            dump["animations"].append({"name": get(tree, "m_Name", default="clip")})
        except Exception:
            pass

    path = os.path.join(out_dir, "unity-dump.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(dump, f, ensure_ascii=False, indent=2)

    log(f"✓ {path}")
    log(f"  贴图 {len(dump['textures'])} / 网格 {len(dump['meshes'])} / 粒子系统 {len(dump['particles'])}")
    if dump["warnings"]:
        log(f"  ⚠ {len(dump['warnings'])} 条警告（见 dump.warnings）")


if __name__ == "__main__":
    main()
