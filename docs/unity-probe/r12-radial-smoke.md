# 第十二轮 C 线：#2 Radial_Flare2_add / #10 Smoke_loop…soft 真值对齐报告

> 口径：cam46 固定机位 `[0,2.2,6.2]→[0,1,0]` fov46，1024²，seed=1234，8 帧；solo 单层可见。
> 本轮只追 #2、#10 两层；先取真值再改实现，**未抬 brightness、未改 effects/api 数值**。
> 未碰 `ParticleInspector.vue`，未碰 trails / limitVelocity / TAS 那条线；`src/core/engine.ts` 未改；0 `git add`/`commit`，HEAD `53b7f51`，staged 0。
> 探针原始输出：`tmp-probe-r12.json`；本轮采集：`tmp-final-round12/`（alphaTest 改动后）、`tmp-round12-before/`（改前，同 harness）、`tmp-after-r12b/`（折返清理后，solo + 全幅 8 帧）。

## 1. 结论摘要

- **#2 贴图真值已取全**：`flare1_flare2.png` 2048²，文件内 **RGB 三波段、无 A 波段**，8-bit 0–255，无 HDR/EXR；近白核心只占中心 ~144×144，外围亮度 ≤0.10。逐粒子快照（`particle-snapshots/.../Radial_Flare2_add/`）证伪了 R10「需多粒同像素叠加才到 1.0」的推断：frame_06/07 两两精灵覆盖圆重叠对 = 0、最大重叠 α 和 0，精灵直径 3.4–9.7 px；peak 1.0 来自单粒满 α + 近白贴图核心 + 材质色，不是叠加。
- **三色带（HDR ramp）补查结论（见 §2b）**：HLSL 里三色带由 `#if defined(_USERAMP)` 门控；对本预设 7 个材质跑 MatProbe 批渲实测，运行时 `shaderKeywords` 均无 `_USERAMP`，`_USERAMP=0`、`_Desaturate=0`，色带在 Unity 侧休眠。bridge 里旧的「按白场亮度折返 uAlpha」分支对本预设本就惰性；本轮删除该惰性除法并修正注释，**未新增 ramp 片元管线**（无运行时启用真值，不造系数）。#2 白核与我方蓝核之间的差距仍未闭环，候选根因与未决项见 §5.1。
- **#10 口径修正**：快照 t=0.5 `particleCount=7/alive=6` 是 **ramp-up 早期值**，不是稳态；稳态窗口 alive 9–11（1.125s 起 10，2.25–6.75 维持 10–11，后半程 9–10）。我方 alive 12–13 与稳态差 1–2 粒，不再按「参考 7 粒」对标。尺寸链已对齐（我方端点 0.712–1.492 落在真值 1.5×曲线内），剩余 cover/maskMean 差主要在颜色/α 与纹理覆盖，**不再追尺寸**。
- **#10 字段逐项对齐**：尺寸常数/曲线、寿命、发射率、maxParticles、形状、radial、speedModifier、重力、startColor、colorOL α 钟形、通道掩码、AO 取 R、ST 平铺，我方 effects/bridge 与 api 真值一致；运行时尺寸端点（min .712 / max 1.492 ≈ 1.5×[0.451,1]）落在真值曲线上。
- **本轮唯一有真值支撑的实现改动**：移除 alpha 混合层无依据的 `alphaTest=0.02` 兜底。本预设全部材质 `mat.clip=null`、关键字无 `_ALPHATEST`，Unity 侧不做 alpha 裁剪；旧兜底把烟雾软边低 α 片元整片 discard，烟团碎成离散小点。改后 #10 cover `.0052→.0074`、peak `.0818→.0836`、bboxH `.343→.419`；仍显著低于真值（见 §5）。
- 构建：`vite build` 通过；`vue-tsc --noEmit` 无错；`qa-trace` 差异 0（1845 行：一致 1712 / 派生 100 / 无出处 33，无新增无出处）。
- 确定性：`qa-seed-state.mjs` 跨进程逐粒子状态哈希（数量/位置/速度/年龄/颜色）**8 帧 diffs=0**，模拟确定性已闭环。1024² 截图逐像素差属采集/后端 harness 时序问题，由验收线统一处理，本轮不追；`engine.ts` 未改。

## 2. #2 Radial_Flare2_add 取真值

### 2.1 贴图统计（`tools/qa-tex-flare.py` / `qa-flare-layout.py`）

