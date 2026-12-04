# 参考帧后处理（PostFX）审计：Bloom / Tonemapping / Exposure / ColorGrading 核查

> 真值/审计文档，**不含渲染实现改动**。机器可读版本见同目录 `postfx.json`。
> 源码：`D:/unity-editor/projects/VFXRef/Assets/Editor/BatchRenderVFX.cs`；工程 `D:\unity-editor\projects\VFXRef`（2022.3.62t18）。
> 参考帧：`docs/unity-ref/1_speed_buff_loop_cam46`（合成）、`docs/unity-ref/1_speed_buff_loop_solo_cam46/<system>`（逐系统）。
> 约束：0 commit，未改 `src/`、未改 `public/unity-presets/effects/*.vfx.json`；本文 JSON/MD 均未 staged。

## 0. 结论（先看这里）

1. **参考帧批渲链路没有开任何后处理**：导出器不构造 Volume/PostProcessVolume，不切相机后处理开关；工程内唯一的 VolumeProfile 只含一个 **Exposure** override（且只被 6 个独立 demo 场景引用，批渲从不加载）；URP Renderer 无自定义 RendererFeature，默认 VolumeProfile 为空。
2. **#2 白核不能归因于 bloom / tonemap / exposure / 调色**：
   - 粒子真值 RGB ≈ (0.401, 0.542, 0.670) × 白色贴图核心，链路产物是灰蓝色，8-bit 量化后 (102,138,171)，到不了 (255,255,255)；
   - ACES 拟合曲线对该输入只会压到 (0.542,0.642,0.705)，**不能**把中间调抬到 1.0、不能拉平三通道；
   - Bloom 只扩散阈值以上的高亮，**不能**把非白核心洗白；工程里也根本没有配置任何 Bloom 参数；
   - 唯一能把数值推到纯白的是 +10 EV 曝光（×1024），但那条 Exposure override 在批渲链路**未激活**。
3. **全幅 bright>60 差值（Unity 0.0897 vs 我方 0.0073，gap 0.0824）中 bloom 贡献 = 0**；差额全部落在上游（材质 shader 内部色带/HDR 色项、顶点色×贴图链、ColorOverLifetime、多层加色叠加、alpha/软粒子、8-bit Gamma 量化），需要 shader 链复核 + A/B 渲染继续定位。
4. **A/B 渲染当前被占用编辑器阻塞**（PID 65480，`*\Editor\Tuanjie.exe`）；脚本已就位，未跑脏数据，释放后重跑即可（§6）。

---

## 1. 审查范围与方法

- 对导出器 `BatchRenderVFX.cs` 全文检索：`Volume / Bloom / Tonemapping / Tonemap / ColorAdjustments / ColorGrading / Exposure / postProcess / renderPostProcessing / UniversalAdditionalCameraData / allowHDR / Vignette / profile`。
- 对全工程 `.asset/.unity/.prefab` 检索 VolumeProfile 脚本 GUID `d7fd9488000d3734a9e00ee676215985` 与各后处理组件名（Bloom/Tonemapping/ColorAdjustments/Vignette/WhiteBalance/ChannelMixer/LiftGammaGain/ColorCurves/DepthOfField/MotionBlur/FilmGrain/LensDistortion/ChromaticAberration/SplitToning）。
- 解析 URP 管线资产、Renderer 资产、GlobalSettings、ProjectSettings/GraphicsSettings。
- 直接采样已交付参考 PNG（PIL 13.0.0）复核峰值像素、纯白占比与 bright>60 占比。
- 阈值口径（沿用既有 `bright>60` 基线）：相对亮度 `lum = 0.2126R + 0.7152G + 0.0722B`（0..255），`bright>60 = lum > 60`（即 > 0.235）。

## 2. 导出器链路证据（文件:行号 + 片段）

