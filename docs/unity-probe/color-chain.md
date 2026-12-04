# Unity 材质颜色链标定（1_character_speed_buff_loop）

> 真值/标定文档，**不含渲染实现改动**。所有结论带 HLSL 行号或实测数字；机器可读版本见同目录 `color-chain.json`。
> 源码：`docs/uberfxsg.hlsl`（Piloto Studio/UberFXSG，passCount=5）；真值数据：`public/unity-presets/unity-api/1_character_speed_buff_loop.json`；探针脚本：`D:/unity-editor/projects/VFXRef/Assets/Editor/BatchRenderVFX.cs`。
> 工程前提（沿用 `post-pipeline.json` L143-155）：**Gamma Color Space、无后处理（无 tonemapping/bloom/exposure/分级）、ARGB32 8-bit RT**。

## 0. 一句话顺序图

```
粒子出生
 │  startColor(MinMaxGradient, mode=0 常数) × colorOverLifetime(年龄梯度, RGB 全白→只调 A)
 ▼
COLOR 顶点色  IN.VertexColor.xyzw ─────────────────────────────┐
                                                              │
DetailNoise(uv0 + DetailNoisePan·t) ── DistortionCh · Intensity ──► uv0 扰动
                                                              │
_MainTex ──UV = uv0 + 扰动 + MainTexPan·t（再经材质 ST scaleTranslate）
   │
   ├─ RGB: ChannelPicker(MainTex, _MainTextureChannel) → 去饱和(_Desaturate)
   │        → [色带 Last/Mid/White  remap 插值]  ← _USERAMP 开关（本批=0 旁路）
   │        → [Detail 乘色 / Detail 加色]        ← 本批通道掩码全 0，贡献 0
   │        → × VertexColor.rgb → × (uv0.b + 1) → [Fresnel 旁路]
   │
   └─ A:  AO 掩码(_AlphaOverride, uv0 + AO Pan·t, ChannelPickerAdd)
          × ChannelPickerAdd(MainTex, _MainAlphaChannel)
          × SoftParticle Fade(_SoftFadeFactor, _USESOFTALPHA)
          × Erosion 掩码(DetailNoise, _DetailDisolveChannel, smoothstep)
          × VertexColor.a
 ▼
RGB ×= 最终 alpha（片元内预乘，L1091-1092）
surface.BaseColor = RGB；surface.Alpha = alpha.x（L1101-1102）
 ▼
混合：SrcAlpha/One（加色）或 SrcAlpha/OneMinusSrcAlpha（透明）；管线级 Premultiply 关键字未启用
```

**RGB 从哪来**：`MainTex.RGB · 通道掩码` → 去饱和 →（色带，旁路）→（Detail 乘/加，旁路）→ `× 顶点RGB` → `×(uv0.b+1)` → `× 最终 alpha`。
**A 从哪来**：`AO 通道` × `MainAlpha 通道` × `软粒子 fade` × `Erosion 掩码` × `顶点 A`。

---

## 1. 逐段拆解（HLSL 行号 + api 字段）

### 1.1 顶点色来源

| 环节 | HLSL 行号 | 说明 / api 字段 |
|---|---|---|
| COLOR 属性 | L258 `Attributes.color : COLOR;` | 顶点色由 ParticleSystem 写入 |
| 结构中转 | L270 / L314 `Varyings.color` | — |
| 顶点直通 | L338 / L362 / L1170 `output.color = input.color` | 顶点着色器不改色 |
| 片元取 RGB | L959-960 `UseColorRamping.xyz × IN.VertexColor.xyz` | 顶点 RGB 进 RGB 链 |
| 片元取 A | L1085-1090 最终 `alpha × IN.VertexColor.a` | 顶点 A 进 alpha 链 |

**Unity 侧口径**：`startColor`（MinMaxGradient，本批 11 系统 `mode=0` 常数）出生时取值；`colorOverLifetime` 梯度按年龄取值；**顶点色 = startColor × colorOL**，由 Unity 写入 COLOR。
本批 11 系统 `colorOL.grad.c` 全部为 `[[1,1,1,0],[1,1,1,1]]`（RGB 全白）→ **顶点 RGB = startColor.rgb，colorOL 只调制 alpha**（alpha 键见 §2 表）。

> ⚠️ 运行时复核状态：本批**未**用 `ParticleSystem.GetParticles` / `ParticleSystem.Particle.GetCurrentColor` 对拍。探针 `BatchRenderVFX` 目前只序列化模块设置；自研 quarks `ColorOverLife.update`（`src/vendor/quarks/core/behaviors/ColorOverLife.ts` L19-23）公式为 `colorOL ×= startColor`，口径一致，但 `vColor` 是否逐粒子等于 Unity 顶点色仍待运行时探针验证。

### 1.2 `_MainTex` 采样：UV（tiling/offset/pan）+ 取色 + alpha 通道

| 环节 | HLSL 行号 | api 字段 |
|---|---|---|
| MainTex 结构 | L808 `UnityBuildTexture2DStruct(_MainTex)` | `mat.tex` |
| 基础 UV | L809 `IN.uv0` | — |
| DetailNoise 采样 UV | L822-829 `uv0 + _DetailNoisePanning · TimeParameters.x` | `mat.detailNoise.name`；`_DetailNoisePanning`（YAML） |
| 扰动通道/强度 | L835-838 `_DetailDistortionChannel` 经 `SG_ChannelPickerClamped`（L482-503，掩码相乘→clamp→RGBA 求和→标量）；L839-841 `× _DistortionIntensity` | YAML `_DetailDistortionChannel` 7/7 = `[1,0,0,0]`（R）；`_DistortionIntensity`：#7/#8=0.1，#10=0.03，#2/#3/#4/#9=0 |
| 扰动叠加 | L811-820 取 `uv1.xy`；L843 `uv1.xy + 扰动`；L844-848 `#if _USEUVOFFSET`（开：uv1+扰动；关：仅扰动）；L849-850 加回 `uv0.xy` | 关键字 `_USEUVOFFSET`（#8 Shockwave 在列） |
| 主图 pan | L851-853 `_MainTexturePanning × TimeParameters.x` | `mat.pan` |
| 图内 tiling/offset 节点 | L854-856 `TilingAndOffset(uv0+pan·t, float2(1,1), float2(0,0))` | 图内节点常数 1/1、0/0 |
| 材质 ST | 采样经 `GetTransformedUV(...)`；GRAD 路径 L1044 可见 `VGTiling × texture.scaleTranslate × ddxddyUV0` | `mat.st` / `mat.of`（材质 `_MainTex_ST` scale/offset，随 scaleTranslate 叠加） |
| RGB 采样 | L857 `SAMPLE_TEXTURE2D(_MainTex, ..., GetTransformedUV(...))` | — |
| RGB 取色 | L862 `_MainTextureChannel`；L863-865 `SG_ChannelPicker`（L536-561，逐分量乘掩码，**保留 RGBA 不分求和**） | `mat.c_MainTextureChannel` |
| 去饱和 | L866-870 `Unity_Saturation(texel, 1 - _Desaturate)` | YAML `_Desaturate=0`（7/7）→ 权重 1，保留原色 |
| Alpha 重采 | L1064-1065 同一 UV 重采 `_MainTex`；L1070 `_MainAlphaChannel`；L1071-1073 `SG_ChannelPickerAdd`（L702-721，掩码相乘→RGBA 求和→saturate→标量） | `mat.c_MainAlphaChannel` |

通道取值（api 真值）：

| 系统# | 材质 | `c_MainTextureChannel` | `c_MainAlphaChannel` |
|---|---|---|---|
| 2 | Radial_Flare2_add | `[1,1,1,0]` | `[0,0,0,1]`（A） |
| 3 | FuzzAlpha | `[1,1,1,0]` | `[0,0,0,1]`（A） |
| 4 | FuzzAlpha_Soft | `[1,1,1,0]` | `[0,0,0,1]`（A） |
| 7 | Wind_floor_chunk_add_Soft | `[1,1,1,0]` | `[1,0,0,0]`（R） |
| 8 | SpeedBuff_Radial_disk_add_Soft | `[1,1,1,0]` | `[1,0,0,0]`（R） |
| 9 | Wind_Stuff_something_idk_1_add_Soft 1 | `[1,1,1,0]` | `[1,0,0,0]`（R） |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | `[1,1,1,0]` | `[1,1,1,1]`（RGBA 求和） |

### 1.3 `_AlphaOverride`（UV0 + pan 采样，mask，R）

| 环节 | HLSL 行号 | api 字段 |
|---|---|---|
| 结构 | L1033 `UnityBuildTexture2DStruct(_AlphaOverride)` | `mat.alphaOverride.name` |
| AO pan | L1034 `_AlphaOverridePanning`；L1036 `pan × TimeParameters.x` | **`mat.alphaOverridePan`（本次新增探针字段）** |
| UV | L1039 `TilingAndOffset(uv0, 1,1, pan·t)`；L1042 / L1048 采样 | 用 `IN.uv0`，与 MainTex UV 无关 |
| 通道 | L1054-1057 `ChannelPickerAdd` | `mat.c_AlphaOverrideChannel`（7/7 = `[1,0,0,0]`，取 R） |
| 开关 | L1059-1063 `#if _USEALPHAOVERRIDE` 取掩码；否则常量 1 | 关键字 `_USEALPHAOVERRIDE` 仅 #7/#8/#9/#10 在列；#2/#3/#4 关键字关闭且贴图 null → AO 恒 1 |