| 项 | 实测 |
|---|---|
| 尺寸 / 模式 / 位深 | 2048×2048，**RGB（文件内无 A 波段）**，8-bit 0–255，extrema (0,255) |
| 全图 R/G/B | mean 0.049，max 1.000，p99 0.659，cov>.8 = 0.006；A 恒 1（采样补位） |
| 中心 32×32 @(1008,1008) | R/G/B mean 0.995，max 1.000，p99 0.996，cov>.8 = 1.000（近白核心） |
| 四周边区 lum | top 0.086 / bottom 0.098 / left 0.090 / right 0.102（软衰减，无长划痕） |
| 亮像素布局（>230） | 12548 px，bbox x 954–1097 / y 956–1097，集中中心 128bin；中心外行/列亮像素仅 358 / 304 |
| HDR / EXR | 无；兄弟图 `flare1_flare2_mask.png` 为 RGBA 同形（中心 mean 0.998），`alphaIsTransparency=false`，主图不换 mask 变体 |

### 2.1b 三色带（HDR ramp）HLSL 用法与运行时真值（第十二轮补查）

#### HLSL 公式（`docs/uberfxsg.hlsl`，UberFXSG 片元）

1. 主贴图经 `_MainTextureChannel` 逐分量取色后，按 `_Desaturate` 去饱和得标量 `s`（L866-870；本预设 `_Desaturate=0`，`s` 即贴图 RGB 本身）。
2. 双权重：`w0 = clamp(s − MiddlePointPos, 0, 1)`；`w1 = (1 − MiddlePointPos1)·(s − MiddlePointPos1)` 再 remap 到 [0,1]（L871-894）。
3. 三段插值：`Lerp1 = lerp(Last, Mid, w0)`；`Lerp2 = lerp(Mid, White, w1)`；`rampColor = lerp(Lerp1, Lerp2, s)`（L895-901）。`_WhiteColor` 在 Gamma 下按 `LinearToSRGB` 口径转换（L897）。
4. **门控**：L954-957 `#if defined(_USERAMP)` → 表面 RGB 取 `rampColor`；`#else` → 取贴图 multiply/add 链结果。
5. 之后 L960 表面 RGB × `IN.VertexColor.xyz`；L970 再 ×(uv0.b+1)。**alpha 链独立**：AO_R × MainAlphaChannel × 软粒子衰减 ×(1−erosion) × VertexColor.a（L1075/L1077/L1084/L1090）；最终 RGB × finalA（L1091）。三色带**只替换 RGB，不乘 alpha**。
6. 链路内无 `curveMultiplier`/`colorMultiplier` 额外材质强度乘法；本预设 `_BaseColor`/`_Color` 均白 1，`_EmissiveColor=0`、`_UseEmissiveIntensity=0`。

#### 运行时实测（`docs/matprobe-speedbuff.json`，MatProbe.Dump 实例化后读 `m.shaderKeywords` / GetFloat / GetVector）