| 环节 | 行号 | 片段 / 事实 |
|---|---|---|
| 建场景 | L139-L141 | `EditorSceneManager.NewScene(EmptyScene, Single)` —— 全新空场景 |
| 实例化 | L144 | `Object.Instantiate(prefab)`，demo 场景及其 Volume 从不加载 |
| 相机创建 | L254-L255 | `new GameObject("RefCamera")` + `AddComponent<Camera>()`；**未取** `UniversalAdditionalCameraData`，原始代码未切 `renderPostProcessing` |
| 背景 | L256-L257 | `clearFlags = SolidColor`；`backgroundColor = (0.02, 0.02, 0.03, 1)` |
| 视场/裁剪 | L258-L260 | fov 40；near 0.05；far 400 |
| 相机标签 | L261 | `tag = "MainCamera"` |
| 后处理钩子 | L262 → L1303-L1347 | `ApplyPostFx(camGo, cam)`：默认 `PostFxOn=false`；只有 `-postfx 1` 才在运行时构造 Volume（§6） |
| 渲染目标 | L270-L272 | `new RenderTexture(Res, Res, 24, ARGB32)`，`antiAliasing=4`；**8-bit ARGB32，无 float/HDR 表面** |
| 回读纹理 | L273 | `new Texture2D(Res, Res, RGBA32, false)` |
| 渲染调用 | L1197 | `cam.Render()` 直出到 RT |
| 回读/编码 | L1198 / L1202 | `tex.ReadPixels(...)` → `tex.Apply()` → `EncodeToPNG()`；中间无手动 sRGB/线性转换 |

**关键词扫描结论**：除 L992-L994 曲线权重字段（`inWeight/outWeight/weightedMode`，与后处理无关）外，**零命中**任何 Volume/Bloom/Tonemapping/ColorAdjustments/Exposure/postProcess/renderPostProcessing/UniversalAdditionalCameraData/allowHDR/Vignette 引用。

## 3. 管线资产与项目设置

### 3.1 URP 管线资产 `Assets/VFXRef/URP_Asset.asset`

| 字段 | 值 | 行号 | 说明 |
|---|---|---|---|
| `m_SupportsHDR` | 1 | L26 | 管线层允许 HDR，但目标 RT 是 8-bit ARGB32，存不下宽范围 |
| `m_HDRColorBufferPrecision` | 0 | L27 | |
| `m_MSAA` | 1 | L28 | |
| `m_RenderScale` | 1 | L30 | |
| `m_ColorGradingMode` | 0（LDR） | L117 | 0=LowDynamicRange，1=HDR |
| `m_ColorGradingLutSize` | 32 | L118 | |
| `m_VolumeFrameworkUpdateMode` | 0 | L136 | |
| `m_DefaultVolumeProfile` | `{fileID: 0}`（空） | L137 | 未指派默认 Volume 档案 |
| 资产内 Bloom / Tonemap | 无 | — | 管线资产本身不带泛光/色调映射；那些只存在于 Volume override |

### 3.2 Renderer 资产 `Assets/VFXRef/URP_Renderer.asset`

- L22 `m_RendererFeatures: []` —— 无自定义 RendererFeature（无泛光/全屏后处理 Feature）。
- L25 `postProcessData: {fileID: 0}`。

### 3.3 GlobalSettings 与工程设置

- `Assets/UniversalRenderPipelineGlobalSettings.asset`：无 profile/bloom/tonemap/coloradjust/exposure 引用（仅 L28 `m_StripUnusedPostProcessingVariants: 0`）。
- `ProjectSettings/ProjectSettings.asset`：L53 `m_ActiveColorSpace: 0`（**Gamma**）；L78 `useSRGBBackBuffer: 1`；L202 `allowHDRDisplaySupport: 0`；L203 `useHDRDisplay: 0`。
- `ProjectSettings/GraphicsSettings.asset`：L62 `m_LightsUseLinearIntensity: 0`；L41 `m_CustomRenderPipeline` guid `9ade7faa…`（即上面的 URP 资产）；六个 Quality 档位全部引用同一管线 GUID，无档位覆盖。
- 全工程仅 `URP_Asset.asset` + `URP_Renderer.asset` 一对管线资产，无 HDRP 资产、无第二套 URP。

## 4. VolumeProfile 资产清单