### 1.4 三色带 `_WhiteColor/_MidColor/_LastColor` + `_USERAMP` + Gamma

| 环节 | HLSL 行号 | api 字段 |
|---|---|---|
| Last/Mid 取色（Gamma 转换） | L806 `IsGammaSpace()?LinearToSRGB(_LastColor):_LastColor`；L807 同 `_MidColor` | `mat.c_LastColor` / `mat.c_MidColor` |
| 中点 remap 权重 w2 | L871-883 `remap(clamp(S - _MiddlePointPos, 0,1), 0..(1-mid), 0..1)` | YAML `_MiddlePointPos` |
| 中点 remap 权重 w1 | L884-894 `S·(remap - _MiddlePointPos1)` 再 remap | YAML `_MiddlePointPos1` |
| 段内插值 | L896 `Lerp(Last, Mid, w2)`；L897 `IsGammaSpace()?LinearToSRGB(_WhiteColor):_WhiteColor`；L899 `Lerp(Mid, White, w1)`；L901 `Lerp(that1, that2, S)` | `mat.c_WhiteColor` |
| 打包 | L910-913 `_Combine_be27`（RGB=色带色，A=S） | — |
| **USERAMP 开关** | L954-958 `#if defined(_USERAMP)` 取色带结果；`#else` 取 Detail 加色结果 | `mat.userRamp` |

**本批实测**：7 个材质 `userRamp=0` 且启用关键字均不含 `_USERAMP` → **色带整体旁路**，L806/807/897 的 Gamma 转换与 L871-901 的插值在本批配置下是**死路径**；色带常量虽写在材质上但不参与出图。Gamma 转换只作用于这三个色带常量，**不作用于贴图与顶点色**。

### 1.5 soft fade / erosion / 顶点 alpha 乘序

| 序 | 环节 | HLSL 行号 | 开关 / 字段 |
|---|---|---|---|
| 1 | AO 掩码 × MainAlpha | L1075 `AO × MainAlphaPicker` | — |
| 2 | × Soft Particle Fade | L1077 `× SoftFade`；L1078-1082 `#if _USESOFTALPHA` 保留，否则丢弃 | `mat.f_SoftFadeFactor`；关键字 `_USESOFTALPHA` |
| 3 | × Erosion 掩码 | L1084；掩码 L999-1019 `DetailNoise × _DetailDisolveChannel`，`smoothstep(_Disolve_Fade_Range, uv0.w-1)`；L1020-1024 `#if _DISABLEEROSION` 置 1，否则用掩码 | YAML `_DetailDisolveChannel` / `_Disolve_Fade_Range` |
| 4 | × 顶点 A | L1089-1090 `× IN.VertexColor.a` | — |
| 5 | 输出 | L1102 `surface.Alpha = alpha.x` | — |

> 乘序为纯乘法，各因子可交换；soft fade 在 Unity 链里**只进 alpha**，位置在 erosion 之前。

### 1.6 最终 blend 与 premultiply（材质 YAML 真值 + 算术校验）

#### 1.6.1 片元内是否预乘 alpha（HLSL 复核）

- 通道选择器节点 L720：选中通道标量 `saturate(Σ通道)` 复制到 `.xxxx`；alpha 链 L1075（alphaOverride × MainAlpha 通道）→ L1077（软 fade）→ L1084（erosion）整链都是该标量的四分量复制向量。
- L1090：alpha 链 × 顶点 A（`vertexA.xxxx`）；L1092：`colorRGB × 该向量.xyz`；L1101 `surface.BaseColor`；L1102 `surface.Alpha = 同标量.x`。
- **结论：片元输出前 BaseColor RGB 已乘一次最终 α**（片元内预乘）；URP 片段返回的是分离的 BaseColor RGB 与 surface.Alpha。

#### 1.6.2 管线级 premultiply 关键字

- 4 个目标材质 `m_ValidKeywords` 均**不含** `_ALPHAPREMULTIPLY_ON`（关键字声明见 HLSL L11/L63）；URP 侧预乘混合未启用。`_AlphaPremultiplyOn` 浮点属性在材质中不存在。

#### 1.6.3 材质 YAML 真值表

混合指令（URP ShaderGraph/Lit 生成）：`Blend [_SrcBlend][_DstBlend], [_AlphaSrcBlend][_AlphaDstBlend]`。因子编码经 URP `BaseShaderGUI` 预设代码交叉确认（Additive 预设写 SrcAlpha/One；Alpha 预设写 SrcAlpha/OneMinusSrcAlpha）：**5 = SrcAlpha，1 = One，10 = OneMinusSrcAlpha**。

| 材质（.mat） | 系统 # | `_SrcBlend` (RGB) | `_DstBlend` (RGB) | `_AlphaSrcBlend` | `_AlphaDstBlend` | `_ZWrite` | 预设 (`_BlendMode`/`_Blend`) |
|---|---|---|---|---|---|---|---|
| Wind_floor_chunk_add_Soft | #7 Wind_Blade_Pickbook_Add | 5 (SrcAlpha) | 1 (One) | 1 (One) | 1 (One) | 0 | Additive (1 / 2) |
| Wind_Stuff_something_idk_1_add_Soft 1 | #9 CS_Trail_Wind_soft | 5 (SrcAlpha) | 1 (One) | 1 (One) | 1 (One) | 0 | Additive (1 / 2) |
| SpeedBuff_Radial_disk_add_Soft | #8 Desat_Ice_Shockwave_wide_add_Soft_1 | 5 (SrcAlpha) | 1 (One) | 1 (One) | 1 (One) | 0 | Additive (1 / 2) |
| FuzzAlpha | #3 FuzzAlpha | 5 (SrcAlpha) | 10 (OneMinusSrcAlpha) | 1 (One) | 10 (OneMinusSrcAlpha) | 0 | Alpha (0 / 0) |

> 备查：#2 Radial_Flare2_add、#4 FuzzAlpha_Soft、#10 Smoke_loop_flipbook… 与 #3 同组透明（5/10）；#7/#8/#9 与上表加色组一致。

#### 1.6.4 混合阶段是否再乘一次源 α

- URP/Blend 阶段**不会自动**把源 RGB 乘源 α；是否二次乘 α 只由 RGB Src 因子决定：
  - Src = **One**：`srcRGB × 1`，片元内那次 α 是唯一权重 → **α¹**。
  - Src = **SrcAlpha**：`srcRGB × srcAlpha`，片元内已乘 α 后混合再乘一次 → **α²**。
- 透明组 Dst=OneMinusSrcAlpha 只作用于背景衰减，不改变源侧 α 乘次。

#### 1.6.5 算术校验（#8 Shockwave solo，参考帧峰值）

输入（probe 真值）：peakLum = **0.3202**（cam46 solo `lum-cam46-all2.json` Desat_Ice_Shockwave… avg；旧自动取景 0.2636 仅旧口径）；顶点 colorMean = **[0.4510, 0.6706, 0.7529, 0.2314]**（t=0.5，n=1，`volume-compare.json`）；亮度权重 lum = 0.2126R + 0.7152G + 0.0722B。

- `lum(RGB) = 0.2126·0.4510 + 0.7152·0.6706 + 0.0722·0.7529 = 0.6301`。
- **α¹**（One/One，片元内预乘一次）：单粒 L = 0.6301 × 0.2314 = **0.1458**；到 0.3202 需重叠 N ≈ **2.20** 粒 → 落在允许的 1–4 粒内 ✓。
- **α²**（SrcAlpha/One，片元内 ×α 后混合再 ×α）：单粒 L = 0.6301 × 0.2314² = **0.0337**；到 0.3202 需 N ≈ **9.50** 粒 → 超出 1–4 粒 ✗。

**判定：参考帧峰值只能由 α¹ 解释；运行时源 RGB 的 α 权重只生效一次。**

#### 1.6.6 最终像素公式与配对结论

- **加色组（#7/#8/#9）实测口径（α¹）**：`dst' = srcRGB·α_inShader·1 + dst·1`，即片元内预乘 + 混合 Src=**One**/Dst=**One**。
- 材质 YAML 序列化的加色预设写的是 SrcAlpha/One（5/1）；若在片元已预乘的前提下再按 SrcAlpha 落地，源 RGB 会被乘两次 α（α²），与 0.3202 参考峰值不符。**既然 shader 已在片元内把 RGB 预乘，正确配对应为 One/One，而不是 SrcAlpha/One。**
- **透明组（#3）**：`dst' = srcRGB·α + dst·(1−α)`；alpha 通道 `dstA' = srcA·1 + dstA·(1−α)`。
- 遗留待核：YAML 预设因子（SrcAlpha）与参考帧实测指数（α¹）存在口径差；编译后 pass 实际 Src 因子需以运行时 GL/图形管线 blend 状态探针为准（本轮只读未取 GPU 状态）。

---

## 2. 逐层活跃开关表（11 system）

