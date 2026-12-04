// FastVFX 复刻对照：用 Unity 自己把包里每个特效渲染成参考图（关键帧序列）
//
// 用法：
//   & "D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe" -batchmode -projectPath D:\unity-editor\projects\VFXRef `
//       -executeMethod VFXBatchRenderer.RenderAll `
//       -vfxOut D:\sgames\fast-vfx\docs\unity-ref `
//       -vfxOnly "ARPG_Arcane__Explotion_Cone" -vfxFrames 10 `
//       -logFile D:\unity-editor\render.log
//
// 关键帧：每个 prefab 按自身 duration 均匀采样 N 帧（不是按 duration+lifetime，那会让后几帧全黑）。
// 取景：读 Simulate 之后的真实粒子位置/尺寸算包围盒，不再按 startSpeed 估算。

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

public static class VFXBatchRenderer
{
    const int W = 1024;
    const int H = 1024;

    static int Frames = 10;
    static int Res = 1024;

    // 固定机位（与 FastVFX 的 doc.camera 对齐时使用，不走自动取景）
    static bool HasFixed = false;
    static Vector3 FixedCam = Vector3.zero;
    static Vector3 FixedTarget = Vector3.zero;
    static float FixedFov = 40f;

    [MenuItem("FastVFX/Render All VFX")]
    static void RenderAllMenu() => RenderAll();

    public static void RenderAll()
    {
        EnsureURP();
        var outDir = Arg("-vfxOut") ?? Path.Combine(Directory.GetCurrentDirectory(), "VFXRef");
        Directory.CreateDirectory(outDir);

        var only = Arg("-vfxOnly");
        var filter = only != null ? new HashSet<string>(only.Split(',')) : null;

        Frames = int.TryParse(Arg("-vfxFrames"), out var f) ? Mathf.Clamp(f, 2, 30) : 10;
        Res = int.TryParse(Arg("-vfxRes"), out var r) ? Mathf.Clamp(r, 256, 2048) : 1024;

        // 固定机位（和 FastVFX 预设里的 doc.camera 完全一致，才能逐像素比体积/亮度）
        var camArg = Arg("-vfxCam");
        if (!string.IsNullOrEmpty(camArg))
        {
            var p = camArg.Split(',');
            if (p.Length >= 3)
            {
                FixedCam = new Vector3(float.Parse(p[0]), float.Parse(p[1]), float.Parse(p[2]));
                var tArg = Arg("-vfxTarget");
                FixedTarget = Vector3.zero;
                if (!string.IsNullOrEmpty(tArg))
                {
                    var q = tArg.Split(',');
                    if (q.Length >= 3) FixedTarget = new Vector3(float.Parse(q[0]), float.Parse(q[1]), float.Parse(q[2]));
                }
                FixedFov = float.Parse(Arg("-vfxFov") ?? "40");
                HasFixed = true;
                Debug.Log($"[VFXRef] 固定机位 {FixedCam} → {FixedTarget} fov {FixedFov}");
            }
        }

        var list = new List<string>();
        foreach (var g in AssetDatabase.FindAssets("t:Prefab"))
        {
            var path = AssetDatabase.GUIDToAssetPath(g);
            if (!path.StartsWith("Assets")) continue;
            var name = Path.GetFileNameWithoutExtension(path);
            if (filter != null && !filter.Contains(name)) continue;
            list.Add(path);
        }
        Debug.Log($"[VFXRef] prefab 候选 {list.Count}，每张 {Frames} 帧 @ {Res}px");

        var items = new List<string>();
        var done = 0;
        foreach (var path in list)
        {
            var go = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (go == null) continue;
            var systems = go.GetComponentsInChildren<ParticleSystem>(true);
            if (systems.Length == 0) continue;

            var slug = Slug(Path.GetFileNameWithoutExtension(path));
            try
            {
                var dur = RenderOne(go, slug, outDir);
                var shots = string.Join(",", Enumerable.Range(0, Frames)
                    .Select(i => Q($"{slug}_{i:00}.png")));
                items.Add(
                    $"{{\"prefab\":{Q(path)},\"id\":{Q(slug)},\"systems\":{systems.Length}," +
                    $"\"duration\":{dur.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture)}," +
                    $"\"shots\":[{shots}]}}"
                );
                done++;
                Debug.Log($"[VFXRef] {done}/{list.Count} {slug} ({systems.Length} systems, {dur:0.00}s)");
            }
            catch (Exception e)
            {
                Debug.LogError($"[VFXRef] 失败 {path}: {e.Message}\n{e.StackTrace}");
            }
        }

        File.WriteAllText(
            Path.Combine(outDir, "index.json"),
            "{\n\"count\":" + done + ",\n\"frames\":" + Frames + ",\n\"items\":[\n" + string.Join(",\n", items) + "\n]\n}"
        );
        Debug.Log($"[VFXRef] 完成 {done} 个特效 → {outDir}");
        if (Application.isBatchMode) EditorApplication.Exit(0);
    }