### 4.1 唯一档案：`Exposure Fix Profile.asset`

- 路径：`Assets/Piloto Studio/Shaders_Reforged/Exposure Fix Profile.asset`
- 自身 GUID：`dc9f7a3342cbd534d95d36f4aad5d403`
- VolumeProfile 脚本 GUID：`d7fd9488000d3734a9e00ee676215985`
- 组件：**仅 1 个 Exposure**（脚本 GUID `2d08ce26990eb1a4a9177b860541e702`，asset L17-L50）

| Exposure 参数 | overrideState | 值 | 备注 |
|---|---|---|---|
| mode | 1 | 0（FixedValue） | 固定曝光，非自动测光 |
| fixedExposure | 1 | **10** | EV 档；对应倍增 2^10 = 1024× |
| compensation | 1 | 0 | 曝光补偿 |
| meteringMode | 0 | 2 | 未 override |
| luminanceSource | 0 | 1 | 未 override |
| limitMin / limitMax | 0 / 0 | -1 / 14 | 未 override |
| adaptationMode | 0 | 1 | 未 override |

**档案内不存在的组件**：Bloom、Tonemapping、ColorAdjustments、Vignette、WhiteBalance、ChannelMixer、LiftGammaGain、ShadowsMidtonesHighlights、ColorCurves、DepthOfField、MotionBlur、FilmGrain、LensDistortion、ChromaticAberration。

### 4.2 引用范围（为什么不进参考帧）

- 被 6 个独立 demo 场景的全局 Volume 引用（`m_IsGlobal 1`，weight 1，`sharedProfile = dc9f7a33…`）：
  1. `ARPG Realistic Bloody/Demo ARPG Bloody.unity`（Volume 节点名 `Exposure Fix (HDRP)`，L433；组件 L454-L470）
  2. `ARPG Realistic Bonemist/Demo ARPG Bonemist.unity`
  3. `ARPG Realistic Deathice/Demo ARPG Deathice.unity`
  4. `ARPG Realistic Earth Bending/Demo ARPG Earth.unity`
  5. `ARPG Realistic GroundSlams/Demo ARPG GroundSlams.unity`
  6. `ARPG Realistic Water FX/Demo ARPG Water.unity`
- 两个目标 prefab（Speed Buff Loop、ARPG_Arcane_Aura）对 Volume 脚本 GUID 与档案 GUID 的 grep 命中数均为 **0**：prefab 自身不含 Volume 组件。
- 批渲链路是 EmptyScene + 实例化 prefab，**从不打开上述 demo 场景**；因此该 Exposure 档案（含 fixedExposure=10）**不参与任何参考帧渲染**。
- 备注：6 个场景里的 `Exposure Fix (HDRP)` 是 Volume **节点名**，不是第二个后处理组件。

## 5. #2（`Radial_Flare2_add`）白核算数

### 5.1 输入链路上游真值

| 项 | 值 | 来源 |
|---|---|---|
| 材质 | `Assets/Piloto Studio/Materials/Shock/Radial_Flare2_add.mat`（shader guid `7f11fe28…`） | mat L11 |
| 顶点色 currentColor RGB | (0.400, 0.541177, 0.670588) | 快照 `…/Radial_Flare2_add/frame_00.json` |
| 顶点色 startColor RGB | (0.400, 0.541177, 0.670588) | 同上 |
| 顶点 alpha | 逐粒子 0.235 .. 1.0；RGB 恒定 | 同上 |
| 主贴图 | `flare1_flare2.png`（guid `7ea8c495…`）；核心 5×5 = (254/255, 254/255, 254/255, 255)，近白 alpha 255 | mat L87-L90；贴图实测 |
| 材质 _BaseColor / _Color | (1,1,1,1) | mat L308 / L310 |
| 自发光 _EmissiveColor / LDR | (0,0,0,1)；`_UseEmissiveIntensity=0`，`_EmissiveIntensity=1` | mat L320-L322, L293, L200 |
| Ramp 开关 | `_USERAMP=0`，`_UseRamp=0` | mat L286 / L295 |
| 混合 | `_SrcBlend=5`，`_DstBlend=1`（加色链路） | mat L257 / L197 |
| 粒子屏幕重叠对 | **0**（快照实测） | 快照报告 |
| 材质上的 HDR 色带色项 | `_WhiteColor=(2.4398,2.4398,2.4398)`；`_MidColor=(2.1038,1.0935,0.6285)`；`_LastColor=(0.7075,0.0845,0.1161)` | mat L341 / L332 / L327 |