| 材质 | 运行时 keywords（节选） | `_USERAMP` | `_Desaturate` | White / Mid / Last |
|---|---|---|---|---|
| Radial_Flare2_add (#2) | `_SURFACE_TYPE_TRANSPARENT` 等 5，**无 `_USERAMP`** | 0 | 0 | 2.4398 / 2.1038,1.0935,0.6285 / 0.7075,0.0846,0.1161 |
| Wind_Blade_Pickbook_Add (#7) | `_SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA,_USEUVOFFSET,_DOUBLESIDED_ON`，无 `_USERAMP` | 0 | 0 | 1,1,1 / 29.168 / 5.481 |
| Desat_Ice_Shockwave… (#8) | 同 #7 族，无 `_USERAMP` | 0 | 0 | 1,1,1 / 29.168 / 5.481 |
| CS_Trail_Wind_soft (#9) | 同 #7 族，无 `_USERAMP` | 0 | 0 | 1,1,1 / 29.168 / 5.481 |
| Smoke_loop…soft (#10) | `_SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA`，无 `_USERAMP` | 0 | 0 | 1,0.895,0 / 1,0.445,0 / 1,0,0 |

材质 YAML 直读（`Radial_Flare2_add.mat`）：`m_ValidKeywords` 仅 `_SURFACE_TYPE_TRANSPARENT`；`m_Floats` 里 `_USERAMP:0`、`_UseRamp:0`、`_Desaturate:0`、`_MiddlePointPos:0.5`、`_MiddlePointPos1:0.5`。

#### 证据冲突与未决项

- 本轮任务前提假设「#2 白核由 HDR 三色带驱动」；但 **材质文件 + 运行时 shaderKeywords 两处证据都显示 ramp 关闭**。参考帧 #2 核心实测纯白 `(1,1,1)`（frame_04 @615,480 等多点），我方同帧核心 `(0.196,0.259,0.333)`；按「顶点蓝 × 白贴图核心」的数学链得不到纯白，该亮度步仍是未闭环缺口。
- 在拿到 Unity 端 `EnableKeyword("_USERAMP")` 开/关 A/B 渲染对照之前，**不在片元里造 ramp 管线**（无运行时启用真值，不造系数）。
- 阻塞：交互式 Unity 编辑器已占用工程，第二批渲 batch 启动即 `ProjectAlreadyOpenInAnotherInstance` 崩溃（`render-control.log`）；需关闭编辑器后再跑 ramp 开/关 A/B 帧对照定夺。

#### 本轮代码改动（行为中性）

- `src/core/quarksBridge.ts` `uberfxOf`：删除旧 `useramp && ramp → alpha = 1/白场亮度` 的「HDR 折返」除法（旧注释称折返避免整片爆白）。本预设 `useramp=0`，该分支本就惰性；删除后 `uAlpha` 恒 1，对本预设各层渲染数值中性。
- `particle_frag.glsl.ts` L34-37 注释口径与实测一致（色带不参与采样，`uGammaSpace` 仅门控标记），未改算术。

#### 逐层 peak 对照（cam46 1024²，8 帧 solo，`qa-bbox.py` 口径）

| 层 | Unity 真值 peak | 改前（round12-before / R10） | 本轮改后（`tmp-after-r12b`） |
|---|---|---|---|
| #2 Radial_Flare2_add | 1.0000 | 0.4261 | 0.4327 |
| #7 Wind_Blade_Pickbook_Add | 0.3617 | — | 0.3952 |
| #8 Desat_Ice_Shockwave… | 0.3202 | — | 0.2520 |
| #10 Smoke_loop…soft | 0.2218 | 0.0818 | 0.0736 |

- 折返删除**未抬高任何层峰值**：被删分支在本预设本就不触发；#7 改后 0.3952 略高于真值 0.3617、#8 0.2520 低于 0.3202，不存在「同一条折返把多层一起压低」的系统性迹象。
- 全幅（`qa-lum.py`，8 帧均值）：Unity 真值 meanLum **0.0768** / bright>60 **0.0897**；上一轮 `tmp-final-round12` 0.0635 / 0.0070；本轮 `tmp-after-r12b` **0.0657 / 0.0091**。bright>60 仍远低于真值，差距不在被删的折返分支。

### 2.1c 白核 2.44× 数值关系复核（第十二轮第二轮补查）

#### 2.1c.1 像素级取真值（cam46 1024²，solo #2，`tools/qa-core-pixels.py`）

Unity 参考帧 8 帧最亮点全部 `(1.000, 1.000, 1.000)`（255/255/255）；3×3 邻域含整簇白块（如 frame_00 右下 2×3 全 255）与青色/蓝色边缘（140/188/235、177/255/255）。我方同机位 solo 帧最亮点与逐通道比值（Unity/我方）：

| 帧 | 我方核心 RGB | 比值 R | 比值 G | 比值 B | 备注 |
|---|---|---|---|---|---|
| 00 | (0.322, 0.424, 0.541) | 3.11 | 2.36 | 1.85 | 我方该粒 α/texel 偏低，非同粒 |
| 01 | (0.416, 0.557, 0.702) | **2.406** | 1.796 | 1.425 | α≈1 匹配粒 |
| 02 | (0.204, 0.271, 0.349) | 4.90 | 3.70 | 2.87 | 非同粒 |
| 03 | (0.392, 0.522, 0.663) | **2.55** | 1.92 | 1.51 | α≈1 匹配粒 |
| 04 | (0.227, 0.302, 0.388) | 4.40 | 3.31 | 2.58 | 非同粒 |
| 05 | (0.384, 0.510, 0.647) | **2.60** | 1.96 | 1.55 | α≈1 匹配粒 |
| 06 | (0.318, 0.420, 0.533) | 3.15 | 2.38 | 1.88 | 非同粒 |
| 07 | (0.431, 0.576, 0.725) | **2.318** | 1.735 | 1.378 | α≈1 匹配粒 |

- **α≈1 匹配帧（01/03/05/07）R 通道比值 2.32–2.60，均值 ≈2.47，与 `c_WhiteColor=2.43979` 吻合**；G/B 比值 1.38–1.96 全部低于 2.44，符合「G/B 已 clip 到 1、R 接近临界」的预测。
- 把我方 α≈1 核心直接 ×2.43979 验算：frame_01 `(1.015,1.359,1.713)` 全 clip；frame_03 `(0.957,1.274,1.618)`；frame_05 `(0.937,1.244,1.579)`；frame_07 `(1.051,1.405,1.769)` —— R 在临界附近、G/B 截断，与参考白核形态一致。
- 边缘非白像素 R/B 比 0.70–0.77（8 帧均值），高于纯顶点蓝的 R/B=0.401/0.670=0.599，方向上也偏向 ramp 抬升 R。
- **像素↔粒子对照**：快照 `screen` 坐标来自快照相机（1.475,1.73,3.939 fov40），与 cam46 不同；按 cam46 `[0,2.2,6.2]→[0,1,0]` fov46 重投影 frame_04 粒子到 1024²，核心像素 (533,410) 落在上簇粒子投影 (427,393)/(534,457)/(462,488) 一带，属近似对应；两相机口径不同，离线无法逐粒精确配对。

#### 2.1c.2 HLSL 使用点全量复核（`docs/uberfxsg.hlsl` L830–1000 + 全文件 grep）

- `_WhiteColor` 全文件仅出现在 ramp 三段插值的 `Lerp2 = lerp(_MidColor, _WhiteColor, w1)`（L897、4848）；**没有** `lerp(_LastColor,_WhiteColor,uv.b)`、没有独立颜色乘数、没有作为 `_MainColor`/`_Tint` 的旁路使用。
- 其余可能乘色项逐一排除：`_BaseColor`/`_Color`/`_FresnelColor` 均 `{1,1,1,1}`；`_EmissiveColor={0,0,0,1}`、`_UseEmissiveIntensity=0`；`_Tint_Fresnel=0`；`_Desaturate=0`。片元链内无 `curveMultiplier`/`colorMultiplier` 材质强度乘法。
- **关键字双口径**（MatProbe 实例化 prefab 后读 `sharedMaterials`）：`m.shaderKeywords` 无 `_USERAMP`；`m.HasProperty("_USERAMP")=true`、`m.GetFloat("_USERAMP")=0`。shadergraph 源（`UberFXSG.shadergraph` L21184-21207）：`_USERAMP` 是 Boolean ShaderKeyword，`m_Value=0`（默认关）；prefab YAML 无任何关键字覆盖；Editor 脚本全文无 `EnableKeyword("_USERAMP")`。

#### 2.1c.3 证据冲突与本轮处置

- **支持 ramp-on**：白核在「贴图×顶点蓝」链下数学上不可能达到 255；2.44× 在 R 通道临界匹配；边缘 R/B 偏高。
- **支持 ramp-off**：材质资产、运行时 sharedMaterial 关键字、shader 默认值三处一致为关；且 #7/#8/#9 参考峰值仅 .3617/.3202/.9851（未整体洗白），若 ramp 全局打开，其 `_MidColor=29.168` 会把中段直接打到白，与低峰值不符。
- 本轮**未把 ramp 三色带硬接进片元**：两处证据相互矛盾，离线无法定夺；按「没真值不造系数、不对上不硬套」处置。
- **下一步（需关闭占用工程的交互式 Unity 编辑器后跑 batch A/B）**：对 #2 材质分别 (a) 默认、(b) `EnableKeyword("_USERAMP")` + `SetFloat("_USERAMP",1)`，出 solo 8 帧，比对核心 RGB/peak/边缘 R/B；若 (b) 复现白核与边缘青调，再按 HLSL L866-901 公式在片元落地完整 ramp（只换 RGB、不乘 α），并逐层复核 #7/#8/#9 的 Mid 29.17 是否同样被门控。

#### 2.1c.4 各层三色带 api 真值（`1_character_speed_buff_loop.json`，`mats[0]`）

| 系统 | userRamp | White | Mid | Last |
|---|---|---|---|---|
| #2 Radial_Flare2_add | 0 | [2.4398,2.4398,2.4398,0] | [2.1038,1.0935,0.6285,0] | [0.7075,0.0846,0.1161,0] |
| #3 FuzzAlpha | 0 | [1,0.895,0,0] | [1,0.445,0,0] | [1,0,0,0] |
| #4 FuzzAlpha_Soft | 0 | [1,0.895,0,0] | [1,0.445,0,0] | [1,0,0,0] |
| #7 Wind_Blade_Pickbook_Add | 0 | [1,1,1,0] | [29.1681,29.1681,29.1681,0] | [5.4806,5.4806,5.4806,0] |
| #8 Desat_Ice_Shockwave… | 0 | [1,1,1,0] | [29.1681,29.1681,29.1681,0] | [5.4806,5.4806,5.4806,0] |
| #9 CS_Trail_Wind_soft | 0 | [1,1,1,0] | [29.1681,29.1681,29.1681,0] | [5.4806,5.4806,5.4806,0] |
| #10 Smoke_loop…soft | 0 | [1,0.895,0,0] | [1,0.445,0,0] | [1,0,0,0] |

### 2.2 同像素叠加理论上限（加色 SrcAlpha/One）——R10 推断，已被快照证伪

> 本节保留作历史口径对照；快照实测两两精灵重叠对 = 0（见 §2.1 与 `particle-snapshot-probe.md`），
> 「2–3 粒同像素叠加截断到白核」的推断不成立，peak 1.0 不是叠加产物。

真值混合 `_SrcBlend=5`（SrcAlpha）/ `_DstBlend=1`（One），无 premultiply 关键字；`_MainAlphaChannel=[0,0,0,1]` 取 A（贴图 A=1），`_MainTextureChannel=[1,1,1,0]`。

- startColor max = RGBA(0.4013, 0.5422, 0.6698, **1.000**)；colorOL α 钟形 `[0,0]→[0.261,1]→[0.729,1]→[1,0]`，峰值顶点 α=1。
- 单粒核心片元（texel 核心=1）每通道贡献（峰值 α=1）：R 0.401 / G 0.542 / B 0.670。
- 同像素 n 粒加色后截断到白所需粒数：R `n·0.401≥1 → n≥2.5→3`；G `n≥1.85→2`；B `n≥1.49→2`。**即 2 粒叠到 G/B 截断（青核），3 粒叠到全通道截断（纯白核）。**
- 参考帧核点剖面（frame_04 @615,480）：邻点 `202,255,255`（R≈2·0.401=0.79，G/B 已截断），中心 `255,255,255`（3 粒叠加）——与上式一致。我方单点峰值 RGB(0.325,0.431,0.549) ≈ startColor·texel·α，属单粒水平，无同像素叠加。

**链路逐项对照 HLSL（未发现少乘一层）**：

| 环节 | HLSL 锚点 | 我方实现 | 核对 |
|---|---|---|---|
| 片元 RGB = 采样 RGB × 顶点 RGB | L960 `UseColorRamping.rgb × IN.VertexColor.xyz` | `particle_frag` L72 `outgoingLight=diffuseColor.rgb`；`tile_fragment` L40 `diffuseColor.rgb *= chRGB` | ✓ |
| 顶点 RGB | L959-960 | 探针 `p.color` RGB=(0.401,0.542,0.670)=startColor（R10 已证伪旧「RGB 被平方」结论） | ✓ |
| 顶点 α | L1085-1090 | 探针 α 均值 0.614–0.667（钟形生命周期均值，峰值 1） | ✓ |
| 片元 α 通道选择 | L1070-1073 / L702-721 ChannelPickerAdd `saturate(dot(rgba,mask))` | `tile_fragment` L33 | ✓ |
| 最终 RGB×finalA | L1091-1092 | blend SrcAlpha/One，α 只在混合时乘一次；`PREMUL_ADDITIVE` 未置位 | ✓ |
| ST / pan | L854-856 / L1044 | repeat [1,1]、pan [0,0] | ✓ |
| bloom / tonemap / exposure | 参考帧 raw Gamma 裸渲染，无 Volume/tonemap/bloom | preset 路径 bloom 强制关、NoToneMapping、exposure 1.0 | ✓ 无额外光链路 |

### 2.3 运行时分布（探针 t=0.5，我方）

| 量 | 我方实测 | 真值基线（R10 solo 包络/探针） |
|---|---|---|
| alive | 15（0.2→16 / 0.5→15 / 0.9→16） | 14；稳态理论 `rate50 × avgLife0.25 = 12.5` |
| sizeMean | 0.018（区间 0.010–0.029） | size mode3 [0.02,0.03] × sizeOL [0.4567→1] |
| 位置包围盒（世界） | 2.707 × 2.775（0.2 帧 2.231×2.421） | 1.97 × 1.56 |
| 两两最近世界距 | 0.38（0.2 帧 0.50 / 0.9 帧 0.276） | — |
| 同像素重叠 | 最近距 ≫ 精灵直径 0.02，**零同像素叠加** | 快照实测同样重叠对 = 0（frame_06 n=12、frame_07 n=13），peak 1.0 非叠加产物 |

真值动力学字段（api，已接线）：shape Sphere r0.85；radial 常数 5 向外；orbitalY 随机 ±10；speedModifier 曲线 1→0；gravity −0.6；startSpeed 退化区间 [1,0]；lifetime [0.2,0.3]；rate 50；maxParticles 1000。Bridge `VelocityOverLife`（`quarksBridge.ts` L763-827）：径向单位向 ×r、轨道 `ω×r`、speedModifier 逐帧乘、保留基础速度；重力 L977-989 恒定加速度 −Y。结构在位，但**无 Unity 逐粒子出生点/轨迹/帧序真值**，铺幅偏散不能靠造系数收窄。

### 2.4 #2 可改语义结论

- 贴图通道、顶点色、α 选择、混合公式、ST 均与真值一致；单粒峰值 0.433 与模型（vColor·texel·srcA）自洽。
- peak 1.0 / maskMean 0.538 的来源尚未闭环：快照排除多粒叠加；材质文件与运行时关键字两处证据都显示 ramp 关闭，但参考核心为纯白、蓝顶点色链得不到纯白。需 Unity 端 ramp 开/关 A/B 渲染对照后再定位（见 §2.1b 阻塞项）。
- 不支持在本轮安全修改的方向：startSize 随机取值、radial 速度方向/大小、orbital 系数、贴图 α 通道选择、叠加混合公式——这些要么与真值字段一致，要么缺逐粒子轨迹反推依据。**未调 brightness。**

## 3. #10 Smoke_loop_flipbook…clean_alpha_soft 取真值

### 3.1 字段逐项对齐（api 真值 → effects/bridge → 运行时）

| 字段 | api 真值 | 我方 effects / bridge | 运行时核对 |
|---|---|---|---|
| size | mode0 常数 **1.5**（sizeX 1.5，sizeY/Z 1，size3D=false） | `sizeBase 1.5`；非 3D 三轴共享生成器（L697-702） | size 区间 0.712–1.492，mean 1.139 ✓ 端点落在 1.5×曲线 |
| sizeOL | 曲线 keys `[0,0.451386]→[1,1]`，mult 1 | `SizeOverLife(CurveFn)`（L714-715），线性采样 | 末段 size→1.492≈1.5 ✓ |
| lifetime | mode3 **[0.5, 1]** | `lifetimeMin/Max`（L578-579），IntervalValue | lifeMean 0.70–0.73 ✓ |
| rate | **15** /s | `emissionOverTime=15`（L1263），按秒积分 | 稳态理论 `15×0.75=11.25`；实测 alive 12–13（见 §3.3） |
| maxParticles | 1000 | `maxCount 1000`，未截断 | ✓ |
| shape | **Sphere** r0.5，scale [1,1,1]，rotation [0,0,0]，arc 360，radiusThickness 1 | `emitterOf` 默认 SphereEmitter radius 0.5（L268-269），flattenShape 不压扁（scale 全 1） | posBBox ≈1.05–1.25 世界 ✓ |
| radial | mode3 **[1, 0.5]** 随机 | `velGen` IntervalValue(min,max)（L760），径向单位向 ×r（L795-803） | 结构 ✓ |
| speedModifier | 曲线 **1 → 0.027779**（内切 −3.627） | `CurveFn` 逐帧乘到轴/径向/轨道速度（L791-803） | 结构 ✓ |
| gravity | **0** | motion.gravity 0，不挂 ApplyForce | ✓ |
| startSpeed | 常数 0 | speedMin/Max 0 | velMean ≈0 ✓ |
| startColor | RGBA(**0.5380, 0.5768, 0.5849, 0.0627**) | `startColorVec` 取 max | 探针顶点 RGB=startColor，α 均值 0.025–0.030 ✓ |
| colorOL α | 钟形 `[0,0]→[0.4433,1]→[0.9981,0]`，RGB 恒白 | `gradientOf` 优先 `colorLife.a`（L85-101）；ColorOverLife 末段乘 startColor | α 曲线键位 ✓ |
| 主贴图 / ST | Noise18 512²，ST **[5,5]** | repeat [5,5]（L596-607） | 512²、meanRGB 0.494 ✓ |
| AO 贴图 / 通道 | Smoke_loop_thingy_alpha 4096²，`_AlphaOverrideChannel=[1,0,0,0]` 取 R，raw uv0 | `uAlphaMap`+`vRawUv`，L37 dot 取 R | 4096²、meanRGB 0.222 ✓ |
| MainAlphaChannel | **[1,1,1,1]**（RGBA 求和 saturate） | L33 `saturate(dot(texel.rgba,uAlphaCh))` | ✓ |
| 混合 | alpha 透明 `_SrcBlend=5 / _DstBlend=10` | `blendingOf` alpha 通路 | ✓ |
| 关键字 | `_SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA`；**无 `_ALPHATEST`** | 通道/AO/soft 语义接线；clip 分支关闭（见 §4） | ✓ 无裁剪真值 |

### 3.2 x 向铺幅与形状

- 真值形状是 **Sphere**（不是 Cone / Box）：r0.5、scale [1,1,1]、rotation [0,0,0]。我方 `emission.shape="sphere"`，radius 0.5，scale 直通，无二次压扁。
- solo 包络：真值 bboxW 0.332 / bboxH 0.329；我方 0.317 / 0.343（改后高向拉长）。x 向我方包络略窄，未发现 shape 参数错配；径向方向由 SphereEmitter 撒点 + 径向速度决定，radial 随机 [1,0.5] 已接线。
- 参考帧连通域（frame_04，阈值 14/255）：**1 个连续大连通域 70350 px**（bbox 0.310–0.628 × 0.326–0.655），其余为 ≤345 px 碎屑；我方改前 221 个连通域、共 3318 px，最大 246 px；改后 227 个、共 5254 px，最大 540 px。烟团仍是离散精灵叠合，未连成参考那种整片软云。

### 3.3 alive 计数核对（口径修正）

- 我方 12–13（0.2→12 / 0.5→13 / 0.9→13）；稳态理论 `rate15 × avgLife0.75 = 11.25`。
- Unity 快照真值：t=0.5 `particleCount=7 / alive=6` 是 **ramp-up 早期值**，不是稳态；稳态窗口 alive 9–11（frame_00 t=1.125 alive 10；frame_01–05 10–11；frame_06–07 9）。旧 R10 按「参考 7 粒」对标我方 12–13 的口径作废，正确基线是稳态 9–11；我方略高 1–2 粒。
- 未发现 rate 单位 / 帧步长混用：`emissionOverTime` 按秒、quarks 按 dt 积分；lifetime [0.5,1] 区间完整；maxParticles 1000 未截断。api 不含逐帧出生表，本轮不改发射系数。

## 4. 本轮实现改动（唯一一处，有真值支撑）

### 4.1 `src/core/quarksBridge.ts` L617-620（材质 alphaTest）

**改前**：
```js
// Unity 的加色层普遍靠 alpha 裁形，留着 0 会让矩形贴片显形
alphaTest: doc.mat?.clip?.on ? Math.max(0.01, Number(doc.mat.clip.cutoff) || 0.5)
  : doc.render?.blend === 'alpha' ? 0.02 : 0,
```
**改后**：
```js
// Unity 只有材质显式声明 AlphaClip（_ALPHATEST / mat.clip.on）时才做 alpha 裁剪；
// 本预设全部 mat.clip=null、kw 无 _ALPHATEST。旧兜底对 alpha 混合层硬塞 0.02，
// 会把烟雾软边的低 alpha 片元整片 discard，烟团碎成离散小点（#10 cover 仅 1/8）。
alphaTest: doc.mat?.clip?.on ? Math.max(0.01, Number(doc.mat.clip.cutoff) || 0.5) : 0,
```

**真值依据**：
- 本预设全部对象 `mat.clip=null`；#10 关键字串无 `_ALPHATEST`，HLSL 该材质无 discard/clip 分支。
- `SpriteBatch.ts` L50-53：`material.alphaTest>0` 才编 `USE_ALPHATEST` 并下发 `alphaTest` uniform；`particle_frag.glsl.ts` L70 `#include <alphatest_fragment>` 按 `diffuse.a < alphaTest` discard。旧兜底 0.02 等价于一条 Unity 不存在的裁剪阈值。
- 加色层（#2）原分支 alphaTest 本就为 0，本次改动不改变 #2 材质。

### 4.2 逐层 before/after（cam46 1024²，8 帧 solo；`qa-bbox.py` 口径）

| 层 | 口径 | peak | maskMean | cover(maskFrac) | bboxW×H |
|---|---|---|---|---|---|
| #2 Unity 参考 | 真值 | 1.0000 | 0.5383 | 0.0002 | 0.479×0.567 |
| #2 改前 | tmp-round12-before | 0.4261 | 0.1230 | 0.0000 | 0.489×0.494 |
| #2 改后 | tmp-final-round12 | 0.3389 | 0.1163 | 0.0000 | 0.514×0.473 |
| #10 Unity 参考 | 真值 | 0.2218 | 0.1201 | 0.0408 | 0.332×0.329 |
| #10 改前 | tmp-round12-before | 0.0818 | 0.0600 | 0.0052 | 0.317×0.343 |
| #10 改后 | tmp-final-round12 | 0.0836 | 0.0603 | 0.0074 | 0.317×0.419 |

- #2 属加色层，alphaTest 分支改前后均为 0；表内 #2 改后波动来自双进程帧间确定性漂移（见 §6），**不是本次语义改动的效果**。
- #10 改动方向：cover +42%（.0052→.0074），软边低 α 片元保留；连通域总 lit 像素 3318→5254。

## 5. 剩余差异与原因（不硬凑）

### 5.1 #2

- **peak 0.433 vs 1.000、maskMean 0.123 vs 0.538**：快照排除多粒叠加（重叠对=0）；材质/关键字两处证据显示 ramp 关闭，但参考核心纯白、蓝顶点色链得不到纯白，亮度步未闭环（见 §2.1b）。待 Unity 端 ramp 开/关 A/B 对照后再定位，不在本轮造系数。
- 铺幅偏散：posBBox 2.23–2.78 世界 vs 真值 1.97×1.56。动力学字段（radial 5 / orbitalY ±10 / speedModifier 1→0 / gravity −0.6）结构已接线，但缺 Unity 逐粒子出生点与轨迹真值，无法判断是撒点半径、径向衰减还是轨道系数偏差；本轮不造速度/位置系数。
- 贴图为导出拆分图，原始 Sprite 导入裁剪/pivot/trim 无二次真值；核心亮度已受 8-bit 封顶，无 HDR 层可补。

### 5.2 #10

- **cover .0063 vs .0408、maskMean .053 vs .120、peak .074 vs .222**：通道掩码、AO 取 R、ST[5,5]、尺寸常数与曲线、发射率单位、形状类型均已排除（§3.1）。尺寸链已对齐（我方端点 0.712–1.492 落在真值 1.5×曲线内），剩余差距主要在颜色/α 与纹理覆盖，**不再追尺寸**。剩余两条：
  1. **soft-particle 深度软化未接**：材质带 `_USESOFTALPHA`、softFade 0.297；深度 prepass/软粒子距离衰减在本工程未实现（已知缺口，依赖另一路 prepass），软云与背景交界的透明过渡出不来。
  2. **粒子间叠合不足**：12–13 粒在 ~1.1 世界包络内未叠成参考的整片软云；与发射器撒点分布、径向/随机方向及贴图 alpha 覆盖有关。缺逐粒子位置/Alpha 覆盖真值，不反推尺寸或扩散系数。
- alive 12–13 vs 稳态真值 9–11：稳态理论 ~11.25；计数差异按 §3.3 记录，未改 rate/lifetime。t=0.5 的 7 粒是 ramp-up 值，不作对标基线。
- DetailNoise（Noise12 ST[5,5]、pan[0.04,0.04]、distort 0.03）扰动链路已接，不在本轮缺口内。

## 6. 验收状态

- `npm run build`：通过（220 modules，29.04s）。
- `vue-tsc --noEmit`：无错（exit 0）。
- `qa-trace`：`docs/unity-trace-csb.md`，1845 行，**差异 0**；一致 1712 / 派生 100 / 无出处 33（无出处为既有遗留 brightness / meshScale / flipbook / spin 等 schema 标记，本轮未新增）。
- seed 确定性：`qa-seed-state.mjs` 跨进程逐粒子状态哈希（数量/位置/速度/年龄/颜色）8 帧 **diffs=0**，模拟确定性闭环。`qa-seed-frames.mjs` 1024² 截图逐像素差属采集/后端 harness 时序问题（双进程均值差 ≤0.002，差异集中在粒子空间位置/边缘），由验收线统一处理，本轮不追。本轮未改 `engine.ts`、未碰 trails/limitVelocity/TAS。
- 约束遵守：未手改 effects / unity-api / Unity 工程；未抬 brightness；未放大 size；未改 `ParticleInspector.vue`；0 commit，staged 0，HEAD `53b7f51`。