    static float RenderOne(GameObject prefab, string slug, string outDir)
    {
        UnityEditor.SceneManagement.EditorSceneManager.NewScene(
            UnityEditor.SceneManagement.NewSceneSetup.EmptyScene,
            UnityEditor.SceneManagement.NewSceneMode.Single
        );

        var root = (GameObject)UnityEngine.Object.Instantiate(prefab);
        root.transform.position = Vector3.zero;

        // 只诊断、不改资产：打印每个材质与其 shader，便于定位品红
        var bad = new List<string>();
        var all = new List<string>();
        int nullMat = 0;
        foreach (var r in root.GetComponentsInChildren<Renderer>(true))
        {
            var mats = r.sharedMaterials;
            for (int i = 0; i < mats.Length; i++)
            {
                if (mats[i] == null)
                {
                    // prefab 里 m_Materials 为空的渲染器：Built-in 下会用内置默认粒子材质（白色柔光），
                    // URP 下该内置材质不存在 → 渲染成整片品红。这里补一个等效替代材质。
                    mats[i] = DefaultParticleMat();
                    nullMat++;
                    continue;
                }
                var sn = mats[i].shader != null ? mats[i].shader.name : "<null>";
                all.Add($"{mats[i].name}|{sn}");
                if (!IsUsable(mats[i])) bad.Add($"{mats[i].name}|{sn}");
            }
            r.sharedMaterials = mats;
        }
        if (nullMat > 0) Debug.Log($"[VFXRef] {slug}: 空材质 {nullMat} 个 → 补默认粒子材质");
        Debug.Log($"[VFXRef] {slug}: 材质 {all.Count}，去重 {all.Distinct().Count()}：{string.Join("; ", all.Distinct())}");
        if (bad.Count > 0)
            Debug.Log($"[VFXRef] {slug}: 不可用 {bad.Count}：{string.Join("; ", bad.Distinct())}");

        var systems = root.GetComponentsInChildren<ParticleSystem>(true);

        // 只留一个粒子系统（其它 GameObject 直接停用）：逐系统比对用
        var solo = Arg("-vfxSolo");
        if (!string.IsNullOrEmpty(solo))
        {
            var kept = 0;
            foreach (var ps in systems)
            {
                var keep = ps.gameObject.name == solo;
                if (keep) kept++;
                else
                {
                    // 只关渲染器，不停 GameObject：否则祖先节点停用会让被选中的系统也不模拟
                    var r = ps.GetComponent<ParticleSystemRenderer>();
                    if (r != null) r.enabled = false;
                }
            }
            Debug.Log($"[VFXRef] solo={solo} 命中 {kept} 个（其余只关渲染器）");
        }

        // 关键帧时间基：用各系统 duration 的最大值（不是 duration + lifetime，那会把后面几帧推成空场景）
        var durMax = 0f;
        foreach (var ps in systems) durMax = Mathf.Max(durMax, ps.main.duration);
        // 不含 loop 的短爆发：把发出粒子的寿命也算进来，但只算 1/3，保证能看到扩散与消散
        var lifeMax = 0f;
        foreach (var ps in systems) lifeMax = Mathf.Max(lifeMax, ps.main.startLifetime.constantMax);
        var span = Mathf.Clamp(Mathf.Max(durMax, lifeMax * 0.5f), 0.3f, 6f);

        var camGo = new GameObject("RefCamera");
        var cam = camGo.AddComponent<Camera>();
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = new Color(0.02f, 0.02f, 0.03f, 1);
        cam.fieldOfView = HasFixed ? FixedFov : 40;
        cam.nearClipPlane = 0.05f;
        cam.farClipPlane = 400;
        camGo.tag = "MainCamera";

        var lightGo = new GameObject("RefLight");
        var light = lightGo.AddComponent<Light>();
        light.type = LightType.Directional;
        light.intensity = 1f;
        light.transform.rotation = Quaternion.Euler(38, -32, 0);

        var rt = new RenderTexture(Res, Res, 24, RenderTextureFormat.ARGB32);
        rt.antiAliasing = 4;
        cam.targetTexture = rt;
        var tex = new Texture2D(Res, Res, TextureFormat.RGBA32, false);
        var dir = new Vector3(0.42f, 0.26f, 1f).normalized;

        // 逐系统输出：每个粒子系统单独一帧，用来定位"到底哪个系统在视觉上起作用"
        if (!string.IsNullOrEmpty(Arg("-vfxEachSystem")))
        {
            var rs = new ParticleSystemRenderer[systems.Length];
            for (int k = 0; k < systems.Length; k++) rs[k] = systems[k].GetComponent<ParticleSystemRenderer>();
            for (int k = 0; k < systems.Length; k++)
            {
                if (rs[k] == null || !rs[k].enabled) continue;
                for (int j = 0; j < systems.Length; j++)
                    if (rs[j] != null) rs[j].enabled = (j == k);
                RenderFrames(slug + "__" + k + "_" + Sanitize(systems[k].gameObject.name), cam, rt, tex,
                    systems, span, outDir, dir, root);
            }
            for (int j = 0; j < systems.Length; j++)
                if (rs[j] != null) rs[j].enabled = true;
        }

        RenderFrames(slug, cam, rt, tex, systems, span, outDir, dir, root);

        cam.targetTexture = null;
        UnityEngine.Object.DestroyImmediate(rt);
        UnityEngine.Object.DestroyImmediate(tex);
        UnityEngine.Object.DestroyImmediate(root);
        UnityEngine.Object.DestroyImmediate(camGo);
        UnityEngine.Object.DestroyImmediate(lightGo);
        UnityEditor.SceneManagement.EditorSceneManager.NewScene(
            UnityEditor.SceneManagement.NewSceneSetup.EmptyScene,
            UnityEditor.SceneManagement.NewSceneMode.Single
        );
        return span;
    }