> 真值来自 api JSON；YAML 补充探针未导出的细节通道/中点。`—` 表示空材质回退（探针在 L150-152 补默认 URP 粒子材质，见 `1_speed_buff_loop_report.md` §5b）。

| # | system | active / ren | startColor RGB(A) | colorOL α 键 [t,a] | 材质 | MainRgb / MainA 通道 | 色带(userRamp) | blend | pan (Main/AO) | softFade | AO 贴图 / 通道 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1) Character Speed Buff Loop | true / true | 1,1,1 (1.00) | [1,0]→[1,1] | 空材质回退 | — | — | — | — | — | — |
| 1 | DefaultHDParticleMaterial | true / true | 1,1,1 (1.00) | [1,0]→[1,1] | 空材质回退 | — | — | — | — | — | — |
| 2 | Radial_Flare2_add | true / true | 0.401,0.542,0.670 (1.00) | [0,0]→[1,0.26]→[1,0.73]→[0,1] | Radial_Flare2_add | RGB all / A | 旁路(0)；White 2.440,2.440,2.440, Mid 2.104,1.093,0.629, Last 0.708,0.085,0.116 | 5/1 加色 | pan [0,0] / aoPan [0,0] | 0.33 | 未绑定(null) / R |
| 3 | FuzzAlpha | true / true | 0.380,0.486,0.565 (0.18) | [0,0]→[1,0.08]→[1,0.86]→[0,1] | FuzzAlpha | RGB all / A | 旁路(0)；White 1.000,0.895,0.000, Mid 1.000,0.445,0.000, Last 1.000,0.000,0.000 | 5/10 透明 | [0,0] / [0,0] | 0 | 未绑定(null) / R |
| 4 | FuzzAlpha_Soft | true / true | 0.382,0.485,0.566 (0.18) | 同 #3 | FuzzAlpha_Soft | RGB all / A | 旁路(0)；White 1.000,0.895,0.000, Mid 1.000,0.445,0.000, Last 1.000,0.000,0.000 | 5/10 透明 | [0,0] / [0,0] | 1 | 未绑定(null) / R |
| 5 | 1 | true / **false** | 1,1,1 (1.00) | [1,0]→[1,1] | 空材质回退（renderer 关闭） | — | — | — | — | — | — |
| 6 | DefaultHDParticleMaterial | true / true | 1,1,1 (1.00) | [1,0]→[1,1] | 空材质回退 | — | — | — | — | — | — |
| 7 | Wind_Blade_Pickbook_Add | true / true | 0.150,0.386,0.462 (0.92) | [0,0]→[1,0.19]→[1,0.69]→[0,1] | Wind_floor_chunk_add_Soft | RGB all / R | 旁路(0)；White 1.000,1.000,1.000, Mid 29.168,29.168,29.168, Last 5.481,5.481,5.481 | 5/1 加色 | pan [-1.5,0] / aoPan [0,0] | 3 | Gradient_Quad02 / R |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | true / true | 0.452,0.671,0.755 (0.47) | [0,0]→[1,0.47]→[0,1] | SpeedBuff_Radial_disk_add_Soft | RGB all / R | 旁路(0)；White 1.000,1.000,1.000, Mid 29.168,29.168,29.168, Last 5.481,5.481,5.481 | 5/1 加色 | pan [0,2] / aoPan [0,0] | 3 | Gradient8.1 / R |
| 9 | CS_Trail_Wind_soft | true / true | 0.373,0.495,0.632 (1.00) | [0,0]→[1,0.04]→[0.9,0.72]→[0,1] | Wind_Stuff_something_idk_1_add_Soft 1 | RGB all / R | 旁路(0)；White 1.000,1.000,1.000, Mid 29.168,29.168,29.168, Last 5.481,5.481,5.481 | 5/1 加色 | pan [-0.5,0] / aoPan [0,0] | 3 | Gradient_Quad02_nomipmap / R |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | true / true | 0.538,0.577,0.585 (0.06) | [0,0]→[1,0.44]→[0,1] | Smoke_loop_flipbook_thingy_Clean_alpha_soft | RGB all / RGBA 求和 | 旁路(0)；White 1.000,0.895,0.000, Mid 1.000,0.445,0.000, Last 1.000,0.000,0.000 | 5/10 透明 | [0,0] / [0,0] | 0.297 | Smoke_loop_thingy_alpha2025-05-30 / R |

**生效步骤归纳**：
- 7 个有材质系统：顶点色 → MainTex 通道取色 → AO 掩码 → MainAlpha 通道 →（软粒子/erosion 按关键字）→ 顶点 A；色带、Detail 乘/加、Fresnel 均旁路。
- #0/#1/#6 空材质回退为默认 URP 粒子材质；#5 rendererEnabled=false 不渲染。
- 本批 `_Desaturate=0`、`_DetailMultiplyChannel=0`、`_DetailAdditiveChannel=0`、`_Tint_Fresnel=0`（7/7，YAML 实测）。

### 2.1 我方实现缺失 / 顺序错误（对照 HLSL）

| # | Unity 步骤 | HLSL | 我方现状 | 状态判定 |
|---|---|---|---|---|
| 1 | 三色带 Last/Mid/White + 中点 remap | L871-901 | 未实现（bridge L519-523 仅 useramp 时做 1/lum 折返） | **待用死路径**：本批 `_USERAMP=0`，Unity 侧同样旁路，当前不造成亮度差 |
| 2 | 色带常量 Gamma LinearToSRGB | L806-807, L897 | `uGammaSpace` 仅作口径门控，无转换算术 | 同上，死路径 |
| 3 | Detail 乘色 / 加色 RGB | L914-953 | 未接 | 本批通道掩码全 0，Unity 侧贡献 0；死路径 |
| 4 | `uv0.b+1` RGB 乘子 | L967-970 | 未实现 | 仅 RGB 亮度乘子，**不影响几何/bbox**（§6.4 已排除为尺寸差原因）；粒子 `uv0.b` 取值仍待运行时确认 |
| 5 | 软粒子 fade 作用域/位置 | L1077, L1078-1082 | `soft_fragment.glsl.ts` L19 在片元输出后整幅 `gl_FragColor ×= fade`（RGB、A 一起乘）；Unity 只把 fade 乘进 alpha，且在 erosion 前 | **作用域不一致**：加色预乘后 RGB 被二次压暗 |
| 6 | alpha 乘序 | L1075→L1077→L1084→L1090 | `vColor.a → MainA → AO → 边缘羽化 → dissolve → uAlpha` | 纯乘法可交换、数值等价；但我方多出自定义贴片边缘羽化（`tile_fragment.glsl.ts` L50-62），Unity 链无此步 |
| 7 | 顶点色运行时复核 | L960, L1090 | 已用 GetParticles/GetCurrentColor 对拍（§6.5）：#7/#8/#9 RGB 一致；#2/#3/#4/#10 RGB 偏低待查 | 部分关闭，RGB 衰减点待定位 |
| 8 | DetailNoise UV 扰动进 MainTex | L822-849 | `UBERFX_DISTORT` 分支存在；本批是否对 Shockwave/CS/Wind 三层启用需在 preset/bridge 侧核对 | 待核对，未改代码 |
| 9 | 材质 `_MainTex_ST` 映射到采样 repeat | `GetTransformedUV`/scaleTranslate | bridge L577-589 用 `render.uvScale/uvOffset`；`mat.st/of` 是否上卷到 render 层待核对 | 待核对（Smoke `st=[5,5]`、Shockwave `st=[1,0.1]`） |

---

## 3. 逐层亮度贡献（8 帧实测）

口径同 `tools/qa-lum.py`：`lum=0.2126R+0.7152G+0.0722B`（0~255）；`meanLum=均值/255`；`brightFrac=lum>60 占比`；`coverFrac=lum>bg+12`（bg=2% 分位）；`bbox`=亮部/可见像素包围盒面积占画幅；`peakLum`=最大亮度；`p99Lum`=99 分位。

### 3.0 参考相机口径（cam46 同机位为当前基准；旧自动取景仅旧口径）

**根因**：旧 Unity 参考帧由探针 `FrameFromParticles` **自动取景**（fov 40，方向 `(0.42,0.26,1)` 归一化，`dist=radius/tan(fov/2)·0.92`，逐帧按粒子包围盒拉近距离），与我方 apply-api 的固定机位不一致；旧参考的 cover/bbox 被近距离放大，不能直接和我方截图比体量。本轮已用固定机位重渲一套 **cam46** 参考作为逐层对照基准。

| 项 | 我方 apply-api（`character_speed_buff_loop.vfx.json` / `engine.ts`） | Unity 探针 cam46（本轮） | 旧 Unity 自动取景（仅旧口径） |
|---|---|---|---|
| position | `[0, 2.2, 6.2]` | `[0, 2.2, 6.2]`（`-vfxCam`） | 逐帧 `center + dir·dist` |
| target | `[0, 1, 0]` | `[0, 1, 0]`（`-vfxTarget`） | `center`（粒子质心） |
| fov | 46 | 46（`-vfxFov`） | 40 |
| near / far | near 0.05 / far **500**（engine.ts L122） | near **0.05** / far **400**（探针 L241-242） | near/far 随 dist 动态（L924-925） |
| clearFlags / bg | SolidColor，`doc.bg=#08090f` | SolidColor，`(0.02, 0.02, 0.03)`（探针 L238-239） | 同探针 bg |
| 输出 RT | — | ARGB32，AA×4，1024² | 同 |

