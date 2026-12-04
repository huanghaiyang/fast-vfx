import JSZip from 'jszip'
import type { EffectDoc, ParticleDoc } from './types'
import { getCanvas } from './textures'

/** 导出时用的 ASCII slug（Unity / UE 资源名都要求 ASCII） */
function slugify(s: string): string {
  const a = s
    .normalize('NFKD')
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
  if (a) return a.slice(0, 32)
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003
  return `fx_${h.toString(36)}`
}

async function textureBlob(doc: EffectDoc, id: string): Promise<{ name: string; blob: Blob } | null> {
  const asset = doc.textures.find((t) => t.id === id)
  if (!asset) return null
  const base = slugify(asset.gen || asset.name || asset.id)
  if (asset.dataUrl) {
    const blob = await (await fetch(asset.dataUrl)).blob()
    return { name: `${base}.png`, blob }
  }
  if (!asset.gen) return null
  const canvas = getCanvas(
    asset.gen,
    {
      seed: asset.params?.seed ?? 1,
      contrast: asset.params?.contrast ?? 1,
      softness: asset.params?.softness ?? 0.5,
      variant: asset.params?.variant ?? 0
    },
    512
  )
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b || new Blob()), 'image/png'))
  return { name: `${base}.png`, blob }
}

/** 只带场景实际引用到的贴图 */
function usedTextureIds(doc: EffectDoc): string[] {
  const ids = new Set<string>()
  for (const o of doc.objects) {
    if (o.kind === 'particles') ids.add(o.render.textureId)
    else if (o.kind === 'model') ids.add(o.material.textureId)
  }
  return [...ids].filter(Boolean)
}

function fxObjects(doc: EffectDoc): ParticleDoc[] {
  return doc.objects.filter((o): o is ParticleDoc => o.kind === 'particles')
}

/* ------------------------------ Unity ------------------------------ */