    [MenuItem("FastVFX/Dump Systems (Unity API)")]
    static void DumpSystemsMenu() => DumpSystems();

    static ParticleSystem.Particle[] PBuf = new ParticleSystem.Particle[16384];
    static readonly List<Vector4> PDist = new List<Vector4>(8192);   // xyz=pos, w=半径

    /// 用 Unity 自身的 API 导出每个 prefab 的粒子语义（比正则解析 YAML 可靠），
    /// 覆盖 startColor / 3D 尺寸 / scalingMode / 可见性 / 材质参数 / 层级变换。
    public static void DumpSystems()
    {
        var outDir = Arg("-vfxDump") ?? Path.Combine(Directory.GetCurrentDirectory(), "vfx-dump");
        Directory.CreateDirectory(outDir);
        var only = Arg("-vfxOnly");
        var filter = only != null ? new HashSet<string>(only.Split(',')) : null;

        var list = new List<string>();
        foreach (var g in AssetDatabase.FindAssets("t:Prefab"))
        {
            var path = AssetDatabase.GUIDToAssetPath(g);
            if (!path.StartsWith("Assets")) continue;
            var name = Path.GetFileNameWithoutExtension(path);
            if (filter != null && !filter.Contains(name)) continue;
            list.Add(path);
        }
        Debug.Log($"[VFXRef] dump 候选 {list.Count} 个 prefab");

        var ic = System.Globalization.CultureInfo.InvariantCulture;
        var done = 0;
        foreach (var path in list)
        {
            var go = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (go == null) continue;
            var systems = go.GetComponentsInChildren<ParticleSystem>(true);
            var sb = new System.Text.StringBuilder();
            sb.Append("{\"prefab\":").Append(J(path));
            sb.Append(",\"id\":").Append(J(Slug(Path.GetFileNameWithoutExtension(path))));
            sb.Append(",\"systems\":[");
            for (int i = 0; i < systems.Length; i++)
            {
                var ps = systems[i];
                var r = ps.GetComponent<ParticleSystemRenderer>();
                if (i > 0) sb.Append(',');
                var main = ps.main;
                var em = ps.emission;
                var sh = ps.shape;
                var t = ps.transform;

                sb.Append('{').Append("\"name\":").Append(J(ps.gameObject.name));
                sb.Append(",\"goPath\":").Append(J(PathOf(t, go.transform)));
                sb.Append(",\"active\":").Append(ps.gameObject.activeSelf ? "true" : "false");
                sb.Append(",\"activeInHierarchy\":").Append(ps.gameObject.activeInHierarchy ? "true" : "false");
                sb.Append(",\"rendererEnabled\":").Append(r != null && r.enabled ? "true" : "false");
                sb.Append(",\"localPos\":").Append(V(t.localPosition, ic));
                sb.Append(",\"localRot\":").Append(V(t.localEulerAngles, ic));
                sb.Append(",\"localScale\":").Append(V(t.localScale, ic));
                sb.Append(",\"worldPos\":").Append(V(t.position, ic));
                sb.Append(",\"lossyScale\":").Append(V(t.lossyScale, ic));

                sb.Append(",\"duration\":").Append(F(main.duration, ic));
                sb.Append(",\"looping\":").Append(main.loop ? "true" : "false");
                sb.Append(",\"maxParticles\":").Append(main.maxParticles.ToString(ic));
                sb.Append(",\"simSpace\":").Append((int)main.simulationSpace);
                sb.Append(",\"scalingMode\":").Append((int)main.scalingMode);
                sb.Append(",\"gravity\":").Append(F(main.gravityModifier.constant, ic));
                sb.Append(",\"lifetime\":").Append(Range(main.startLifetime, ic));
                sb.Append(",\"size3D\":").Append(main.startSize3D ? "true" : "false");
                sb.Append(",\"size\":").Append(Range(main.startSize, ic));
                sb.Append(",\"sizeX\":").Append(Range(main.startSizeX, ic));
                sb.Append(",\"sizeY\":").Append(Range(main.startSizeY, ic));
                sb.Append(",\"sizeZ\":").Append(Range(main.startSizeZ, ic));
                sb.Append(",\"delay\":").Append(Range(main.startDelay, ic));
                sb.Append(",\"speed\":").Append(Range(main.startSpeed, ic));
                sb.Append(",\"startRotation\":").Append(Range(main.startRotation, ic));
                sb.Append(",\"startColor\":").Append(MinMaxGrad(main.startColor, ic));
                sb.Append(",\"colorOverLife\":").Append(Grad(main.startColor, ic, true));
                sb.Append(",\"colorOL\":").Append(ModuleGrad(ps.colorOverLifetime.color, ic));
                sb.Append(",\"sizeOL\":").Append(ModuleCurve(ps.sizeOverLifetime.size, ic));
                sb.Append(",\"rotOL\":").Append(ModuleCurve(ps.rotationOverLifetime.z, ic));
                sb.Append(",\"rate\":").Append(F(em.rateOverTime.constant, ic));
                sb.Append(",\"rateMultiplier\":").Append(F(em.rateOverTimeMultiplier, ic));
                sb.Append(",\"bursts\":[");
                for (int b = 0; b < em.burstCount; b++)
                {
                    var bst = em.GetBurst(b);
                    if (b > 0) sb.Append(',');
                    sb.Append("{\"t\":").Append(F(bst.time, ic)).Append(",\"count\":").Append(Range(bst.count, ic))
                      .Append(",\"cycles\":").Append(bst.cycleCount.ToString(ic)).Append('}');
                }
                sb.Append(']');
                sb.Append(",\"shape\":{\"type\":").Append((int)sh.shapeType)
                  .Append(",\"radius\":").Append(F(sh.radius, ic))
                  .Append(",\"angle\":").Append(F(sh.angle, ic))
                  .Append(",\"arc\":").Append(F(sh.arc, ic))
                  .Append(",\"scale\":").Append(V(sh.scale, ic))
                  .Append(",\"align\":").Append(sh.alignToDirection ? "true" : "false");
                if (sh.shapeType == ParticleSystemShapeType.Mesh && sh.mesh != null)
                    sb.Append(",\"mesh\":").Append(J(sh.mesh.name));
                sb.Append('}');

                if (r != null)
                {
                    sb.Append(",\"render\":{\"mode\":").Append((int)r.renderMode)
                      .Append(",\"align\":").Append((int)r.alignment)
                      .Append(",\"minPS\":").Append(F(r.minParticleSize, ic))
                      .Append(",\"maxPS\":").Append(F(r.maxParticleSize, ic))
                      .Append(",\"sortingFudge\":").Append(F(r.sortingFudge, ic))
                      .Append(",\"pivot\":").Append(V(r.pivot, ic))
                      .Append(",\"lengthScale\":").Append(F(r.lengthScale, ic))
                      .Append(",\"velocityScale\":").Append(F(r.velocityScale, ic))
                      .Append('}');

                    var mats = r.sharedMaterials;
                    sb.Append(",\"mats\":[");
                    for (int mi = 0; mi < mats.Length; mi++)
                    {
                        var m = mats[mi];
                        if (mi > 0) sb.Append(',');
                        if (m == null) { sb.Append("null"); continue; }
                        sb.Append("{\"name\":").Append(J(m.name))
                          .Append(",\"shader\":").Append(J(m.shader != null ? m.shader.name : ""));
                        var tex = m.HasProperty("_MainTex") ? m.GetTexture("_MainTex") : null;
                        sb.Append(",\"tex\":").Append(tex != null ? J(tex.name) : "null");
                        if (m.HasProperty("_MainTex"))
                        {
                            var st = m.GetTextureScale("_MainTex");
                            var of = m.GetTextureOffset("_MainTex");
                            sb.Append(",\"st\":[").Append(F(st.x, ic)).Append(',').Append(F(st.y, ic)).Append(']');
                            sb.Append(",\"of\":[").Append(F(of.x, ic)).Append(',').Append(F(of.y, ic)).Append(']');
                        }
                        foreach (var p in new[] { "_MainTextureChannel", "_MainAlphaChannel", "_AlphaOverrideChannel",
                                 "_WhiteColor", "_MidColor", "_LastColor", "_Color", "_TintColor" })
                        {
                            if (!m.HasProperty(p)) continue;
                            var c = m.GetColor(p);
                            sb.Append(",\"c_").Append(p.Substring(1)).Append("\":[")
                              .Append(F(c.r, ic)).Append(',').Append(F(c.g, ic)).Append(',')
                              .Append(F(c.b, ic)).Append(',').Append(F(c.a, ic)).Append(']');
                        }
                        foreach (var p in new[] { "_SrcBlend", "_DstBlend", "_Blend", "_BlendMode", "_AlphaClip",
                                 "_AlphaCutoff", "_Alpha_Clip_Threshold", "_SoftFadeFactor", "_UseSoftAlpha",
                                 "_Fresnel", "_FresnelPower", "_FresnelScale", "_DistortionEnable", "_DistortionIntensity" })
                        {
                            if (!m.HasProperty(p)) continue;
                            sb.Append(",\"f_").Append(p.Substring(1)).Append("\":").Append(F(m.GetFloat(p), ic));
                        }
                        if (m.HasProperty("_MainTexturePanning"))
                        {
                            var c = m.GetVector("_MainTexturePanning");
                            sb.Append(",\"pan\":[").Append(F(c.x, ic)).Append(',').Append(F(c.y, ic)).Append(']');
                        }
                        sb.Append(",\"kw\":").Append(J(string.Join(",", m.shaderKeywords)));
                        sb.Append('}');
                    }
                    sb.Append(']');
                }
                sb.Append('}');
            }
            sb.Append("]}");

            File.WriteAllText(Path.Combine(outDir, Slug(Path.GetFileNameWithoutExtension(path)) + ".json"), sb.ToString());
            done++;
            if (done % 25 == 0) Debug.Log($"[VFXRef] dump {done}/{list.Count}");
        }
        Debug.Log($"[VFXRef] dump 完成 {done} 个 → {outDir}");
    }

