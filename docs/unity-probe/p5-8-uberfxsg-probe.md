# P5-8 · Unity UberFXSG 输出链探针操作手册

**阻塞对象**：P1-5（silver idx12 尺寸链残余）、P1-7（silver idx12 亮度/青色/饱和链残余）
**探针目标**：在 Unity 里打开 UberFXSG shader 的中间纹理输出，确认 keyword 启用状态、色彩空间口径、顶点色 / Custom1 链是否到位
**前置**：拿到 silver prefab（`silver_shootingstar.vfx`）+ 其引用的 UberFXSG 材质（idx12 = `Clair_Coaster_Offset` 那一层的材质）

---

## 问题摘要

silver idx12（粒子系统 idx=12，层名 `Clair_Coaster_Offset`）在 **Unity Web 跨平台渲染器** vs **three.quarks** 下：

| 指标 | Unity | Web 现状 | 倍率 |
|---|---|---|---|
| coverMean | 0.00834 | 0.13620 | **16.3×** |
| bboxWMean | 0.32874 | 0.82311 | **2.5×** |
| meanLum | （暗细线圈） | （明亮白色宽带） | ~1.7× |
| cyanPx（青色像素数） | **1411** | **0** | Web 恒 0 |
| peakMax | 0.95686 | ~1.0 | 接近，但色彩饱和差很大 |

**r54 已证伪**（12 变体）：aoR / aoMask / startRotation / meshBounds / alphaIsTransparency / premultiplyAlpha 都不是主因。

**r54 坐实**：Unity UberFXSG 该材质启用了 **×7 饱和链**——Custom1XYZW 的 `ChannelPickerAdd 3L` 在 H 通道做了 `x7` 叠加。Web 侧消费端代码是全量复制 HLSL 到 GLSL 等价的（r58 接通 DetailMultiply、r59 接通 Cubemap），但 shader keyword 启用状态 / 色彩空间 gamma / 顶点色通道 **三个未知量** 同时存在。

---

## 操作步骤

### Step 0 · 环境准备

```text
Unity 2022.3 LTS 或更新（Web跨平台渲染器）
打开包含 silver prefab 的 scene
Project Settings → Quality → 确保当前 Quality Level 用的是 Web 跨平台那条管线
```

### Step 1 · 定位 idx12 的材质与关键字

```text
1. 在 Project 面板打开 silver prefab（silver_shootingstar.vfx）
2. 找到 ParticleSystem 下的 Renderer → Material：复制材质路径
   （应该是 UberFXSG shader graph 产出的 .shader + .mat）
3. 右键该 .mat → Open Shader Graph（如果是 ShaderGraph）
4. 在 ShaderGraph 搜索以下 keyword 节点：

   _USERAMP          → 是否存在？若存在，node.value 是多少？（ramp 色带）
   _USEDETAILMULTIPLY → 是否存在？若存在，DetailNoise / DetailMask 贴图槽填了吗？
   _USEDETAILADDITIVE → 同上
   _USEVERTEXCOLOR   → 是否存在？若存在，vertex color 接到哪个节点？
   _USECUSTOM1       → 是否存在？Custom1 接到哪个节点？ChannelPickerAdd 3L 的 ×7 分支在这吗？
   _USEALPHAOVERRIDE → 是否存在？
   _USEFRESNEL       → 是否存在？

5. 每个 keyword 在 Unity Inspector 里会以「勾选框 + 默认值」出现，截一张 inspector 图
```

### Step 2 · 色彩空间 gamma 探针（关键）

这是最可能的主因——Unity UberFXSG 输出可能在 sRGB 空间、Web 按 Linear 消费（或反过来），导致 RGB 数值线性映射到屏幕后视觉差 1.7×。

