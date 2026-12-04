# ② gow 单粒强度 ×1.364 定位：`mat_GOW_Flare_Cross_Add` 运行时乘数实值

> 本轮只做 Unity 侧只读探针 + 既有存档帧对照：未改 `src/`、未改 effects/unity-api 数值、未 commit、未起 web dev server（未占 5275/5276/5277）。
> 探针工程：`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeBurstProbe.cs`（`RuntimeBurstProbe.Gow` 入口）。
> 原始数据：`docs/unity-probe/gow-material-probe.json`（材质/贴图/粒子色）、`docs/unity-probe/gow-sample-compare.json`（8 帧 × 25 点同坐标采样）；日志：`docs/unity-probe/logs/gow-material-probe.log`。

## 1. 一句话结论

**1.364（gow peak Unity ÷ 我方 O20 = 0.9492/0.6959）不落在任何内置材质端点乘数上**：色带端点（White/Mid/Last）本层休眠（`_USERAMP=0`）；软 alpha 在 solo 空背景帧内 fade=1、不参与衰减；顶点 RGB/alpha law 此前已测 ≈1.0018。残留缺口落在下游两项：**贴图 A 通道取值域/采样映射** 与 **加色叠加并发粒子数（含寿命内 sizeOL 衰减）**。

## 2. 探针口径

- 预fab：`Holy_Buff_Crystals_AoE.prefab`；目标材质：`mat_GOW_Flare_Cross_Add`（32 个同名 ParticleSystem 实例，1 份共享材质）。
- 材质枚举：shader 名、active/invalid keywords、全部 float/color/vector/texture 属性（`HasProperty` + `GetFloat/GetColor/GetVector/GetTexture`）。
- 贴图取值域：`_MainTex` 经 RenderTexture 复制可读，统计 RGBA min/max/mean、A>0.1 占比、4×5 共 20 点网格采样。
- 粒子色：8 帧 t=0.625…5.0，逐帧读存活数与当前色/起始色均值。
- 帧对照：Unity solo 帧 `docs/unity-ref/holy_buff_crystals_aoe_solo_cam46/mat_GOW_Flare_Cross_Add/` ↔ 我方存档 `tmp-holy_buff_crystals_aoe-ours16/solo/mat_GOW_Flare_Cross_Add/`；BG=(0.02,0.02,0.03) 容差 12，亮度 `0.2126R+0.7152G+0.0722B`。**我方帧为 O16 存档快照**，与历史 O20 快照 peak 口径不同，两套比值均在 §5 标注。

## 3. 材质运行时实值

### 3.1 Shader / 关键字 / 混合

| 项 | 实值 |
|---|---|
| shader | `Piloto Studio/UberFXSG` |
| active keywords | `_SURFACE_TYPE_TRANSPARENT`、`_USESOFTALPHA` |
| invalid keyword | `_DOUBLESIDED_ON`（未启用） |
| `_SrcBlend` | 5（SrcAlpha） |
| `_DstBlend` | 1（One）→ 加色：`dst + srcAlpha·srcRGB` |
| `_Blend` | 2；`_Surface` 1；`_AlphaClip` 0；`_ZWrite` 0；`_Cull` 0 |
| `_USEALPHAOVERRIDE` | 0（override 贴图通道休眠） |
| `_FRESNEL` | 0；`_Tint_Fresnel` 0 |
| `_Desaturate` | 0；`_DistortionIntensity` 0 |

### 3.2 色带端点（本层休眠）

| 属性 | 实值 | 门控 |
|---|---|---|
| `_USERAMP` | **0** | ramp 分支关闭，端点色不参与乘法 |
| `_WhiteColor` | (1, 0.8950, 0, 0) | 休眠 |
| `_MidColor` | (1, 0.4448, 0, 0) | 休眠 |
| `_LastColor` | (1, 0, 0, 0) | 休眠 |
| `_MiddlePointPos` / `_MiddlePointPos1` | 0.5 / 0.5 | 休眠 |

HLSL 依据（`docs/uberfxsg.hlsl` L954–958）：`#if defined(_USERAMP)` 才走色带插值；未定义时颜色 = 贴图 RGB × 顶点色 RGB，端点色不进入算式。

### 3.3 通道选择与软 alpha

| 属性 | 实值 | 说明 |
|---|---|---|
| `_MainTextureChannel` | (1, 1, 1, 0) | 贴图 RGB 全取 |
| `_MainAlphaChannel` | (0, 0, 0, 1) | alpha 取贴图 A 通道 |
| `_USESOFTALPHA` | 1（keyword 开） | 深度软粒子门控 |
| `_SoftFadeFactor` | 0.2 | 深度衰减偏置 |
| `_Alpha_Clip_Threshold` | 0.5 | clip 阈值（`_AlphaClip=0`，未启用 clip） |