    static string PathOf(Transform t, Transform root)
    {
        var parts = new List<string>();
        var cur = t;
        while (cur != null && cur != root) { parts.Insert(0, cur.name); cur = cur.parent; }
        return string.Join("/", parts);
    }

    static string F(float v, System.Globalization.CultureInfo ic) => float.IsNaN(v) || float.IsInfinity(v) ? "99999" : v.ToString("0.######", ic);

    static string V(Vector3 v, System.Globalization.CultureInfo ic)
        => "[" + F(v.x, ic) + "," + F(v.y, ic) + "," + F(v.z, ic) + "]";

    static string J(string s)
    {
        if (s == null) return "null";
        return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", " ").Replace("\r", " ") + "\"";
    }

    static string Range(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)
        => "{\"mode\":" + (int)c.mode + ",\"min\":" + F(c.constantMin, ic) + ",\"max\":" + F(c.constantMax, ic) + "}";

    static string MinMaxGrad(ParticleSystem.MinMaxGradient g, System.Globalization.CultureInfo ic)
    {
        var s = "{\"mode\":" + (int)g.mode + ",\"min\":[" + F(g.colorMin.r, ic) + "," + F(g.colorMin.g, ic) + "," +
                F(g.colorMin.b, ic) + "," + F(g.colorMin.a, ic) + "],\"max\":[" + F(g.colorMax.r, ic) + "," +
                F(g.colorMax.g, ic) + "," + F(g.colorMax.b, ic) + "," + F(g.colorMax.a, ic) + "]";
        var gr = g.gradient;
        if (gr != null) s += ",\"grad\":{\"c\":" + Keys(gr.colorKeys, ic) + ",\"a\":" + AKeys(gr.alphaKeys, ic) + "}";
        return s + "}";
    }