- 机位/朝向/fov/near 两侧一致；**far 500 vs 400** 在本特效尺度（粒子半径 <3）无可见影响；bg 底色略有差（#08090f ≈ 0.031/0.035/0.059 vs 探针 0.02/0.02/0.03），cover 阈值按各帧 2% 分位自适应，底色差主要进 meanLum 基线。
- **新目录（当前基准）**：全幅 `docs/unity-ref/1_speed_buff_loop_cam46/`；solo `docs/unity-ref/1_speed_buff_loop_solo_cam46/<system>/`。
- **旧目录（仅旧口径，自动取景，勿再用于体量对照）**：`docs/unity-ref/1_speed_buff_loop/`、`docs/unity-ref/1_speed_buff_loop_solo/`。

### 3.1 有 solo 帧的 6 层（cam46 固定机位，8 帧均值，1024²）

口径同 `tools/qa-lum.py`：`lum=0.2126R+0.7152G+0.0722B`（0~255）；`meanLum=帧内均值/255`；`coverFrac=lum>bg+12`（bg=2% 分位）；`maskMean=可见像素上亮度均值/255`；`bboxW×H`=可见像素包围盒归一化画幅宽×高；`peakLum`=最大亮度；`brightFrac>60`=高亮像素占比。

| 系统# | solo 目录（cam46） | meanLum | mean/全幅 | coverFrac | cover/全幅 | maskMean | brightFrac>60 | bboxW×H(可见) | peakLum |
|---|---|---|---|---|---|---|---|---|---|
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 0.0253 | 32.9% | 0.0408 | 14.8% | 0.1201 | 0.0003 | 0.264×0.263 | 0.2218 |
| 2 | Radial_Flare2_add | 0.0206 | 26.8% | 0.0002 | 0.07% | 0.5597 | 0.0002 | 0.394×0.473 | 1.0000 |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | **0.0396** | **51.6%** | **0.1527** | **55.4%** | 0.1224 | 0.0074 | 0.593×0.519 | 0.3202 |
| 3 | FuzzAlpha | 0.0311 | 40.5% | 0.0773 | 28.1% | 0.1035 | 0.0000 | 0.534×0.185 | 0.1810 |
| 7 | Wind_Blade_Pickbook_Add | 0.0260 | 33.9% | 0.0424 | 15.4% | 0.1132 | 0.0012 | 0.390×0.377 | 0.3618 |
| 9 | CS_Trail_Wind_soft | 0.0237 | 30.9% | 0.0171 | 6.2% | 0.1935 | 0.0045 | 0.274×0.309 | 0.9851 |
| — | **全幅参考** `1_speed_buff_loop_cam46` | **0.0768** | — | **0.2755** | — | 0.2071 | **0.0897** | 0.599×0.604 | 1.0000 |