const UNITY_IMPORTER_CS = `// FastVFX → Unity 粒子重建（编辑器脚本）
// 放好后菜单 FastVFX → Rebuild Particles，读取同目录 vfx.json 生成 Shuriken 粒子系统。
// 说明：只重建主模块/发射/生命周期/初速/尺寸/颜色/贴图与渲染模式，
// Velocity over Lifetime、Noise、碰撞、子发射需要手工在 Inspector 里补。
#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEngine;

public class FastVFXImporter : EditorWindow
{
    [MenuItem("FastVFX/Rebuild Particles")]
    static void Rebuild()
    {
        string jsonPath = EditorUtility.OpenFilePanel("选择 FastVFX vfx.json", Application.dataPath, "json");
        if (string.IsNullOrEmpty(jsonPath)) return;
        string text = File.ReadAllText(jsonPath);
        FastVFXDoc doc = JsonUtility.FromJson<FastVFXDoc>(text);
        if (doc == null || doc.objects == null) { Debug.LogError("vfx.json 解析失败"); return; }

        string dir = Path.GetDirectoryName(jsonPath);
        GameObject root = new GameObject(doc.name ?? "FastVFX");
        Undo.RegisterCreatedObjectUndo(root, "FastVFX Rebuild");

        foreach (FastVFXObject o in doc.objects)
        {
            if (o.render == null) continue;
            GameObject go = new GameObject(o.name ?? "Particle");
            go.transform.SetParent(root.transform, false);
            if (o.transform != null)
            {
                go.transform.localPosition = ToVec(o.transform.position);
                go.transform.localEulerAngles = ToVec(o.transform.rotation);
                go.transform.localScale = ToVec(o.transform.scale);
            }

            ParticleSystem ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.duration = Mathf.Max(0.1f, o.emission != null ? o.emission.duration : 2f);
            main.loop = o.emission == null || o.emission.loop;
            main.startLifetime = Range(o.emission != null ? o.emission.lifetimeMin : 0.7f, o.emission != null ? o.emission.lifetimeMax : 1.3f);
            main.startSpeed = Range(o.motion != null ? o.motion.speedMin : 1f, o.motion != null ? o.motion.speedMax : 2f);
            main.startSize = Range(0.1f, Mathf.Max(0.1f, o.sizeBase));
            main.maxParticles = o.render.maxCount > 0 ? o.render.maxCount : 1000;
            main.startColor = GradientOf(o.gradient);

            var em = ps.emission;
            em.enabled = true;
            if (o.emission != null && o.emission.burst)
            {
                em.rateOverTime = 0f;
                em.SetBursts(new[] { new ParticleSystem.Burst(0f, (short)Mathf.Max(1, o.emission.burstCount)) });
            }
            else if (o.emission != null)
            {
                em.rateOverTime = o.emission.rate;
            }

            var shape = ps.shape;
            shape.enabled = true;
            shape.shapeType = o.emission != null && o.emission.shape == "box"
                ? ParticleSystemShapeType.Box
                : o.emission != null && o.emission.shape == "cone"
                    ? ParticleSystemShapeType.Cone
                    : ParticleSystemShapeType.Sphere;
            shape.radius = o.emission != null ? o.emission.radius : 0.2f;
            shape.angle = o.emission != null ? o.emission.coneAngle : 15f;

            var col = ps.colorOverLifetime;
            col.enabled = true;
            col.color = GradientOf(o.gradient);

            var size = ps.sizeOverLifetime;
            size.enabled = true;
            size.size = new ParticleSystem.MinMaxCurve(1f, CurveOf(o.sizeCurve));

            var r = go.GetComponent<ParticleSystemRenderer>();
            r.renderMode = o.render != null && o.render.mode == "mesh"
                ? ParticleSystemRenderMode.Mesh
                : ParticleSystemRenderMode.Billboard;
            if (o.render != null && o.render.textureId != null)
            {
                string texName = o.render.textureId.Replace("tex_", "").Replace("tex_u_", "");
                string texPath = Path.Combine(dir, "textures", texName + ".png");
                Texture2D tex = AssetDatabase.LoadAssetAtPath<Texture2D>(texPath.Replace(Application.dataPath, "Assets"));
                if (tex != null)
                {
                    Material mat = new Material(Shader.Find("Particles/Standard Unlit"));
                    mat.mainTexture = tex;
                    AssetDatabase.CreateAsset(mat, Path.Combine(Path.GetDirectoryName(jsonPath), texName + ".mat").Replace(Application.dataPath, "Assets"));
                    r.material = mat;
                }
            }
        }
        Selection.activeGameObject = root;
        Debug.Log("FastVFX 重建完成：" + doc.objects.Length + " 个发射器");
    }

    static Vector3 ToVec(float[] v)
    {
        if (v == null || v.Length < 3) return Vector3.one;
        return new Vector3(v[0], v[1], v[2]);
    }

    static ParticleSystem.MinMaxCurve Range(float a, float b)
    {
        return new ParticleSystem.MinMaxCurve(Mathf.Min(a, b), Mathf.Max(a, b) - Mathf.Min(a, b));
    }

    static Gradient GradientOf(FastVFXGradient g)
    {
        Gradient grad = new Gradient();
        if (g == null || g.stops == null || g.stops.Length == 0) return grad;
        GradientColorKey[] cols = new GradientColorKey[g.stops.Length];
        GradientAlphaKey[] alphas = new GradientAlphaKey[g.stops.Length];
        for (int i = 0; i < g.stops.Length; i++)
        {
            Color c;
            ColorUtility.TryParseHtmlString(g.stops[i].color, out c);
            float a = g.stops[i].a > 0 ? g.stops[i].a : 1f;
            cols[i] = new GradientColorKey(c, g.stops[i].t);
            alphas[i] = new GradientAlphaKey(a, g.stops[i].t);
        }
        grad.SetKeys(cols, alphas);
        return grad;
    }

    static AnimationCurve CurveOf(FastVFXCurve c)
    {
        AnimationCurve curve = new AnimationCurve();
        if (c == null || c.points == null) { curve.AddKey(0f, 1f); curve.AddKey(1f, 1f); return curve; }
        foreach (FastVFXCurvePoint p in c.points) curve.AddKey(p.t, p.v);
        return curve;
    }
}

[System.Serializable] public class FastVFXDoc { public string name; public float duration; public FastVFXObject[] objects; }
[System.Serializable] public class FastVFXObject
{
    public string name;
    public FastVFXTransform transform;
    public FastVFXEmission emission;
    public FastVFXMotion motion;
    public float sizeBase;
    public FastVFXCurve sizeCurve;
    public FastVFXGradient gradient;
    public FastVFXRender render;
}
[System.Serializable] public class FastVFXTransform { public float[] position; public float[] rotation; public float[] scale; }
[System.Serializable] public class FastVFXEmission
{
    public float rate; public float duration; public bool loop; public bool burst; public int burstCount;
    public float lifetimeMin; public float lifetimeMax; public string shape; public float radius; public float coneAngle;
}
[System.Serializable] public class FastVFXMotion { public float speedMin; public float speedMax; }
[System.Serializable] public class FastVFXCurvePoint { public float t; public float v; }
[System.Serializable] public class FastVFXCurve { public FastVFXCurvePoint[] points; }
[System.Serializable] public class FastVFXColorStop { public float t; public string color; public float a; }
[System.Serializable] public class FastVFXGradient { public FastVFXColorStop[] stops; }
[System.Serializable] public class FastVFXRender { public string textureId; public string mode; public int maxCount; }
#endif
`