    static string Grad(ParticleSystem.MinMaxGradient g, System.Globalization.CultureInfo ic, bool onlyGrad)
    {
        var gr = g.gradient;
        if (gr == null) return "null";
        return "{\"c\":" + Keys(gr.colorKeys, ic) + ",\"a\":" + AKeys(gr.alphaKeys, ic) + "}";
    }

    static string ModuleGrad(ParticleSystem.MinMaxGradient g, System.Globalization.CultureInfo ic)
        => "{\"mode\":" + (int)g.mode + ",\"grad\":" + Grad(g, ic, true) + "}";

    static string Keys(GradientColorKey[] ks, System.Globalization.CultureInfo ic)
    {
        var p = new List<string>();
        foreach (var k in ks)
            p.Add("[" + F(k.color.r, ic) + "," + F(k.color.g, ic) + "," + F(k.color.b, ic) + "," + F(k.time, ic) + "]");
        return "[" + string.Join(",", p) + "]";
    }

    static string AKeys(GradientAlphaKey[] ks, System.Globalization.CultureInfo ic)
    {
        var p = new List<string>();
        foreach (var k in ks) p.Add("[" + F(k.alpha, ic) + "," + F(k.time, ic) + "]");
        return "[" + string.Join(",", p) + "]";
    }

    static string ModuleCurve(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)
    {
        var curve = c.curve;
        var keys = new List<string>();
        if (curve != null && curve.length > 0)
        {
            foreach (var k in curve.keys)
                keys.Add("[" + F(k.time, ic) + "," + F(k.value, ic) + "," + F(k.inTangent, ic) + "," + F(k.outTangent, ic) + "]");
        }
        else if (curve != null)
        {
            // 空曲线：Unity 里表示常量，用 min/max 兜底
            keys.Add("[" + F(0f, ic) + "," + F(c.constantMin, ic) + ",0,0]");
            keys.Add("[" + F(1f, ic) + "," + F(c.constantMax, ic) + ",0,0]");
        }
        return "{\"mode\":" + (int)c.mode + ",\"mult\":" + F(c.curveMultiplier, ic) + ",\"keys\":[" + string.Join(",", keys) + "]}";
    }