- 6 层 solo `meanLum` 合计 0.1663 > 全幅 0.0768：单层在黑底上测，全幅经透明/加色混合叠加互相压暗，**不做线性相加**；"mean/全幅"、"cover/全幅" 仅作单层归因指示，份额之和可超 100%（cover 是宽足迹并集，重叠重复计数）。
- **按平均亮度**：Shockwave(#8) 0.0396 > FuzzAlpha(#3) 0.0311 > Wind_Blade(#7) 0.0260 > Smoke(#10) 0.0253 > CS_Trail(#9) 0.0237 > Radial(#2) 0.0206。
- **按可见覆盖**：Shockwave(#8) 0.153 > FuzzAlpha(#3) 0.077 > Wind_Blade(#7) 0.042 > Smoke(#10) 0.041 > CS(#9) 0.017 > Radial(#2) 0.0002。
- **按 >60 高亮像素**：Shockwave(#8) 0.0074 最高，CS_Trail(#9) 0.0045 次之；#3/#10 无 >60 像素。
- ⚠️ 未取 solo 的系统：#4 FuzzAlpha_Soft（#3 的 soft 孪生，burst 1 粒 size 3，见 §6.1 与 §6.3）；#5 rendererEnabled=false 惰性；#0/#1/#6 为空壳（无材质/无有效发射，见 §6.1）。全幅 0.0768 / brightFrac 0.0897 仍含 #4 与上述空壳回退，**#4 宽幅 fuzz 覆盖尚未实测拆分**。

#### 3.1.1 旧自动取景 → cam46 机位差异对照（全幅 + 六层，新/旧比值）

| # | 层 | meanLum 旧→新 | coverFrac 旧→新 | maskMean 旧→新 | peak 旧→新 | bboxW 旧→新 | bboxH 旧→新 |
|---|---|---|---|---|---|---|---|
| — | 全幅 | 0.1781→0.0768（**0.43×**） | 0.7650→0.2755（**0.36×**） | 0.2172→0.2071（0.95×） | 1.000→1.000（1.00×） | 0.964→0.599（0.62×） | 0.991→0.604（0.61×） |
| 10 | Smoke | 0.0372→0.0253（0.68×） | 0.1510→0.0408（0.27×） | 0.1137→0.1201（1.06×） | 0.211→0.222（1.05×） | 0.520→0.264（0.51×） | 0.492→0.263（0.54×） |
| 2 | Radial | 0.0207→0.0206（1.00×） | 0.0005→0.0002（0.40×） | 0.5348→0.5597（1.05×） | 1.000→1.000（1.00×） | 0.667→0.394（0.59×） | 0.654→0.473（0.72×） |
| 8 | Shockwave | 0.0705→0.0396（0.56×） | 0.4140→0.1527（0.37×） | 0.1236→0.1224（0.99×） | 0.264→0.320（1.21×） | 0.984→0.593（0.60×） | 0.692→0.519（0.75×） |
| 3 | FuzzAlpha | 0.0590→0.0311（0.53×） | 0.3492→0.0773（0.22×） | 0.1049→0.1035（0.99×） | 0.181→0.181（1.00×） | 1.000→0.534（0.53×） | 0.385→0.185（0.48×） |
| 7 | Wind_Blade | 0.0462→0.0260（0.56×） | 0.2159→0.0424（0.20×） | 0.1060→0.1132（1.07×） | 0.333→0.362（1.09×） | 0.969→0.390（0.40×） | 0.584→0.377（0.65×） |
| 9 | CS_Trail | 0.0335→0.0237（0.71×） | 0.0612→0.0171（0.28×） | 0.2105→0.1935（0.92×） | 0.971→0.985（1.01×） | 0.798→0.274（0.34×） | 0.402→0.309（0.77×） |

- **机位效应分解**：固定机位后，足迹类指标 coverFrac 降到旧值 0.20–0.40×、bbox 降到 0.34–0.75×；而可见像素上的平均亮度 `maskMean`（0.92–1.07×）与峰值 `peak`（1.00–1.21×）基本不变。即旧自动取景主要把粒子**拉近放大铺满画幅**（足迹虚高），并未改变片元本身亮度；此前"我方 bbox/cover 只有 Unity 0.6–0.7"的判断，有相当部分是机位差造成的口径差。
- 全幅 meanLum 0.1781→0.0768（0.43×）；我方 final3 全幅同口径（mask-ui）meanLum 0.0432、coverFrac 0.0176，对 cam46 Unity 0.0838 / 0.310（masked）；未 masked 前提值我方 0.0646 对 cam46 0.0768 ≈ 0.84×。

### 3.2 #10 Smoke 与 #2 Radial solo 明细（cam46 固定机位）

- solo 路径（8 帧 1024² RGBA，`BatchRenderVFX -vfxSolo -vfxCam 0,2.2,6.2 -vfxTarget 0,1,0 -vfxFov 46`，其余层同样本时刻）：
  - #10：`docs/unity-ref/1_speed_buff_loop_solo_cam46/Smoke_loop_flipbook_thingy_Clean_alpha_soft/Smoke_loop_flipbook_thingy_Clean_alpha_soft_00..07.png`
  - #2：`docs/unity-ref/1_speed_buff_loop_solo_cam46/Radial_Flare2_add/Radial_Flare2_add_00..07.png`
  - 旧自动取景帧（仅旧口径）：`docs/unity-ref/1_speed_buff_loop_solo/<system>/`，数字见 §3.1.1 对照。

#### 3.2.1 逐帧统计（cam46，8 帧）

**#10 Smoke**（软灰云，居中）

| 帧 | meanLum | coverFrac | maskMean | peak | bboxW×H |
|---|---|---|---|---|---|
| 00 | 0.0245 | 0.0284 | 0.1351 | 0.2361 | 0.198×0.226 |
| 01 | 0.0248 | 0.0369 | 0.1150 | 0.2048 | 0.248×0.287 |
| 02 | 0.0249 | 0.0367 | 0.1201 | 0.2244 | 0.261×0.238 |
| 03 | 0.0244 | 0.0401 | 0.0955 | 0.1770 | 0.243×0.272 |
| 04 | 0.0263 | 0.0568 | 0.1065 | 0.1891 | 0.285×0.329 |
| 05 | 0.0258 | 0.0438 | 0.1251 | 0.2398 | 0.303×0.262 |
| 06 | 0.0250 | 0.0312 | 0.1467 | 0.2790 | 0.238×0.227 |
| 07 | 0.0263 | 0.0525 | 0.1169 | 0.2244 | 0.332×0.267 |

**#2 Radial**（零星亮划痕/散粒）

| 帧 | meanLum | coverFrac | maskMean | peak | bboxW×H |
|---|---|---|---|---|---|
| 00 | 0.0206 | 0.0002 | 0.6070 | 1.0000 | 0.322×0.393 |
| 01 | 0.0206 | 0.0002 | 0.5492 | 1.0000 | 0.359×0.490 |
| 02 | 0.0206 | 0.0002 | 0.5654 | 1.0000 | 0.417×0.432 |
| 03 | 0.0206 | 0.0002 | 0.5490 | 1.0000 | 0.363×0.411 |
| 04 | 0.0206 | 0.0002 | 0.5517 | 1.0000 | 0.463×0.447 |
| 05 | 0.0206 | 0.0002 | 0.5620 | 1.0000 | 0.479×0.494 |
| 06 | 0.0206 | 0.0002 | 0.5518 | 1.0000 | 0.377×0.552 |
| 07 | 0.0206 | 0.0002 | 0.5412 | 1.0000 | 0.370×0.567 |

#### 3.2.2 #10 Smoke 材质真值（`Materials/Ice/Smoke_loop_flipbook_thingy_Clean_alpha_soft.mat`，Shader `Piloto Studio/UberFXSG`）

| 项 | 真值 |
|---|---|
| RGB blend | `_SrcBlend=5`(SrcAlpha) / `_DstBlend=10`(OneMinusSrcAlpha)，透明混合 |
| Alpha blend | `_AlphaSrcBlend=1`(One) / `_AlphaDstBlend=10`(OneMinusSrcAlpha) |
| `_ZWrite` | 0；无 `_ALPHAPREMULTIPLY_ON` / `_AlphaPremultiplyOn` 关键字（未启用管线级 premultiply） |
| Keywords | `_SURFACE_TYPE_TRANSPARENT`, `_USEALPHAOVERRIDE`, `_USESOFTALPHA` |
| `_MainTex` | Tx_Noise_18（guid d50a21db…，**512×512**），ST scale **5,5** / offset 0,0；`_MainTexturePanning=[0,0]` |
| `_AlphaOverride` | Smoke_loop_thingy_alpha2025-05-30（guid b6a1c613…，**4096×4096**），ST 1,1；`_AlphaOverridePanning=[0,0]`；通道 R |
| `_DetailNoise` | Tx_Noise_12（guid 25d16a8d…，512×512），ST 5,5；`_DetailNoisePanning=[0.04,0.04]` |
| 通道 | `c_MainTextureChannel=[1,1,1,0]`，`c_MainAlphaChannel=[1,1,1,1]`，`c_AlphaOverrideChannel=[1,0,0,0]` |
| flipbook / UV 动画 | `_FlipbooksColumsRows=[1,1]`（**1×1，非 4×4 图集**）；prefab 无 TextureSheetAnimation 模块；`_USEUVOFFSET=0`；MainTex/AlphaOverride 均无 pan。命名里的 "flipbook" 仅为素材名 |
| 其他 | `_SoftFadeFactor=0.297`，`_DistortionIntensity=0.03`，`_USERAMP=0` |

#### 3.2.3 #2 Radial 材质真值（`Materials/Shock/Radial_Flare2_add.mat`，同 Shader）

| 项 | 真值 |
|---|---|
| RGB blend | `_SrcBlend=5`(SrcAlpha) / `_DstBlend=1`(One)，加色混合 |
| Alpha blend | `_AlphaSrcBlend=1`(One) / `_AlphaDstBlend=1`(One) |
| `_ZWrite` | 0；无 premultiply 关键字 |
| Keywords | `_SURFACE_TYPE_TRANSPARENT`（无 `_USEALPHAOVERRIDE` / `_USESOFTALPHA`） |
| `_MainTex` | flare1_flare2（guid 7ea8c495…，**2048×2048**），ST 1,1；`_MainTexturePanning=[0,0]` |
| `_AlphaOverride` | null（无 AO 贴图） |
| 通道 | `c_MainTextureChannel=[1,1,1,0]`，`c_MainAlphaChannel=[0,0,0,1]`（取 A 通道），`c_AlphaOverrideChannel=[1,0,0,0]` |
| 色带 | White 2.440 / Mid (2.104,1.093,0.629) / Last (0.708,0.085,0.116)；`_USERAMP=0` 旁路；`_SoftFadeFactor=0.33` |

#### 3.2.4 全幅灰雾归因结论

- **#10 Smoke 是唯一的低对比中性灰雾层**（cam46 maskMean 0.120、peak 0.222，无 >60 像素），居中世界坐标 [0,1,0]，solo meanLum 0.0253（占 cam46 全幅 **32.9%**）、cover 0.0408（占全幅覆盖 **14.8%**）；单层只覆盖 ~4% 画幅，**不是铺满全幅 27.6% 覆盖的唯一来源**。
- **全幅宽幅覆盖是四层柔光并集**（cam46）：#8 Shockwave cover 0.153 + #3 FuzzAlpha 0.077 + #7 Wind_Blade 0.042 + #10 Smoke 0.041；未测的 #4 FuzzAlpha_Soft（#3 的 soft 孪生，burst 1 粒、startSize 3、透明混合 5/10）还会再摊一部分 fuzz 覆盖。
- **#2 Radial 不贡献雾面**：cover 0.0002（全幅覆盖的 0.07%），仅为零星亮划痕/散粒（peak 1.0、maskMean 0.560），定位是加色高光点缀，不是灰雾层。
- **#10 铺开靠什么（我方复刻关键字段）**：
  - 发射/定位：rate **15/s**，life **0.5–1**（随机），startSpeed 0，shape **Sphere r0.5** scale[1,1,1]，无 burst，simSpace Local，系统原点世界 [0,1,0]。
  - 尺寸：startSize **1.5** 标量（size3D=false，三轴共享同一随机值）；sizeOL **0.4514→1**（smooth 2→0）；render **Billboard** View 对齐；`lengthScale=1.5` 在 Billboard 下惰性（仅 Stretch 模式生效），不参与铺幅；`velocityScale=0`。
  - 颜色/alpha：startColor RGB(0.538,0.577,0.585) **α 0.0627**；colorOL RGB 恒白，α 钟形 **0 → 0.998@t0.443 → 0**。
  - 扩散：velocityOL 开，space Local；x/y/z 直接线速度 0；**radial 随机 0.5~1** 向外；speedModifier **1→0.0278**；orbital/orbitalOffset 全 0（无轨道自转）。
  - 粒子实测（§6.2.2）：n 2→7→12，size 1.016→1.209→1.380，posSize [0.061,0.247,0.256]→[0.537,0.801,0.663]→[0.909,0.801,0.859]，径向向外铺开后 Y/Z ~0.8 饱和。
  - 片元形态：MainTex 512² 噪声 ST 5,5 平铺 + 4096² AO 贴图 R 通道定形，DetailNoise 512² ST 5,5 pan 0.04,0.04 扰动；透明 SrcAlpha/OneMinusSrcAlpha，软 alpha 软化 `_SoftFadeFactor=0.297`。**无 soft-particle 深度软化关键字**（`_USESOFTALPHA` 为边缘 alpha 软化，非相机深度 soft particle）。

---

## 4. Shockwave 标定（Unity cam46 solo vs 我方 final3 solo）

对象：`Desat_Ice_Shockwave_wide_add_Soft_1`（#8）。
- Unity（cam46 固定机位，当前基准）：`docs/unity-ref/1_speed_buff_loop_solo_cam46/Desat_Ice_Shockwave_wide_add_Soft_1/`（8 帧 1024² RGBA）
- 我方：`docs/sq-csb-sem-solo-final3-Desat_Ice_Shockwave_wide_add_Soft_1/`（8 帧，RGB 合成图，相机即 doc.camera [0,2.2,6.2] fov46，与 cam46 同机位）
- 两侧同口径剔除顶部 55px / 底部 60px Web UI 条后统计。
- 旧自动取景 Unity solo（`docs/unity-ref/1_speed_buff_loop_solo/…`）数字仅旧口径，见 §3.1.1，不再用于对照。

### 4.1 同帧指标（8 帧均值，masked，cam46 机位）

| 指标 | Unity cam46 solo | 我方 final3 | 比值 / 说明 |
|---|---|---|---|
| meanLum | 0.0420 | 0.0368 | 我方 0.88× |
| brightFrac>60 | 0.0083 | 0.0001 | 我方约 1/83 |
| coverFrac（bg+12 可见覆盖） | 0.1719 | 0.0002 | **我方约 1/860** |
| coverBbox W × H | 0.5925 × 0.5193 | 0.0830 × 0.0146 | 可见足迹大幅缩小 |
| rmax（可见像素最大归一化半径） | 0.3183 | 0.6582 | 我方 rmax 来自零星离群点，非主体 |
| peakLum | 0.3202 | 0.8183 | 我方零星高亮离群点 |
| p99Lum（主体亮度） | 0.2206 | 0.0456 | 主体暗约 4.8× |
| alphaCover / alphaMean | 1.000 / 1.000 | null（RGB 图无 alpha） | 见下方说明 |

**alpha 覆盖面积说明**：Unity RT 为 ARGB32 不透明读回，`alphaCover=1 / alphaMean=1`，粒子真实 alpha 未保留到 PNG；我方输出为 RGB 合成图无 alpha 通道。alpha 覆盖面积以亮度可见覆盖 `coverFrac` 代理。

**旧口径对照（自动取景，仅存档）**：旧 Unity solo meanLum 0.0731、coverFrac 0.4386、coverBbox 0.9835×0.6383、rmax 0.6635、peak 0.2490、p99 0.2142；其足迹被自动取景拉近放大，rmax 与我方 0.6582 "一致" 的结论是机位假象，cam46 同机位下 Unity rmax 仅 0.3183。

### 4.2 低阈值几何足迹（bg+3，前 4 帧）

> 旧口径（自动取景）存档：Unity ≈1.00 × 0.68~0.81（质心 [0.30,0.40]）；我方 0.67~0.69 × 0.53~0.55（质心 [0.48,0.65]）。cam46 同机位低阈值足迹待补测。

### 4.3 结论：主因仍是 alpha/亮度衰减；几何半径结论按 cam46 修正

- **主体被 alpha/强度链压垮**：同机位可见覆盖 `coverFrac` 0.0002 vs 0.1719（约 1/860）；`p99Lum` 0.0456 vs 0.2206（暗约 4.8×）；`brightFrac` 0.0001 vs 0.0083。meanLum 0.88× 是因为我方零星离群高亮点抬高了帧均值，主体 p99 仍暗 4.8×。
- **几何半径修正**：cam46 下 Unity `rmax` 0.318，我方 0.658 由零星离群点撑出，不代表主体铺开；主体 coverBbox 0.083×0.015 vs Unity 0.593×0.519，足迹仍严重偏小。
- **次要问题**：高度足迹偏短、质心偏下；另有零星高亮离群点（peak 0.818 vs Unity 0.320），与主体偏暗并存，疑似个别像素未走 alpha 链。
- **排查方向**（标定结论，不改实现）：顶点 A / AO R 通道 / MainAlpha R 通道 / 软粒子 fade 的乘积是否把主体 alpha 压到接近 0；优先用运行时探针核对 Shockwave 粒子 `GetCurrentColor().a` 与 AO/MainAlpha 贴图在 UV 下的实测值。

---

## 5. 探针 `_AlphaOverridePanning` 标定结果

- **脚本改动**：`BatchRenderVFX.cs` 在 `_MainTexturePanning`（L484-488）之后新增 `_AlphaOverridePanning` 导出（L489-494），字段名 `alphaOverridePan`（float2，取 x/y）；既有字段保留不动。
- **真实向量**（2026-11-26 headless `DumpSystems` 复跑 exit=0；与 7 个 `.mat` YAML `_AlphaOverridePanning: {x:0,y:0,z:0,w:0}` 一致）：

| 系统# | 材质 | `alphaOverridePan` |
|---|---|---|
| 2 | Radial_Flare2_add | [0, 0] |
| 3 | FuzzAlpha | [0, 0] |
| 4 | FuzzAlpha_Soft | [0, 0] |
| 7 | Wind_floor_chunk_add_Soft | [0, 0] |
| 8 | SpeedBuff_Radial_disk_add_Soft | [0, 0] |
| 9 | Wind_Stuff_something_idk_1_add_Soft 1 | [0, 0] |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | [0, 0] |

- **`_MainTex` ST 确认**：`mat.st` / `mat.of` 已在 api JSON（材质 `_MainTex_ST` scale/offset）；HLSL 经 `GetTransformedUV` 叠加 `texture.scaleTranslate`（GRAD 路径 L1044 可见 scaleTranslate 相乘）。
- **`_MainAlphaChannel` 确认**：已在 api JSON（`mat.c_MainAlphaChannel`），取值见 §1.2 表。
- 已把 `alphaOverridePan` 注入 `1_character_speed_buff_loop.json`（7 个材质，既有字段零改动；与注入前备份逐字段比对，除新字段外 0 差异）。

---

## 6. 粒子体量真值（count / 尺寸 / 覆盖率归因）

> 本轮为只读/探针标定，**不改 `src/`、`tools/`、`effects/`，0 提交**。
> Unity 侧：`BatchRenderVFX.cs` `DumpParticles()` 在固定时刻（t=0.20 / 0.50 / 0.93）`ParticleSystem.GetParticles` 导出粒子级 count / currentSize / 世界坐标 bbox / currentColor / rotation + 系统级静态参数；真值落盘 `probe/particles-dump/1_character_speed_buff_loop-particles.json`。
> 我方侧：临时运行时探针（复刻 `tools/qa-probe2.mjs` CDP 接法，未改 `tools/`）在 t=0.5 取各 quarks 系统 count / alive / `p.size` / `p.startSize` / 位置 bbox / `p.color` / `p.startColor`；结果 `probe/runtime-count.json`。
> 模块开关真值：`DumpSystems` 探针 `ps.<module>.enabled` 导出 8 个模块位（emission/shape/colorOverLifetime/sizeOverLifetime/rotationOverLifetime/velocityOverLifetime/noise/trails），已注入 api json `modules` 字段；prefab YAML 解析结果交叉复核一致。合并对照 `probe/volume-compare.json`。
> 口径：scalingMode=0（Local），全部 `simulationSpeed=1`；世界足迹 = `currentSize × meshBounds.worldSize.xy × localScale.xy`；Billboard 内置 quad 按 1×1 计。

### 6.1 逐系统 count 对照（t=0.50）

| # | system | Unity count(alive) | 我方 count(alive) | 比值 我方/Unity | emission 模块（探针 modules） | 体量计数归因 |
|---|---|---|---|---|---|---|
| 0 | 1) Character Speed Buff Loop | 0 (0) | 0 | — | Emission=0, Shape=0 | 一致，空壳 |
| 1 | DefaultHDParticleMaterial | 0 (0) | 25 (25) | **25×** | **Emission=0**（Shape=0, SizeOL=0, ColorOL=0） | **bridge 未按 modules.emission 门控**：Unity 该层不发射；我方按 `rate=10` 凭空生成 25 粒 |
| 2 | Radial_Flare2_add | 14 (13) | 16 (15) | 1.14× | Emission=1, Shape=1 | 计数一致略多，非数量偏少 |
| 3 | FuzzAlpha | 1 (1) | 1 (1) | 1.00× | Emission=1（rate 0，burst×1） | 一致 |
| 4 | FuzzAlpha_Soft | 1 (1) | 1 (1) | 1.00× | Emission=1（burst×1） | 一致 |
| 5 | 1 | 0 (0) | 0 | — | Emission=0，rendererEnabled=false | 一致 |
| 6 | DefaultHDParticleMaterial | 0 (0) | 25 (25) | **25×** | **Emission=0**（同 #1） | 同 #1，bridge 未门控，凭空 25 粒 |
| 7 | Wind_Blade_Pickbook_Add | 4 (4) | 6 (6) | 1.50× | Emission=1, Shape=1 | 略多；非偏少 |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | 1 (1) | 5 (alive 4) | 5.0× | Emission=1, Shape=1 | 我方偏多（启动瞬态/预热口径差），非数量偏少 |
| 9 | CS_Trail_Wind_soft | 7 (7) | 8 (8) | 1.14× | Emission=1, Shape=1 | 一致 |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 7 (7) | 13 (13) | 1.86× | Emission=1, Shape=1 | 偏多 |

**计数结论**：没有任何活跃层我方粒子数偏少。`rateOverTime` / `rateMultiplier` / `startLifetime` / `burst(count/time/cycles)` 字段均已落地；活跃层计数比值 1.00–1.86×。唯一数量异常是 **#1/#6 两个空材质回退层：Unity `modules.emission=false`（rate 10 只是序列化残留）；api 真值现已补 `modules` 开关位，但我方 bridge `quarksBridge.ts` L781 仍无条件按 rate 挂 `emissionOverTime`**，导致两层各凭空 25 粒纯白微粒子。

### 6.1.1 模块 enabled 真值（11 行，`DumpSystems` 探针，true=1 / false=0）

| # | system | emission | shape | colorOL | sizeOL | rotOL | velocity | noise | trails |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 1) Character Speed Buff Loop | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 1 | DefaultHDParticleMaterial | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | Radial_Flare2_add | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 |
| 3 | FuzzAlpha | 1 | 0 | **0** | **0** | 0 | 0 | 0 | 0 |
| 4 | FuzzAlpha_Soft | 1 | 0 | **0** | **0** | 0 | 0 | 0 | 0 |
| 5 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 6 | DefaultHDParticleMaterial | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 7 | Wind_Blade_Pickbook_Add | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 0 |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | 1 | 1 | **1** | **0** | 0 | 0 | 0 | 0 |
| 9 | CS_Trail_Wind_soft | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 0 |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 0 |

- 与第一轮 prefab YAML 解析逐位一致；**#8 colorOL=1**（此前未单列，探针确认），#7/#8/#9 colorOL 均为 1。
- 必须门控的模块（真值关、曲线/速率却被我方启用）：**emission**（#1/#6）、**sizeOverLifetime**（#3/#4/#8）、**colorOverLifetime**（#3/#4）。其余开关：rotOL 仅 #2/#7 开；velocityOL 仅 #2/#9/#10 开；noise 仅 #2 开；trails 全关。

### 6.2 尺寸真值对照（t=0.50）

| # | startSize（Unity 区间 / 我方 max） | Unity currentSize 均值 | 我方 currentSize x/y/z 均值 | 尺寸比 我方/Unity（y 轴） | mesh worldSize.xy | localScale | Unity 足迹 [x,y] | 我方足迹 [x,y] |
|---|---|---|---|---|---|---|---|---|
| 2 | 0.02–0.03 / 0.03 | 0.0226 | 0.0187 / 0.0231 / 0.0231 | 1.02 | quad 1×1 | 0.5 | [0.0113, 0.0113] | [0.0094, 0.0115] |
| 3 | 6 / 6 | 6.000 | 2.227 / 4.898 / 4.898 | **0.816** | quad 1×1 | 1 | [6.00, 6.00] | [2.227, 4.898] |
| 4 | 3 / 3 | 3.000 | 1.275 / 2.449 / 2.449 | **0.816** | quad 1×1 | 1 | [3.00, 3.00] | [1.275, 2.449] |
| 7 | 1.5–2 / 2 | 1.583 | 2.201 / 2.558 / 2.558 | **1.616** | [0.948, 0.886] | 0.5 | [0.750, 0.702] | [1.043, 1.133] |
| 8 | 1.5–2 / 2 | 1.996 | 1.071 / 1.209 / 1.209 | **0.606** | [2.00, 2.00] | 0.5 | [1.996, 1.996] | [1.071, 1.209] |
| 9 | 1（Y 上限 0.2）/ 1 | 0.600 | 0.403 / 0.504 / 0.504 | 0.840 | [1.601, 1.987] | 0.5 | [0.480, 0.596] | [0.322, 0.501] |
| 10 | 1.5 / 1.5 | 1.222 | 0.409 / 1.160 / 1.160 | 0.949 | quad 1×1 | 0.5 | [0.611, 0.611] | [0.204, 0.580] |

- **startSize 基线已落地**：我方 `p.startSize` max 与 Unity `startSize.max` 逐项一致（#3=6、#4=3、#2=0.03、#7/#8=2、#10=1.5、#9=1）；mode3 双常数区间、mode0 `[0,max]` 随机下限均已按区间取值。`size3D` / `sizeY`(min/max) / `sizeZ`(min/max) / `scalingMode` 探针均已导出并在 api 真值中保留（#9 size3D=true、sizeY max=0.2、sizeZ max=1；#8 sizeY mode3 min3/max2、sizeZ 0.8；其余非 3D 层 sizeY/sizeZ max=1）。
- **屏幕尺寸由哪一项决定**（世界足迹分解）：
  - #8 Shockwave：mesh worldSize 2.0 × localScale 0.5 = 净因子 1.0，足迹 ≈ currentSize 1.996；Mesh bounds 与 transform scale 相互抵消，**屏幕尺寸主要由 currentSize（= startSize × sizeOL）决定**。我方足迹 1.209（y），比值 0.606；旧口径截图 bbox 宽比 0.541/0.899=0.602（自动取景，待 cam46 复核）。
  - #7 Wind：mesh 0.948×0.5=0.474（x）；我方足迹 1.043/1.133 **反而大于** Unity 0.750/0.702（1.39×/1.62×）。该层旧口径屏幕 bbox 偏小（0.650/0.881=0.738，自动取景）**不能归因于粒子尺寸**。
  - #9 CS：mesh 1.601×0.5=0.800（x）、1.987×0.5=0.994（y）；足迹比 x 0.671 / y 0.841。
  - Billboard 层（#2/#3/#4/#10）mesh 为内置 1×1 quad，足迹 = currentSize × localScale。
- **位置扩散 vs 单粒子足迹**：#7/#8/#9 粒子世界 `posSize≈0`（共点发射），屏幕 bbox ≈ 单粒子 quad 足迹；#2 `posSize 1.966×1.557`、#10 `posSize 1.019×0.771`，屏幕铺幅主要由**位置扩散**决定，单粒子足迹仅 0.011 / 0.611。

### 6.2.1 rotation 真值（三时刻，单位度，`GetCurrentRotation` 均值）

| # | system | rotOL 开关 | t=0.20 | t=0.50 | t=0.93 | 备注 |
|---|---|---|---|---|---|---|
| 7 | Wind_Blade_Pickbook_Add | 1 | 120.98 | 147.47 | 149.29 | 粒子间离散大（t=0.5 区间 0.71~249.32°） |
| 8 | Desat_Ice_Shockwave…Soft_1 | 0 | —（0 粒） | 0.00 | 0.00 | rotOL 关，startRotation=0 |
| 9 | CS_Trail_Wind_soft | 0 | 161.47 | 178.64 | 171.74 | 朝向来自 startRotation；粒子间 51.97~313.15° |
| 2 | Radial_Flare2_add（参考） | 1 | -1.33 | -1.33 | 0.90 | — |
| 10 | Smoke_loop_flipbook…（参考） | 0 | 185.5 | 177.1 | 168.9 | — |

### 6.2.2 velocityOverLifetime 真值（模块曲线 + 三时刻位置/速度实测）

模块字段由 `DumpSystems` 探针 `ps.velocityOverLifetime` 导出：`enabled / space / x / y / z / speedModifier / orbitalX / orbitalY / orbitalZ / orbitalOffsetX / orbitalOffsetY / orbitalOffsetZ / radial`（MinMaxCurve 含 mode/min/max/mult/keys）；粒子级位置/速度由 `DumpParticles` `GetParticles` 三时刻采样。已注入 api `velocityOL` 字段（仅新增，既有字段 0 差异）。

**模块曲线真值（space=Local=0；x/y/z 为直接线速度分量）**

| # | system | x/y/z 直接速度 | speedModifier | orbitalY | radial | 轨道偏移 X/Y/Z |
|---|---|---|---|---|---|---|
| 2 | Radial_Flare2_add | 0 / 0 / 0 | 曲线 1→0（keys `[0,1]`→`[1,0]`，缓出减速） | 随机 −10~10（绕 Y 甩动） | 常数 5（向外） | 0 / 0 / 0 |
| 9 | CS_Trail_Wind_soft | 0 / 0 / 0 | 常数 max 1 | 常数 1（绕 Y 自转） | 曲线恒 0 | 0 / 0 / 0 |
| 10 | Smoke_loop_flipbook… | 0 / 0 / 0 | 曲线 1→0.0278（keys `[0,1]`→`[1,0.0278]`，后期近停滞） | 0 | 随机 0.5~1（向外） | 0 / 0 / 0 |

**三时刻实测（posSize 世界包围盒 / velMean 矢量 / speedMean 模长 / sizeMean）**

| # | t | n | posSize [x,y,z] | velMean [x,y,z] | speedMean | sizeMean |
|---|---|---|---|---|---|---|
| 2 | 0.20 | 9 | [2.022, 1.956, 1.823] | [0.072, 0.671, −0.042] | 0.861 | 0.0234 |
| 2 | 0.50 | 14 | [2.873, 2.789, 1.871] | [−0.092, 1.015, −0.152] | 1.164 | 0.0232 |
| 2 | 0.93 | 12 | [2.321, 2.195, 2.715] | [−0.063, 0.874, −0.132] | 1.003 | 0.0235 |
| 9 | 0.20 | 2 | [0, 0.000014, 0.000021] | [0, 0, 0] | 0 | 0.356 |
| 9 | 0.50 | 7 | [0.000169, 0.000079, 0.000079] | [0, 0, 0] | 0 | 0.600 |
| 9 | 0.93 | 7 | [0.000094, 0.000055, 0.000085] | [0, 0, 0] | 0 | 0.686 |
| 10 | 0.20 | 2 | [0.061, 0.247, 0.256] | [0, 0, 0] | 0 | 1.016 |
| 10 | 0.50 | 7 | [0.537, 0.801, 0.663] | [0, 0, 0] | 0 | 1.209 |
| 10 | 0.93 | 12 | [0.909, 0.801, 0.859] | [0, 0, 0] | 0 | 1.380 |

**运动定性**

- **#10 烟：径向向外扩散，无轨道。** posSize 随寿命单调铺开（0.06→0.54→0.91），Y/Z 在 ~0.8 饱和；驱动 = `velocityOL.radial` 随机 0.5~1 向外，`speedModifier` 曲线 1→0.028 后期近停滞；orbital 全 0。**扩散不是尺寸问题**：startSize max=1.5、sizeOL 0.451→1（粒子长大）；renderMode=**Billboard**，`render.lengthScale=1.5` 仅 Stretch 拉伸模式生效，Billboard 下惰性，不参与铺幅。
- **#9 CS：粒子共点**（posSize≈1e-4），`orbitalY=1` 是绕 Y 轴自转（offset=0，不产生平移），radial 恒 0；铺幅来自单粒子尺寸长大（0.356→0.686），不是位置扩散。
- **#2 Flare：径向 5 向外 + orbitalY ±10 绕 Y 甩动**，speedModifier 1→0 减速；实测 speed 0.86→1.16→1.00，posSize 2.0~2.9，是亮点/散粒层。

> 探针口径注记：#9/#10 `startSpeed=0`，`Particle.velocity` 结构体在该快照读 0（模块径向/轨道速度未回写暴露结构体）；位置扩散以 `posSize` 时序为准，模块曲线以 `DumpSystems` 为准。#2 带初始发射速度（startSpeed 0~1），velMean/speedMean 可读。

### 6.3 字段级体量归因

| # | 现象 | Unity 真值（prefab / GetParticles） | 我方现状 | 归因字段 |
|---|---|---|---|---|
| 1, 6 | 我方各 25 粒，Unity 0 | `modules.emission=false`；shape/colorOL/sizeOL/rotOL/velocity/noise/trails 全 0；rate=10 为残留序列化值 | bridge L781 `emissionOverTime = rate` 无条件启用，未读 `modules.emission` | **发射模块开关 bridge 未门控**：api 真值已补 `modules.emission`，我方仍按 rate 发射 |
| 3, 4 | 尺寸被压到 0.816× | `modules.sizeOverLifetime=false`、`modules.colorOverLifetime=false`；Unity currentSize = startSize 常数（6 / 3） | api `sizeOL.keys`/colorOL 梯度非空，bridge L636-637 见 keys 即挂 `SizeOverLife`，我方沿曲线衰减到 4.898 / 2.449 | **SizeOL / ColorOL 模块开关 bridge 未门控**（曲线被误启用） |
| 8 | 尺寸 0.606×（y） | `modules.sizeOverLifetime=false`、`modules.colorOverLifetime=true`（恒等梯度，RGB 不调）；currentSize 1.996 ≈ startSize 常数 | 误挂 sizeOL 曲线，我方 1.209；startSize 区间 1.5–2 已落地 | 同上：SizeOL 开关 bridge 未门控；叠加下方 x 轴分裂 |
| 2, 10 | 非 3D 系统 x 轴明显小于 y/z | Unity 标量 size：同一随机值三轴共享 | bridge L773-777：x 走区间随机，y/z 取常数 max（`size × aspect[1]`） | **标量随机三轴共享抽值未落地**：x 偏小、y/z 偏大（#10 x 0.409 vs y 1.160；#3 x 2.227 vs y 4.898） |
| 10 | 烟不扩散、位置 bbox 0.24 | `velocityOL.enabled=1`，radial 随机 0.5~1 向外，speedModifier 1→0.0278；posSize 0.06→0.54→0.91（§6.2.2）；cam46 solo 实测 cover 0.0408 / meanLum 0.0253 / peak 0.222（§3.2；旧自动取景 cover 0.151/mean 0.0372/peak 0.211 仅旧口径） | api 此前无 `velocityOL` 字段，bridge 未挂径向扩散；我方 behaviors 仅 Color/Size | **velocityOL radial 未落地**：烟的铺开靠径向速度 + sizeOL 长大；`lengthScale=1.5` 在 Billboard 下惰性，非尺寸问题。api 真值已补 `velocityOL` |
| 9 | 共点层轨道/自转 | `velocityOL.enabled=1`，orbitalY 常数 1（绕 Y 自转），radial 恒 0；posSize≈1e-4（§6.2.2） | 未挂 velocityOL | orbitalY 自转不产生平移；该层铺幅由单粒子尺寸（size3D Y=0.2）决定，径向扩散不适用 |
| 9 | 3D 轴 Y 偏粗/偏细 | `size3D=true`，startSizeY max=**0.2**，sizeX/sizeZ max=1 | bridge L775 y = size × aspect[1] = 1，未读 `sizeY 0.2` | **size3D 的 Y 轴尺寸未落地** |
| 7 | 尺寸反而 1.62×，屏幕仍小 | sizeOL mult=2，模块启用；currentSize 1.583 | 我方 2.558（偏大） | **非体量问题**；覆盖差在 alpha / 贴图裁形 / 网格对齐，沿用颜色链未决项 |
| 8 | 我方 count 5(alive4) vs Unity 1 | rate=4, life=1，稳态期望 4 粒；Unity t=0.5 处仅 1（启动瞬态） | 我方接近稳态 4 | 启动瞬态 / prewarm 口径差；非字段缺失 |

### 6.4 排除项：`_MainTex` ST 与 `uv0.b+1` 不造成尺寸差

- **`_MainTex` ST（`mat.st` / `mat.of`，scaleTranslate）**：只作用于片元 UV 的 repeat/offset（HLSL L854-856 / L1044 `scaleTranslate` 相乘），改变贴图在面片**内部**的采样密度与偏移，**不改变面片世界尺寸、粒子包围盒与位置扩散**。排除为 bbox/覆盖率偏小的原因。
- **`uv0.b + 1` 乘子**：HLSL L967-970，是 RGB 链上的逐片元亮度乘子，不进入顶点/几何变换，**不影响 quad 足迹与 bbox**。排除。

### 6.5 运行时顶点色对拍（顺带关闭第一轮未决项 ① 的一部分）

t=0.5 我方 `p.color` 均值 vs Unity `GetCurrentColor` 均值：

| # | Unity RGBA | 我方 colorMean | 我方 startColor | 判定 |
|---|---|---|---|---|
| 7 | 0.149, 0.388, 0.463, 0.833 | 0.150, 0.386, 0.462, 0.559 | 0.150, 0.386, 0.462, 0.922 | RGB ✓；A 偏低 |
| 8 | 0.451, 0.671, 0.753, 0.231 | 0.452, 0.671, 0.755, 0.231 | 0.452, 0.671, 0.755, 0.467 | RGB ✓、A ✓ |
| 9 | 0.373, 0.494, 0.631, 0.845 | 0.373, 0.495, 0.632, 0.755 | 0.373, 0.495, 0.632, 1.000 | RGB ✓；A 偏低 |
| 2 | 0.400, 0.541, 0.671, 0.665 | 0.161, 0.293, 0.449, 0.665 | 0.401, 0.542, 0.670, 1.000 | **RGB 偏低**；A ✓ |
| 3 | 0.380, 0.486, 0.565, 0.176 | 0.145, 0.236, 0.319, 0.176 | 0.380, 0.486, 0.565, 0.176 | **RGB 偏低**；A ✓ |
| 4 | 0.380, 0.486, 0.565, 0.176 | 0.145, 0.236, 0.320, 0.176 | 0.382, 0.485, 0.566, 0.176 | **RGB 偏低**；A ✓ |
| 10 | 0.537, 0.576, 0.584, 0.027 | 0.289, 0.333, 0.342, 0.024 | 0.538, 0.577, 0.585, 0.063 | **RGB 偏低**；A 接近 |

- #7/#8/#9 顶点 RGB 与 startColor 一致；#2/#3/#4/#10 我方顶点 RGB 低于 startColor，顶点 RGB 链仍有额外衰减，待下一轮定位（与本层体量问题分开）。
- 注：探针真值 `modules.colorOverLifetime`：#3/#4=false（colorOL 不启用），#2/#7/#8/#9/#10=true；api 仍带 colorOL 梯度，bridge L627 按 `gradient.stops` 挂 ColorOverLife，**ColorOL 模块开关 bridge 未门控**，与 6.3 的 SizeOL 开关属同一类缺失。#8 colorOL 虽开，但梯度恒等，实测 RGB=startColor。

---

## 7. 约束与未决项

- 未执行 `git add` / `commit`；未改 `src/`、`tools/`、`effects/`；`docs/**/*.png` 不进版本控制，本交付仅 Markdown + JSON。
- 未决：① ~~顶点色/顶点 A 运行时 `GetCurrentColor` 对拍~~（本轮已对拍，见 §6.5：#7/#8/#9 RGB 一致，#2/#3/#4/#10 RGB 仍偏低，待定位衰减点）；② DetailNoise 扰动是否对 #7/#8/#9 启用；③ `mat.st/of` → `render.uvScale/uvOffset` 上卷链路；④ ~~#2/#10 缺 solo 帧层的亮度拆分~~（本轮已补，见 §3.2；#4 FuzzAlpha_Soft 仍缺 solo，宽幅 fuzz 覆盖未拆）；⑤ 模块 enabled 开关真值已补进 api `modules`（DumpSystems 探针导出）；bridge 侧仍需按 emission/sizeOL/colorOL 开关门控（见 §6.3、§6.1.1，本轮仅标定不改实现）；⑥ size3D 的 Y 轴尺寸（#9 sizeY=0.2）与标量尺寸三轴共享随机落地。
- 相机口径：~~旧参考为探针自动取景（fov40、逐帧拉近），与我方固定机位不一致~~（本轮已用 `-vfxCam 0,2.2,6.2 -vfxTarget 0,1,0 -vfxFov 46` 重渲 cam46 同机位全套，见 §3.0；旧目录数字仅旧口径存档）。待补：cam46 下 #8 低阈值 bg+3 足迹、#4 FuzzAlpha_Soft solo。