### 5.2 数值核算

**(a) 链路产物（后处理之前）**

```
vertex RGB × texel core = (0.4013, 0.5422, 0.6698)
相对亮度 lum = 0.2126·0.4013 + 0.7152·0.5422 + 0.0722·0.6698 = 0.5214
8-bit 量化 = (102, 138, 171)
```
灰蓝色，三通道不等；8-bit 下到不了 255 白。

**(b) 假设过 ACES（Stephen Hill / Unity 拟合近似）**

公式：`ACES(x) = x·(2.51x+0.03) / (x·(2.43x+0.59)+0.14)`

| 通道 | 输入 | ACES 输出 |
|---|---|---|
| R | 0.4013 | 0.5419 |
| G | 0.5422 | 0.6422 |
| B | 0.6698 | 0.7052 |

输出亮度 0.6254。**判定**：ACES 是软膝压缩曲线，作用是压高光、压缩动态范围；它不会把 0.40–0.67 的中间调抬到 1.0，不会拉平 R/G/B 三通道，也不会把中间调裁成纯白。且参考链路根本没有激活任何 Tonemapping override，此 ACES 数值只是假设上界。

**(c) 假设 +10 EV 曝光**

- fixedExposure=10 EV → 倍增 `2^10 = 1024×`；先乘 1024 再过 ACES 得 (1.0323, 1.0325, 1.0326)，三通道饱和后裁到 ~1.0 白。
- 但这条 Exposure override 只挂在未加载的 demo 场景档案里，**批渲链路曝光为默认 1**，它不能解释参考帧白核。

**(d) Bloom 机理与贡献**

- 工程内**不存在**任何 Bloom override：无 threshold / intensity / scatter / tint 配置值；Renderer Features 为空。
- Bloom 的作用是把阈值以上像素的模糊副本向外扩散（光晕/泛光）；它不能把一个非白核心像素替换成平涂白色，不能把中间调通道抬到 1.0，也不能均衡通道色偏。
- **Bloom 对 #2 白核的贡献 = 0。**

### 5.3 bright>60 差值归因

| 量 | 值 |
|---|---|
| Unity 合成帧 bright>60（lum>60/255） | **0.0897** |
| 我方 bright>60 | 0.0073 |
| 绝对 gap | 0.0824 |
| 其中 bloom 贡献 | **0.0** |
| 其中 tonemap/exposure/调色贡献 | **0**（参考链路未运行这些后处理） |
| 剩余上游候选 | 材质 shader 内部色带/HDR 色项与核心混合、顶点色×贴图链、ColorOverLifetime alpha/color、11 个系统多层加色叠加、软粒子/alpha 渐变、8-bit Gamma 量化 |

### 5.4 参考帧实测（PIL 直采）

**合成帧 `1_speed_buff_loop_cam46`（8 帧）**：meanLum 0.0768；bright>60 0.0897；纯白 255 占比 0.00024。每帧最亮像素均为纯 (255,255,255)，坐标逐帧不同。

**逐系统 solo 层**：

| 系统 | meanLum | bright>60 | peak lum |
|---|---|---|---|
| CS_Trail_Wind_soft（#9） | 0.0237 | 0.0045 | 1.0000 |
| Desat_Ice_Shockwave_wide_add_Soft_1 | 0.0396 | 0.0074 | 0.3656 |
| FuzzAlpha | 0.0311 | 0.0000 | 0.1810 |
| Radial_Flare2_add（#2） | 0.0206 | 0.0001 | 1.0000 |
| Smoke_loop_flipbook_thingy_Clean_alpha_soft（#10） | 0.0253 | 0.0003 | 0.2790 |
| Wind_Blade_Pickbook_Add | 0.0260 | 0.0013 | 0.4098 |