const UNITY_README = (doc: EffectDoc) => `# FastVFX → Unity

1. 把整个 \`Assets/FastVFX\` 目录复制进你的 Unity 工程（Unity 会自动生成 meta）。
2. 打开 Unity，菜单 **FastVFX → Rebuild Particles**，选择本目录下的 \`vfx.json\`。
3. 会在场景里生成一个根对象，每个粒子对象一个 ParticleSystem，贴图与颜色渐变自动接上。

已重建：发射率 / 一次爆发 / 形状（球、锥、盒）/ 寿命 / 初速 / 尺寸曲线 / 颜色渐变 / 渲染模式 / 贴图。
未重建（需要手工在 Inspector 补）：Velocity over Lifetime、Noise、地面碰撞、子发射、序列帧图集。

- 场景：${doc.name}，${doc.objects.length} 个对象，时长 ${doc.duration}s
- 贴图：\`Assets/FastVFX/${slugify(doc.name)}/textures/\`
`

export async function buildUnityPackage(doc: EffectDoc) {
  const zip = new JSZip()
  const slug = slugify(doc.name)
  const base = `Assets/FastVFX/${slug}`
  zip.file(`${base}/vfx.json`, JSON.stringify(doc, null, 2))
  zip.file(`Assets/FastVFX/Editor/FastVFXImporter.cs`, UNITY_IMPORTER_CS)
  zip.file(`Assets/FastVFX/${slug}/README.md`, UNITY_README(doc))
  for (const id of usedTextureIds(doc)) {
    const tex = await textureBlob(doc, id)
    if (tex) zip.file(`${base}/textures/${tex.name}`, tex.blob)
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  return { blob, filename: `${slug}-unity.zip`, warnings: [] as string[] }
}

/* ------------------------------ Unreal ------------------------------ */

const UE_SCRIPT = `# FastVFX → Unreal 导入脚本（UE5 Editor Python）
# 用法：Edit → Project Settings → Plugins → Python，勾选 Python Editor Script Plugin；
#       在 Output Log 切到 Python，执行：
#       exec(open(r"<项目>/fastvfx_ue_import.py").read())
# 只导入贴图并生成参数清单；Niagara 系统需要在编辑器里按 CSV 手工搭（Niagara 图 API 不开放给脚本）。
import json
import os
import unreal

BASE = os.path.dirname(os.path.abspath(__file__))
JSON_PATH = os.path.join(BASE, "vfx.json")
TEX_DIR = os.path.join(BASE, "textures")
DEST = "/Game/FastVFX"


def import_textures():
    tasks = []
    for name in os.listdir(TEX_DIR):
        if not name.lower().endswith(".png"):
            continue
        task = unreal.AssetImportTask()
        task.filename = os.path.join(TEX_DIR, name)
        task.destination_path = DEST + "/Textures"
        task.automated = True
        task.replace_existing = True
        task.save = True
        tasks.append(task)
    if tasks:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)
        unreal.log("导入贴图 %d 张" % len(tasks))


def dump_params():
    with open(JSON_PATH, "r", encoding="utf-8") as f:
        doc = json.load(f)
    lines = ["emitter,rate,burst,count,lifetime,size,speed,texture,blend"]
    for o in doc.get("objects", []):
        if o.get("kind") != "particles":
            continue
        e = o.get("emission", {})
        m = o.get("motion", {})
        r = o.get("render", {})
        lines.append(",".join([
            str(o.get("name", "")), str(e.get("rate", 0)),
            "1" if e.get("burst") else "0", str(e.get("burstCount", 0)),
            "%.2f" % ((e.get("lifetimeMin", 0) + e.get("lifetimeMax", 0)) / 2),
            "%.3f" % o.get("sizeBase", 0),
            "%.2f" % ((m.get("speedMin", 0) + m.get("speedMax", 0)) / 2),
            str(r.get("texture", "")), str(r.get("blend", "")),
        ]))
    out = os.path.join(BASE, "niagara-params.csv")
    with open(out, "w", encoding="utf-8") as f:
        f.write("\\n".join(lines))
    unreal.log("参数清单已写出：%s" % out)


if __name__ == "__main__":
    import_textures()
    dump_params()
    unreal.log("FastVFX：贴图已进 Content/FastVFX/Textures，%d 个发射器参数见 niagara-params.csv" % len(
        [o for o in json.load(open(JSON_PATH, encoding="utf-8")).get("objects", []) if o.get("kind") == "particles"]))
`

const UE_README = (doc: EffectDoc) => `# FastVFX → Unreal Engine 5

本包不含二进制资产，只含「贴图 + 参数 + 导入脚本」，因为 Niagara 的图结构无法从参数无损重建。

1. 把 \`fastvfx_ue_import.py\`、\`vfx.json\`、\`textures/\` 一起放到同一个目录（不要拆开）。
2. UE 编辑器开启 **Python Editor Script Plugin**，Output Log 切到 Python，执行：
   \`exec(open(r"<该目录>/fastvfx_ue_import.py").read())\`
3. 贴图会导入到 \`/Game/FastVFX/Textures\`，同时生成 \`niagara-params.csv\`。
4. 新建 Niagara System（Empty → 加一个 Sprite 渲染器发射器），按 CSV 每行填：
   发射率 / 是否爆发 / 数量 / 寿命 / 尺寸 / 初速 / 贴图 / 混合模式。

场景：${doc.name} · ${doc.objects.length} 个对象 · ${doc.duration}s
`

export async function buildUePackage(doc: EffectDoc) {
  const zip = new JSZip()
  const slug = slugify(doc.name)
  zip.file(`vfx.json`, JSON.stringify(doc, null, 2))
  zip.file(`fastvfx_ue_import.py`, UE_SCRIPT)
  zip.file(`README.md`, UE_README(doc))
  for (const id of usedTextureIds(doc)) {
    const tex = await textureBlob(doc, id)
    if (tex) zip.file(`textures/${tex.name}`, tex.blob)
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  return { blob, filename: `${slug}-ue.zip`, warnings: [] as string[] }
}