    static string Sanitize(string s)
    {
        var sb = new System.Text.StringBuilder();
        foreach (var c in s)
            sb.Append(char.IsLetterOrDigit(c) || c == '_' || c == '-' ? c : '_');
        return sb.ToString();
    }

    /// 按关键帧时间基渲染一串图
    static void RenderFrames(string name, Camera cam, RenderTexture rt, Texture2D tex,
        ParticleSystem[] systems, float span, string outDir, Vector3 dir, GameObject root)
    {
        for (int i = 0; i < Frames; i++)
        {
            var f = (i + 1f) / Frames;
            var t = span * f;
            foreach (var ps in systems)
            {
                ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
                ps.Clear(true);
                ps.Simulate(t, true, true);
                ps.Play(true);
            }

            if (HasFixed)
            {
                cam.transform.position = FixedCam;
                cam.transform.LookAt(FixedTarget);
            }
            else
            {
                FrameFromParticles(cam, root, systems, dir);
            }

            var prev = RenderTexture.active;
            RenderTexture.active = rt;
            cam.Render();
            tex.ReadPixels(new Rect(0, 0, Res, Res), 0, 0);
            tex.Apply();
            RenderTexture.active = prev;

            var bytes = tex.EncodeToPNG();
            File.WriteAllBytes(Path.Combine(outDir, $"{name}_{i:00}.png"), bytes);
        }
    }