- solo 各层 bright>60 合计 ≈ 0.0136，合成帧 0.0897；合成帧富余部分来自多层软渐变像素加色叠加后越过阈值，而不是白色核心。#2 自身 solo bright>60 仅 0.0001。

## 6. A/B 渲染：脚本就位，当前被占用编辑器阻塞

### 6.1 阻塞证据

- 交互式编辑器占用工程（`ProjectAlreadyOpenInAnotherInstance`）：PID **65480**，路径 `D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe`。
- 本轮**未**启动 batchmode，未使用占用期间的脏数据；阻塞状态已落盘 `docs/unity-probe/ab/ab-status.json`：

```json
{
  "status": "blocked",
  "reason": "editor occupied project (ProjectAlreadyOpenInAnotherInstance)",
  "pids": "65480",
  "solo": "Radial_Flare2_add",
  "frames": 8,
  "note": "待交互式编辑器释放工程后重跑本脚本；未执行任何 batchmode 渲染，无脏数据。"
}
```

### 6.2 已就位的脚本与钩子

| 角色 | 路径 |
|---|---|
| 导出器 A/B 钩子 | `Assets/Editor/BatchRenderVFX.cs`：`ApplyPostFx()` L1303-L1347；参数 `-postfx 0/1`、`-bloomIntensity`、`-bloomThreshold`、`-bloomScatter`、`-tonemap` |
| 渲染入口脚本 | `tools/unity-ref/ab-postfx-render.ps1` |
| 对比统计 | `tools/unity-ref/ab-postfx-compare.py` |
| 峰值扫描 | `tools/unity-ref/postfx-scan-peaks.py` |

### 6.3 待跑命令（编辑器释放后）

```powershell
pwsh -NoProfile -File tools/unity-ref/ab-postfx-render.ps1
```

预期产物：
- `docs/unity-probe/ab/postfx0/`：8 帧，参考帧条件（无后处理）；
- `docs/unity-probe/ab/postfx1/`：8 帧，运行时 Volume（Bloom + ACES + 中性 ColorAdjustments）；
- `docs/unity-probe/ab/postfx-ab.json`：逐帧 meanLum / bright>60 / white255 / peak 及差值（1 − 0）。

`-postfx 1` 分支的合成默认值（代码临时对象，参考链路无此档案）：

| 组件 | 参数 | 默认 |
|---|---|---|
| Bloom | intensity / threshold / scatter / tint | 1.0 / 0.85 / 0.7 / 白 |
| Tonemapping | mode | ACES（可 `-tonemap None/Neutral`；本构建枚举仅 None/Neutral/ACES） |
| ColorAdjustments | postExposure / contrast / saturation / hueShift / colorFilter | 0 / 0 / 0 / 0 / 白 |

### 6.4 batchmode 备注

改 `.cs` 后首轮 batchmode 可能只做编译/domain reload 而丢弃 `executeMethod`；若日志里没有 `[VFXRef] 完成` 记录，释放编辑器后把脚本重跑一次即可。A/B 结果尚未产出（`resultsAvailable = false`）。

## 7. 边界与未决项

- 本轮只核查后处理链路；**未**改 trails/axis 曲线导出那条线（沿既有探针继续）。
- #2 纯白核心的最终上游来源（shader 内部 `_WhiteColor`/色带混合、子像素加色叠加或贴图/alpha 链的其他环节）尚未闭环：后处理已排除，待 A/B 渲染与 shader 链（`docs/uberfxsg.hlsl`）逐项对照后定位。
- 若 A/B 显示 `-postfx 1` 相对 `-postfx 0` 不抬升核心峰值与 bright>60，则进一步坐实白核来自材质/粒子上游；若抬升明显，再按 URP 同参数在 three 侧补对应后处理。
- 机器可读证据：`docs/unity-probe/postfx.json`；既有链路真值：`docs/unity-probe/post-pipeline.json`、`color-chain.json`、`particle-snapshots/`。