**软 alpha 在 solo 帧的实际生效值**：HLSL SoftParticle 节点（L679–695）`fade = clamp((sceneDepth − eyeZ) / max(bias, 0), 0, 1)`。solo 空背景场景深度取远平面，`sceneDepth − eyeZ` 远大于 bias 0.2 → **fade = 1**。即软 alpha 律对 solo 参考帧亮度的贡献上限 ≈0；我方无 depth prepass 只在有遮挡几何的场景才分化，属架构限制，不是本层 solo 帧的缺失乘数。

### 3.4 贴图 `_MainTex`（Flare_Glint，128×128）取值域

| 项 | R | G | B | A |
|---|---:|---:|---:|---:|
| min | 0 | 0 | 0 | 0 |
| max | 1.0 | 1.0 | 1.0 | 1.0 |
| mean | 0.0466 | 0.0466 | 0.0466 | 0.0451 |

- 灰度贴图（R=G=B），RGBA 通道相关；`A>0.1` 像素占 **12.09%**，均值 A 0.0451——绝大部分 texel 接近全透明，亮部集中在少量核心 texel。
- 20 点网格采样中亮部格点 RGBA ≈0.58–0.60，其余格点 ≤0.012。

### 3.5 运行时粒子色（8 帧）

| 帧 | t (s) | 存活 | 当前色均值 (R,G,B,A) | 起始色均值 |
|---:|---:|---:|---|---|
| 0 | 0.625 | 8 | (0.0588, 0.3804, 1.0000, 0.8627) | 白 |
| 1 | 1.250 | 8 | (0.0392, 0.4392, 1.0000, 0.7020) | 白 |
| 2 | 1.875 | 32 | (0.0412, 0.4314, 1.0000, 0.6549) | 白 |
| 3 | 2.500 | 48 | (0.0431, 0.4281, 1.0000, 0.4216) | 白 |
| 4 | 3.125 | 48 | (0.0392, 0.4366, 1.0000, 0.4451) | 白 |
| 5 | 3.750 | 48 | (0.0373, 0.4464, 1.0000, 0.4575) | 白 |
| 6 | 4.375 | 48 | (0.0333, 0.4556, 1.0000, 0.4320) | 白 |
| 7 | 5.000 | 32 | (0.0431, 0.4275, 1.0000, 0.6069) | 白 |

当前色蓝渐变来自 colorOL（色键 t=0 `(0.078,0.324,1)` → t=1 `(0,0.555,1)`；alpha 键 0 → 0.526 升至 1 → 1 降回 0）；起始色白。顶点侧 law 此前已测比值 ≈1.0018，本轮运行时复核起始色白、色序一致。

## 4. 同坐标采样对照（8 帧，200 个双方重叠掩膜点）

### 4.1 逐帧掩膜统计

| 帧 | U 掩膜 | O 掩膜 | 重叠 | U maskMean | O maskMean | U peak | O peak |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 181 | 1549 | 42 | 0.1851 | 0.0824 | 0.8714 | 0.3640 |
| 1 | 845 | 5724 | 215 | 0.1720 | 0.0850 | 0.7224 | 0.4330 |
| 2 | 12674 | 18802 | 8153 | 0.2133 | 0.1034 | 1.0000 | 0.5780 |
| 3 | 2046 | 4815 | 721 | 0.2212 | 0.0807 | 1.0000 | 0.4185 |
| 4 | 2060 | 5582 | 376 | 0.2274 | 0.0803 | 1.0000 | 0.4347 |
| 5 | 2059 | 5882 | 349 | 0.2299 | 0.0801 | 1.0000 | 0.5141 |
| 6 | 1918 | 5495 | 556 | 0.2258 | 0.0791 | 1.0000 | 0.4602 |
| 7 | 1918 | 5640 | 530 | 0.2229 | 0.0797 | 1.0000 | 0.6447 |

- 本存档（O16）peak 比：Unity 最高 1.0000 / 我方最高 0.6447 ≈ **1.55**；maskMean 比逐帧 2.02–2.87。
- 历史 O20 存档口径：gow peak U/O = 0.9492/0.6959 = **1.3640**；maskMean U/O = 0.2122/0.0977 ≈ 2.172（`docs/replica-progress.md` §7.8.2）。两套快照构建版本不同，方向一致：**我方偏暗，峰值饱和不足**。
- 我方掩膜面积普遍大于 Unity（cover U 0.0028 / O 0.0041，1.46），但掩膜内更暗——覆盖偏多、强度偏低，不是单一亮度常数被压低能解释。

### 4.2 逐帧最亮重叠点（坐标 1024²；U/O 为归一化 RGB 与亮度）