    /// 用真实粒子位置和尺寸算取景；粒子为空时退回按粒子参数估算
    static void FrameFromParticles(Camera cam, GameObject root, ParticleSystem[] systems, Vector3 dir)
    {
        PDist.Clear();
        foreach (var ps in systems)
        {
            int n = ps.particleCount;
            if (n <= 0) continue;
            var buf = PBuf;
            if (n > buf.Length) PBuf = buf = new ParticleSystem.Particle[n];
            ps.GetParticles(buf, n);
            bool world = ps.main.simulationSpace == ParticleSystemSimulationSpace.World;
            for (int i = 0; i < n; i++)
            {
                var p = PBuf[i];
                var pos = world ? p.position : ps.transform.TransformPoint(p.position);
                var s = Mathf.Max(0.001f, p.GetCurrentSize(ps));
                PDist.Add(new Vector4(pos.x, pos.y, pos.z, s * 0.5f));
            }
        }

        Vector3 center; float radius;
        if (PDist.Count > 8)
        {
            // 质心用粒子位置均值，半径用 85 分位距离：避免地面贴片/大尺寸粒子把画面拉远成一个小点
            var c = Vector3.zero;
            foreach (var v in PDist) c += new Vector3(v.x, v.y, v.z);
            c /= PDist.Count;
            var ds = new List<float>(PDist.Count);
            foreach (var v in PDist)
                ds.Add((new Vector3(v.x, v.y, v.z) - c).magnitude + v.w);
            ds.Sort();
            center = c;
            radius = ds[Mathf.Clamp((int)(ds.Count * 0.85f), 0, ds.Count - 1)];
            radius = Mathf.Clamp(radius * 1.15f, 0.2f, 40f);
        }
        else
        {
            center = Vector3.zero;
            radius = 1.2f * (root.transform.lossyScale.magnitude / 1.732f);
        }

        var dist = radius / Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad) * 0.92f;
        cam.transform.position = center + dir * dist;
        cam.transform.LookAt(center);
        cam.nearClipPlane = Mathf.Max(0.01f, dist * 0.01f);
        cam.farClipPlane = dist * 5f + radius * 6f;
    }

    /// 诊断入口：打印 UberFXSG 的 shader 消息，并在一个 quad 上单独渲染，判断是否真品红
    public static void Probe()
    {
        EnsureURP();
        var only = Arg("-vfxOnly");
        var filter = only != null ? new HashSet<string>(only.Split(',')) : null;
        var shaders = new Dictionary<string, Shader>();
        foreach (var g in AssetDatabase.FindAssets("t:Prefab"))
        {
            var path = AssetDatabase.GUIDToAssetPath(g);
            var name = Path.GetFileNameWithoutExtension(path);
            if (filter != null && !filter.Contains(name)) continue;
            var go = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (go == null) continue;
            foreach (var r in go.GetComponentsInChildren<Renderer>(true))
            {
                var mats = r.sharedMaterials;
                Debug.Log($"[Probe] {name} renderer={r.GetType().Name} mats={mats.Length} " +
                          $"names={string.Join(",", mats.Select(m => m != null ? m.name : "<null>"))}");
                foreach (var m in mats)
                {
                    if (m == null || m.shader == null) continue;
                    shaders[m.shader.name] = m.shader;
                }
            }
        }
        foreach (var kv in shaders)
        {
            var sh = kv.Value;
            var cnt = UnityEditor.ShaderUtil.GetShaderMessageCount(sh);
            Debug.Log($"[Probe] shader={kv.Key} supported={sh.isSupported} msgs={cnt} " +
                      $"passes={(sh.passCount)} assetPath={AssetDatabase.GetAssetPath(sh)}");
            var msgs = UnityEditor.ShaderUtil.GetShaderMessages(sh);
            foreach (var m in msgs.Take(6))
                Debug.Log($"[Probe]   {m.severity} {m.message} ({m.file}:{m.line})");
        }
        if (Application.isBatchMode) EditorApplication.Exit(0);
    }

    static void EnsureURP()
    {
        if (GraphicsSettings.defaultRenderPipeline != null &&
            GraphicsSettings.defaultRenderPipeline.GetType().Name.Contains("Universal"))
        {
            Debug.Log("[VFXRef] 已是 URP 管线");
            return;
        }
        const string dir = "Assets/VFXRef";
        const string rdPath = dir + "/URP_Renderer.asset";
        const string rpPath = dir + "/URP_Asset.asset";
        if (!AssetDatabase.IsValidFolder(dir)) AssetDatabase.CreateFolder("Assets", "VFXRef");

        var rd = AssetDatabase.LoadAssetAtPath<UnityEngine.Rendering.Universal.UniversalRendererData>(rdPath);
        if (rd == null)
        {
            rd = ScriptableObject.CreateInstance<UnityEngine.Rendering.Universal.UniversalRendererData>();
            AssetDatabase.CreateAsset(rd, rdPath);
        }
        var rp = AssetDatabase.LoadAssetAtPath<UnityEngine.Rendering.Universal.UniversalRenderPipelineAsset>(rpPath);
        if (rp == null)
        {
            rp = UnityEngine.Rendering.Universal.UniversalRenderPipelineAsset.Create(rd);
            AssetDatabase.CreateAsset(rp, rpPath);
        }
        GraphicsSettings.defaultRenderPipeline = rp;
        for (int i = 0; i < QualitySettings.names.Length; i++)
        {
            QualitySettings.SetQualityLevel(i, false);
            QualitySettings.renderPipeline = rp;
        }
        AssetDatabase.SaveAssets();
        Debug.Log("[VFXRef] 已切换到 URP");
    }

    static bool IsUsable(Material m)
    {
        if (m == null) return false;
        var sh = m.shader;
        if (sh == null) return false;
        return sh.isSupported && sh.name != "Hidden/InternalErrorShader";
    }

    static Material _defaultParticleMat;

    /// 等效于 Unity 内置默认粒子材质：白色径向柔光 + 加色混合
    static Material DefaultParticleMat()
    {
        if (_defaultParticleMat != null) return _defaultParticleMat;
        var sh = Shader.Find("Universal Render Pipeline/Particles/Unlit");
        if (sh == null) sh = Shader.Find("Universal Render Pipeline/Unlit");
        if (sh == null) return null;
        var m = new Material(sh);
        m.name = "VFXRef_DefaultParticle";

        const int N = 64;
        var tex = new Texture2D(N, N, TextureFormat.RGBA32, false);
        for (int y = 0; y < N; y++)
        for (int x = 0; x < N; x++)
        {
            var dx = (x + 0.5f) / N * 2f - 1f;
            var dy = (y + 0.5f) / N * 2f - 1f;
            var d = Mathf.Sqrt(dx * dx + dy * dy);
            var a = Mathf.Clamp01(1f - d);
            a = a * a;
            tex.SetPixel(x, y, new Color(1, 1, 1, a));
        }
        tex.Apply();
        tex.name = "VFXRef_DefaultParticleTex";

        m.SetTexture("_BaseMap", tex);
        m.SetTexture("_MainTex", tex);
        m.SetColor("_BaseColor", Color.white);
        m.SetFloat("_Surface", 1f);
        m.SetFloat("_Blend", 1f);   // additive
        m.SetFloat("_SrcBlend", (float)BlendMode.One);
        m.SetFloat("_DstBlend", (float)BlendMode.One);
        m.SetFloat("_ZWrite", 0f);
        m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
        m.EnableKeyword("_BLENDMODE_ADD");
        m.renderQueue = 3000;
        _defaultParticleMat = m;
        return m;
    }

    static Material FallbackMaterial(Material src)
    {
        var sh = Shader.Find("Universal Render Pipeline/Unlit");
        if (sh == null) sh = Shader.Find("Universal Render Pipeline/Particles/Unlit");
        if (sh == null) sh = Shader.Find("Sprites/Default");
        if (sh == null) return null;

        var m = new Material(sh);
        m.name = "VFXRef_" + (src != null ? src.name : "mat");

        Texture tex = null;
        if (src != null)
        {
            tex = src.GetTexture("_MainTex");
            if (tex == null)
                foreach (var p in src.GetTexturePropertyNames())
                {
                    var t = src.GetTexture(p);
                    if (t != null) { tex = t; break; }
                }
        }
        if (tex != null)
        {
            m.SetTexture("_MainTex", tex);
            m.SetTexture("_BaseMap", tex);
        }
        m.SetColor("_Color", Color.white);
        m.SetColor("_BaseColor", Color.white);
        return m;
    }

    static string Arg(string key)
    {
        var args = Environment.GetCommandLineArgs();
        for (int i = 0; i < args.Length - 1; i++)
            if (args[i] == key) return args[i + 1];
        return null;
    }

    static string Slug(string s)
    {
        var sb = new System.Text.StringBuilder();
        foreach (var c in s)
        {
            if (char.IsLetterOrDigit(c)) sb.Append(char.ToLowerInvariant(c));
            else if (sb.Length > 0 && sb[sb.Length - 1] != '_') sb.Append('_');
        }
        return sb.ToString().Trim('_');
    }

    static string Q(string s) => "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
}