```csharp
// Assets/Editor/ProbeUberFXSG.cs —— 新建 Editor 脚本
using UnityEngine;
using UnityEditor;
using UnityEngine.Rendering;
using UnityEngine.VFX;

public class ProbeUberFXSG : MonoBehaviour {
    [MenuItem("Tools/P5-8 Probe: Silver idx12 UberFXSG Output")]
    static void ProbeSilverIdx12() {
        // 1. 加载 silver prefab
        var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(
            "Assets/VFX/silver_shootingstar.vfx" // ⚠️ 替换实际路径
        );
        if (prefab == null) { Debug.LogError("Prefab not found"); return; }

        // 2. 实例化，找 idx12 层
        var go = Instantiate(prefab);
        var systems = go.GetComponentsInChildren<VisualEffect>();
        VisualEffect vfx = null;
        for (int i = 0; i < systems.Length; i++) {
            // idx12 是 "Clair_Coaster_Offset" 层
            var so = new SerializedObject(systems[i]);
            var nameProp = so.FindProperty("m_Name");
            if (nameProp != null && nameProp.stringValue.Contains("Coaster_Offset")) {
                vfx = systems[i];
                break;
            }
        }
        if (vfx == null) vfx = systems[Mathf.Min(12, systems.Length - 1)];

        // 3. 抓材质 + shader
        var renderer = vfx.GetComponent<VisualEffectRenderer>();
        var mat = renderer.material;
        Debug.Log($"=== SILVER IDX12 UBERFXSG PROBE ===");
        Debug.Log($"材质路径: {AssetDatabase.GetAssetPath(mat)}");
        Debug.Log($"Shader: {mat.shader.name}");
        Debug.Log($"Shader path: {AssetDatabase.GetAssetPath(mat.shader)}");

        // 4. 列所有 keyword + toggle 状态
        Debug.Log($"\n--- KEYWORDS ---");
        var shaderKeywords = mat.shaderKeywords;
        foreach (var kw in shaderKeywords) {
            Debug.Log($"  {kw}");
        }

        // 5. 列所有 MaterialPropertyBlock uniform（颜色 / float / texture）
        Debug.Log($"\n--- UNIFORMS ---");
        var shaderProps = mat.shader.GetPropertyCount();
        for (int i = 0; i < shaderProps; i++) {
            var name = mat.shader.GetPropertyName(i);
            var type = mat.shader.GetPropertyType(i);
            switch (type) {
                case ShaderPropertyType.Color:
                    Debug.Log($"  {name} (Color): {mat.GetColor(name)}");
                    break;
                case ShaderPropertyType.Vector:
                    Debug.Log($"  {name} (Vector): {mat.GetVector(name)}");
                    break;
                case ShaderPropertyType.Float:
                    Debug.Log($"  {name} (Float): {mat.GetFloat(name)}");
                    break;
                case ShaderPropertyType.Texture:
                    var tex = mat.GetTexture(name);
                    Debug.Log($"  {name} (Tex): {(tex ? AssetDatabase.GetAssetPath(tex) : "null")}");
                    break;
            }
        }

        // 6. 色彩空间
        Debug.Log($"\n--- COLOR SPACE ---");
        Debug.Log($"PlayerSettings.colorSpace: {PlayerSettings.colorSpace} (Linear=1, Gamma=0)");
        Debug.Log($"GraphicsSettings.defaultRenderingPath: {GraphicsSettings.defaultRenderingPath}");
        Debug.Log($"SRP active: {GraphicsSettings.currentRenderPipeline != null}");

        // 7. 清理
        DestroyImmediate(go);
        Debug.Log("=== PROBE DONE ===");
    }
}
```

### Step 3 · 导出一帧中间纹理

把 step 2 探针脚本扩展：在运行时（spawn 几个粒子后）把 UberFXSG 的 **最终帧 Buffer** 和 **几个关键中间 Buffer** 导出成 PNG。