| 帧 | x | y | U RGB | O RGB | U lum | O lum | lum 比 |
|---:|---:|---:|---|---|---:|---:|---:|
| 0 | 312 | 360 | (0.749, 0.749, 0.761) | (0.031, 0.043, 0.082) | 0.7499 | 0.0435 | 17.25 |
| 1 | 405 | 367 | (0.722, 0.722, 0.733) | (0.035, 0.086, 0.184) | 0.7224 | 0.0825 | 8.76 |
| 2 | 707 | 362 | (1.000, 1.000, 1.000) | (0.047, 0.278, 0.553) | 1.0000 | 0.2491 | 4.02 |
| 3 | 692 | 354 | (1.000, 1.000, 1.000) | (0.035, 0.153, 0.298) | 1.0000 | 0.1384 | 7.23 |
| 4 | 701 | 361 | (1.000, 1.000, 1.000) | (0.031, 0.043, 0.078) | 1.0000 | 0.0432 | 23.16 |
| 5 | 692 | 354 | (1.000, 1.000, 1.000) | (0.031, 0.043, 0.078) | 1.0000 | 0.0432 | 23.16 |
| 6 | 702 | 363 | (1.000, 1.000, 1.000) | (0.031, 0.071, 0.126) | 1.0000 | 0.0662 | 15.10 |
| 7 | 692 | 354 | (1.000, 1.000, 1.000) | (0.031, 0.047, 0.086) | 1.0000 | 0.0466 | 21.48 |

核心 texel Unity 侧近白/灰，我方同坐标偏暗蓝；比值随位置/帧波动大（4.0–23.2），**不符合某个固定材质常数乘数（常数乘数应比值近似恒定）**，进一步指向采样映射/叠加层数差异。全量 200 点见 `gow-sample-compare.json`。

## 5. 三项候选乘数裁决

| 候选 | 裁决 | 数字/HLSL 依据 |
|---|---|---|
| 色带端点（White/Mid/Last） | **排除** | `_USERAMP=0`；HLSL L954–958 非 ramp 分支，端点色不参与；材质存黄/橙/红但本层休眠。 |
| 软 alpha 律（SoftFadeFactor 0.2） | **排除为 solo 帧缺口主因** | keyword 开但空背景 `fade=1`（L679–695 深度差截断到 1）；对 solo 参考帧贡献上限 ≈0。有遮挡场景的分化属我方无 depth prepass 的架构限制。 |
| 贴图 A 取值域/采样映射 | **首要待核项** | alpha 取 tex A；A>0.1 仅 12.09%、A 均值 0.0451，亮部集中；我方覆盖偏多（1.46×）却偏暗，疑似 A 通道映射、归一化域或 mip/filter/UV 采样偏差。 |
| 加色叠加并发粒子数 | **次要待核项** | peak 为叠加峰值；Unity 存活 8→48 恒定段；我方运行时计数本轮未回读成功，峰值不足可能来自并发粒子数 / 寿命内 sizeOL 衰减。 |

## 6. 限制与后续项

- 我方帧为 O16 存档，未本轮重抓（不起 dev server）；1.364 为历史 O20 快照口径，§4.1 两套比值并列，不混算。
- 我方并发粒子数 parity 本轮未回读成功；叠加层数对 peak 的贡献需后续 headless 运行时探针定量。
- 贴图采样映射（mip/filter/flipbook UV、A 通道定义域）未在本轮 GPU 侧复算；本轮结论基于材质实值 + HLSL 链 + 同坐标帧采样。
- curse 类全 0 根因不在本层范围；StarDust 残留片元问题见 `replica-progress.md` §7.9.1。

## 7. 复跑命令与证据路径

### 7.1 复跑

```powershell
# 前置：确认无 D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile、无残留批处理 Tuanjie.exe
$unity='D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj='D:\unity-editor\projects\VFXRef'
& $unity -batchmode -quit -projectPath $proj -executeMethod RuntimeBurstProbe.Gow `
  -probeOut 'D:\sgames\fast-vfx\docs\unity-probe\gow-material-probe.json' `
  -logFile  'D:\sgames\fast-vfx\docs\unity-probe\logs\gow-material-probe.log'

# 帧对照采样（纯本地 Python，不起 dev server）
python docs/unity-probe/gow-sample-compare.py
```

### 7.2 证据

- 材质/贴图/粒子色：`docs/unity-probe/gow-material-probe.json`
- 200 点同坐标采样：`docs/unity-probe/gow-sample-compare.json`
- 运行日志：`docs/unity-probe/logs/gow-material-probe.log`
- 探针源码：`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeBurstProbe.cs`（`Gow()`）
- 帧对照存档：Unity `docs/unity-ref/holy_buff_crystals_aoe_solo_cam46/mat_GOW_Flare_Cross_Add/`；我方 `tmp-holy_buff_crystals_aoe-ours16/solo/mat_GOW_Flare_Cross_Add/`
- 上层背景：`docs/replica-progress.md` §7.8.2 / §7.9.2；`docs/uberfxsg.hlsl`（L679–695 软粒子、L954–958 ramp 分支、L1064–1102 颜色/alpha 装配）