```csharp
// 在 ProbeSilverIdx12 里追加——需 Play Mode + 让粒子生成后截屏
using UnityEngine;
using System.IO;

// 工具：把 RenderTexture 导出 PNG
static void SaveRT(RenderTexture rt, string path) {
    var prev = RenderTexture.active;
    RenderTexture.active = rt;
    var tex = new Texture2D(rt.width, rt.height, TextureFormat.RGBA32, false);
    tex.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
    tex.Apply();
    RenderTexture.active = prev;
    File.WriteAllBytes(path, tex.EncodeToPNG());
    Destroy(tex);
}

// Play Mode 里调用——在 Update() 或 probe 脚本里
static void CaptureOneFrameAfterSpawn() {
    // 让粒子跑起来
    var go = GameObject.Find("SilverProbeInstance");
    var cam = Camera.main;

    // 用 SRP RenderPipeline.StandardRenderPipeline.Interface
    // 或者直接抓 screen
    var rt = new RenderTexture(1080, 1080, 24);
    cam.targetTexture = rt;
    cam.Render();

    // 直接在 Play Mode 下：
    // Edit → Project Settings → Player → Other Settings → Color Space
    // 试两次：Linear 一次、Gamma 一次，各导一张

    var outDir = "Assets/Editor/P5-8-Output/";
    Directory.CreateDirectory(outDir);
    SaveRT(rt, outDir + "idx12-final-linear.png");

    cam.targetTexture = null;
    Destroy(rt);
}
```

---

## 探针结果怎么用来修复

| 探针结果 | 修复方向 |
|---|---|
| `_USERAMP` 启用了但 Web shader 没消费 | `tile_fragment.glsl.ts` 已写了 `#ifdef UBERFX_RAMP` 分支（HLSL L866-901 的三色带替换），检查 `uberfxMaterial.ts` 装配 keyword 时有没有漏 |
| `_USEVERTEXCOLOR` 启用了但 Web 没传到片元 | 桥接层 L1390 `sizeXGen` 之后顶点色有没有乘到 `p.startColor`？ |
| `_USECUSTOM1` 启用了（ChannelPickerAdd ×7） | 这是核心残余！Custom1 `uv0.zw` → 片元阶段的 `vCustom1`，Web shader 有没有在 ChannelPickerAdd 那里做 ×7 叠加？ |
| `PlayerSettings.colorSpace = Gamma` | Web 默认 Linear→Unity Gamma 下 RGB γ 偏移 = ~1.7× → `Math.pow(rgb, 2.2)` 或 `sRGBToLinear` |
| `PlayerSettings.colorSpace = Linear` 但 Web 结果不同 | Unity 可能用了 `TransferFunction.linearToSRGB` 输出 |
| 中间纹理全饱和（255,255,255）且 Unity 最终帧不饱和 | 后处理链（Tonemapper / PostProcessLayer）在 Unity 里接了但 Web 没有 |

---

## 不可以做的事

1. **不能只看材质 Inspector 就猜 keyword 状态**——Unity 序列化的 toggle 值不一定是 shader graph 运行时实际注入的 keyword（尤其 ShaderGraph 的 "Toggle" 和 "Feature" 节点行为不同）
2. **不能在 Unity 里关 keyword 跑一张帧**当修复参照——那是在删真值；P1-7 的 `noCustom1` 变体已经坐实"删 ×7 后 cyanPx 回来"，但那不是 Unity 的真实行为
3. **不能靠 Web shader 里加 `Math.pow(color, 0.5)` 凑 γ**——这是系数，违反 ROADMAP §9.3 "不造系数"

---

## 交付物

探针跑完后，把以下文件发到 **`tmp-r58/p5-8-probe/`**：

```
keyword-report.txt           — Step 2 的 Debug.Log 全部内容（keyword + uniform + colorSpace）
idx12-final-linear.png       — Linear colorSpace 下的渲染帧
idx12-final-gamma.png        — Gamma colorSpace 下的渲染帧（如果两者差很大 → 色彩空间是主因）
ShaderGraph_Inspector.png    — UberFXSG ShaderGraph 的 Inspector 全图（能看到所有 keyword toggle）
（可选）中间纹理 .png         — 如果能抓到 Custom1 / VertexColor / Ramp 中间 Buffer
```

收到后，Web 侧可在**不动任何消费端结构**的前提下，精确补 shader keyword / 色彩空间 / Custom1 通道，同时关闭 P1-5 / P1-7 / P5-8 三项阻塞。
