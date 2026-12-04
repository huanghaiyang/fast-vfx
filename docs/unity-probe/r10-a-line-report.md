# 第十轮 A 线：#9 / #2 / #10 渲染语义核对报告

> 口径：cam46 固定机位 `[0,2.2,6.2]→[0,1,0]` fov46，1024²，seed=1234，8 帧；solo 单层可见。
> 本轮只动渲染语义（`quarksBridge.ts` / shader），**未改 `src/core/engine.ts`**，未碰右侧面板；0 `git add`/`commit`。
> 探针原始输出：`tmp-probe-r10.json`；本轮采集帧：`tmp-final-round10/`（与 R9 同源，seed 8 帧 0 差）。

## 1. 结论摘要

- 三层的**顶点色、通道掩码、AO 通道、ST 平铺、混合因子、mesh 包围盒**经运行时探针逐项核对，与 HLSL 真值一致；§6.5 旧表中「#2/#10 顶点 RGB 偏低（=startColor²）」是早期探针口径，本轮复测 `p.color` RGB 已等于 startColor，该衰减点不存在于当前代码。
- 本轮**未发现可在不造假前提下补齐的片元/通道缺陷**；剩余差异集中在：粒子动力学铺幅/末段尺寸、未落地的软粒子深度软化、以及导出贴图自身的核心亮度/形状（无 Unity 侧二次真值可标定）。未手改任何 effects 数值、未抬 brightness。
- 构建：`vue-tsc --noEmit` 无错；`vite build` 通过；seed=1234 1024² 两独立进程 8/8 帧 MAE 0 / maxDiff 0 / diffPx 0。

## 2. 运行时探针事实（t=0.2 / 0.5 / 0.9，我方实测）

| 层 | 时刻 | alive | 顶点 RGBA（均值） | startColor | sizeMean x/y/z | 位置包围盒 x/y/z |
|---|---|---|---|---|---|---|
| #2 Radial_Flare2_add | 0.2 | 16 | 0.401,0.542,0.670, **0.637** | 0.401,0.542,0.670,1.000 | 0.019 / 0.019 / 0.019 | 2.804 / 2.550 / 2.755 |
| #2 | 0.5 | 15 | 0.401,0.542,0.670, **0.642** | 同上 | 0.018 / 0.018 / 0.018 | 2.378 / 2.342 / 2.348 |
| #2 | 0.9 | 16 | 0.401,0.542,0.670, **0.604** | 同上 | 0.019 / 0.019 / 0.019 | 2.174 / 2.501 / 2.492 |
| #9 CS_Trail_Wind_soft | 0.2 | 7 | 0.373,0.495,0.632, **0.937** | 0.373,0.495,0.632,1.000 | 0.452 / 0.090 / 0.452 | 0 / 0 / 0（共点） |
| #9 | 0.5 | 7 | 0.373,0.495,0.632, **0.853** | 同上 | 0.500 / 0.100 / 0.500 | 0 / 0 / 0 |
| #9 | 0.9 | 7 | 0.373,0.495,0.632, **0.859** | 同上 | 0.495 / 0.099 / 0.495 | 0 / 0 / 0 |
| #10 Smoke_loop…_soft | 0.2 | 13 | 0.538,0.577,0.585, **0.034** | 0.538,0.577,0.585,0.063 | 0.931 / 0.931 / 0.931 | 0.962 / 0.879 / 0.728 |
| #10 | 0.5 | 12 | 0.538,0.577,0.585, **0.031** | 同上 | 1.019 / 1.019 / 1.019 | 1.029 / 0.984 / 0.894 |
| #10 | 0.9 | 12 | 0.538,0.577,0.585, **0.031** | 同上 | 1.051 / 1.051 / 1.051 | 1.451 / 1.004 / 0.524 |

探针 uniform / 贴图（t=0.5）：

| 层 | uChannel | uAlphaCh | uAlphaOv | 主贴图（w×h, meanRGB, meanA） | AO 贴图 | main repeat |
|---|---|---|---|---|---|---|
| #2 | [1,1,1,0] | [0,0,0,1] | null | flare1_flare2 2048², 0.049, 1.000 | 无 | [1,1] |
| #9 | [1,1,1,0] | [1,0,0,0] | [1,0,0,0] | Tx_Noise_31 512², 0.268, 1.000 | Gradient_Quad02_nomipmap 512², 0.524 | [1,0.2] |
| #10 | [1,1,1,0] | [1,1,1,1] | [1,0,0,0] | Tx_Noise_18 512², 0.494, 1.000 | Smoke_loop_thingy_alpha 4096², 0.222 | [5,5] |

#9 mesh 几何（探针）：`geoBBox=[1.601, 1.987, 2.871]`，= meshBounds `[1.60053,1.98719,1.435748]` 的 xy × `lengthScale=2`（Z 轴）；顶点 1116，与 SpiralMesh 一致。

## 3. 通道 / 尺寸链对照表（Unity 贴图·通道 → HLSL 行号 → 我方实现 → 核对）

### 3.1 #2 Radial_Flare2_add（加色 SrcAlpha/One）

| 环节 | Unity 真值 / HLSL | 我方实现 | 核对 |
|---|---|---|---|
| 主贴图 | `flare1_flare2` 2048²，ST [1,1]，pan [0,0]（HLSL L857、L854-856） | `tex_u_flare1_flare2`，repeat [1,1]（`quarksBridge.ts` L594-606） | ✓ |
| RGB 通道 | `_MainTextureChannel=[1,1,1,0]`，ChannelPicker 逐分量乘掩码（HLSL L862-865 / L536-561） | `tile_fragment.glsl.ts` L32 `texelColor.rgb * uChannel.rgb` | ✓ 逐分量，非求和 |
| Alpha 通道 | `_MainAlphaChannel=[0,0,0,1]` 取 A，ChannelPickerAdd `saturate(dot(rgba,mask))`（HLSL L1070-1073 / L702-721） | L33 `chA = saturate(dot(texelColor.rgba, uAlphaCh))` | ✓ |
| AO 贴图 | null（无 `_USEALPHAOVERRIDE`） | `texAlpha=null`，无 AO 分支 | ✓ |
| 顶点色 | startColor RGB(0.401,0.542,0.670) α1.00；colorOL α 钟形（L959-960 RGB、L1085-1090 A） | 探针顶点 RGB=startColor，A 0.604-0.642（真值 0.665） | ✓ RGB；A 接近 |
| 混合 | f_SrcBlend=5 SrcAlpha / f_DstBlend=1 One，加色；无 premultiply 关键字 | `blendingOf` L498-505 CustomBlending SrcAlpha/One，`premulAdd=false` | ✓ |
| 粒子分布 | Sphere r0.85；radial 常数 5 向外；orbitalY 随机 ±10；speedModifier 1→0；startSpeed 0~1 | VelocityOverLife（L728-791）：径向单位向 ×r、轨道 `ω×r`、speedModifier 曲线、保留基础速度 | 结构 ✓；铺幅见 §5 残留 |

### 3.2 #9 CS_Trail_Wind_soft（加色 SrcAlpha/One，Mesh SpiralMesh）

| 环节 | Unity 真值 / HLSL | 我方实现 | 核对 |
|---|---|---|---|
| 形状 | Hemisphere r=0.0001 退化成点，速度全 0；铺幅来自 SpiralMesh 渲染尺寸 | 粒子共点 `posBBox=0`；mesh 模式挂 `spiral_e6a480.bin` | ✓ 未补 orbitalOffset（真值不存在） |
| 尺寸乘法链 | meshBounds `[1.60053,1.98719,1.435748]` × startSize(mode0 常数 1) × size3D（sizeY max 0.2 / sizeZ max 1）× lengthScale 2 | 几何 `geoBBox=[1.601,1.987,2.871]`（Z=1.436×2）；实例 size `[0.5,0.1,0.5]`（Y=0.2×X）；size3D 接线 L662-670 | ✓ 链上各因子在位；轴映射歧义见 §5 |
| 主贴图 | `Tx_Noise_31` 512²，ST [1,0.2]，pan [-0.5,0] | repeat [1,0.2]，pan 透传 userData | ✓（0.2 来自材质 mainTex.st 真值，非 sizeY 误挂） |
| RGB 通道 | `[1,1,1,0]` | 同 #2 逐分量 | ✓ |
| Alpha 通道 | `_MainAlphaChannel=[1,0,0,0]` 取 R | L33 R 通道 | ✓ |
| AO | `Gradient_Quad02_nomipmap`，`_AlphaOverrideChannel=[1,0,0,0]` 取 R；raw uv0 采样（HLSL L1039/L1048、L1075） | `uAlphaMap` 用 `vRawUv`（`tile_vertex.glsl.ts` L3），L37 `dot(...,uAlphaOv)` 取 R | ✓ AO 走未变换 raw uv0 |
| 顶点色 | startColor RGB(0.373,0.495,0.632) α1.00；colorOL α 键 [0,0]→[1,0.04]→[0.9,0.72]→[0,1] | 探针顶点 RGB=startColor，A 0.853-0.937（真值 0.845） | ✓ |
| 混合 | 5/1 加色 | CustomBlending SrcAlpha/One | ✓ |

### 3.3 #10 Smoke_loop_flipbook…_soft（透明 SrcAlpha/OneMinusSrcAlpha）

| 环节 | Unity 真值 / HLSL | 我方实现 | 核对 |
|---|---|---|---|
| 主贴图 | `Tx_Noise_18` 512²，ST [5,5] 平铺（HLSL L854-856 / L1044 scaleTranslate） | repeat [5,5]，RepeatWrapping | ✓ |
| RGB 通道 | `[1,1,1,0]` | 逐分量乘掩码 | ✓ |
| Alpha 通道 | `_MainAlphaChannel=[1,1,1,1]`：R+G+B+A 求和后 `saturate` 标量（HLSL L1071-1073 / L702-721） | L33 `saturate(dot(rgba, ones))`，先求和再 saturate，非逐分量饱和 | ✓ 公式一致 |
| AO | `Smoke_loop_thingy_alpha2025-05-30` 4096²，`_AlphaOverrideChannel=[1,0,0,0]` 取 R；raw uv0 | 4096² AO 挂 `uAlphaMap`，`vRawUv` 采样，R 通道 | ✓ |
| DetailNoise | `Tx_Noise_12` ST [5,5] pan [0.04,0.04]，扰动强度 0.03 | `uDistortMap/uDistortST/uDistortPan`（第九轮已落地） | ✓ |
| 顶点色 | startColor RGB(0.538,0.577,0.585) α0.0627；colorOL RGB 恒白、α 钟形 0→0.998@0.443→0 | 探针顶点 RGB=startColor，A 0.031-0.034（真值 0.027） | ✓ RGB；A 略高 |
| 混合 | 5/10 透明 | `blendingOf` L492-493 NormalBlending | ✓ |
| 粒子分布 | Sphere r0.5；radial 随机 0.5~1；speedModifier 1→0.0278；orbital 0 | VelocityOverLife 径向随机 + 减速曲线 | 结构 ✓；铺幅/末段尺寸见 §5 |

## 4. 指标对照（cam46 1024²，8 帧均值；bbox 为 8 帧最大包络）

### 4.1 Solo 三层（我方 R10 baseline `tmp-final-round10/solo/` vs Unity `docs/unity-ref/1_speed_buff_loop_solo_cam46/`）

| 层 | 口径 | meanLum | bright>60 | cover(maskFrac) | maskMean | peak | bbox W×H |
|---|---|---|---|---|---|---|---|
| #2 Radial | Unity | 0.0206 | 0.0001 | 0.0002 | 0.5383 | 1.0000 | 0.479×0.567 |
| #2 Radial | 我方 R10 | 0.0362 | 0.0000 | 0.0000 | 0.1223 | 0.4152 | 0.530×0.560 |
| #9 CS | Unity | 0.0237 | 0.0045 | 0.0196 | 0.1771 | 0.9851 | 0.297×0.336 |
| #9 CS | 我方 R10 | 0.0365 | 0.0001 | 0.0054 | 0.0845 | 0.4553 | 0.235×0.274 |
| #10 Smoke | Unity | 0.0253 | 0.0003 | 0.0408 | 0.1201 | 0.2218 | 0.332×0.329 |
| #10 Smoke | 我方 R10 | 0.0367 | 0.0000 | 0.0052 | 0.0600 | 0.0818 | 0.317×0.343 |

### 4.2 全幅

| 口径 | meanLum | bright>60 |
|---|---|---|
| Unity | 0.0768 | 0.0897 |
| 我方 R10 | 0.0645 | 0.0073 |

### 4.3 其余四层存档（R10 baseline，未在本轮范围）

| 层 | cover | maskMean | peak | bbox W×H |
|---|---|---|---|---|
| #3 FuzzAlpha | 0.0910 | 0.0619 | 0.0981 | 0.871×0.282 |
| #7 Wind_Blade | 0.1056 | 0.0834 | 0.4010 | 0.578×0.648 |
| #8 Shockwave | 0.1919 | 0.0862 | 0.2674 | 0.623×0.659 |

> R8→R9 变化已在第九轮验收（distortion 分支落地、bbox 口径改 8 帧最大包络）；本轮源码相对 R9 **零语义改动**，上表我方列与 R9 采集值一致。

## 5. 剩余差异与原因（不硬凑）

### #2 Radial_Flare2_add — peak 0.415 vs 1.000，maskMean 0.122 vs 0.538
- **顶点/通道链无衰减**：探针顶点 RGB=startColor、A 0.604-0.642，贴图 2048² 中心近白、A=1，混合 SrcAlpha/One。按片元模型单粒峰值 ≈ vColor.B × texel × vColor.a ≈ 0.67×1×0.64 ≈ 0.43，与我方实测 0.415 自洽；Unity 单点 peak 1.0 需要多粒在同一像素叠加，或贴图核心存在 HDR/更亮的压缩形态。
- **铺幅偏大**：我方 posBBox 2.38×2.34（t=0.5），真值 1.966×1.557；粒子数 15-16（真值 14/13）。铺得更散 → 同像素重叠更少 → 峰值更低。径向 5 + orbitalY ±10 + speedModifier 曲线结构已接，但方向采样/初速（startSpeed 0~1）的逐粒子分布无 Unity 级逐粒子真值，不编系数微调。
- **贴图核心亮度**：`flare1_flare2.png` 是导出拆分图，原始 Sprite 导入裁剪/pivot/trim 无二次真值；mask 兄弟文件按 `alphaIsTransparency=false` 判定不应回切（§3.1）。

### #9 CS_Trail_Wind_soft — peak 0.455 vs 0.985，cover 0.0054 vs 0.0196，bbox 0.235×0.274 vs 0.297×0.336
- **几何包围盒已对齐**：geoBBox xy = meshBounds，Z = bounds.z × lengthScale 2；实例 size X/Z=0.5、Y=0.1（sizeY 0.2）；粒子共点，铺幅=单粒子足迹。
- **size3D 轴映射歧义（未强行改）**：真值足迹 y= bounds.y × currentSize × localScale（未被 0.2 压扁），我方把 sizeY=0.2 压到实例局部 Y 轴。SpiralMesh 原生三轴均为非薄轴（span 160/198/143），无法从现有真值判定 Unity 把 sizeY=0.2 映射到哪条局部轴；改轴置换需要 Unity 侧 mesh 局部轴/朝向探针，本轮不动。
- **localScale 0.5 未进变换**：api `localScale=[0.5,0.5,0.5]`、`lossyScale=[1,1,1]`；转换器按既有跨 preset 决策取 `lossyScale`（`unity-apply-api.mjs` L236-240），transform.scale 落 1。§6.2 足迹分解用的是 localScale 0.5。换缩放基例会影响全部 preset，需单独一轮在 Unity 侧核对 ParticleSystem ScalingMode=Local 的实际缩放依据，本轮不翻转。
- 软粒子/边缘软化依赖深度 prepass（另一路在做），本轮显式未假接。

### #10 Smoke — cover 0.0052 vs 0.0408，maskMean 0.060 vs 0.120，peak 0.082 vs 0.222
- **片元链与 HLSL 逐段一致**：Noise18 ST5,5 平铺、MainAlpha 四通道求和 saturate、AO 4096² R 通道 raw uv0、顶点 RGB=startColor；探针贴图均值 Noise18 RGB 0.494、AO R 0.222，与库内文件一致。
- **末段尺寸偏小**：我方 sizeMean 0.93→1.05，真值 1.016→1.380（sizeOL 0.451→1 长大）；位置铺幅 x 1.03（真值 0.537）偏宽、y 0.98（真值 0.801）接近；alive 12-13（真值 t0.5=7）。覆盖不足不是单一 alpha 问题，尺寸/铺幅/计数共同作用；径向随机 0.5~1 与 speedModifier 1→0.0278 结构在位，逐粒子分布无真值标定。
- **未落地项**：软粒子深度软化（`_USESOFTALPHA` 边缘软化，非相机深度 soft particle）；Detail Noise 扰动已接。烟幕主体的连续软团形态还依赖上述未落地项与贴图 AO 的细节密度，本轮不抬 brightness 补偿。

## 6. 约束核验

- 未改 `src/core/engine.ts`；未改 `src/core/particles.ts` 等既有源码；本轮仅新增/复用探针工具 `tools/qa-probe-r10.mjs`、`tools/qa-tex-inspect.py`（未入库）。
- 未手改 `effects/*.vfx.json` / `unity-api/*.json` / Unity 工程；未调任何视觉常数、未抬 brightness、未放大 size。
- 0 `git add` / `commit`；`docs/**/*.png` 仍走 gitignore。
- typecheck 无错；`vite build` 通过；seed=1234 1024² 两进程 8/8 帧 MAE 0 / maxDiff 0 / diffPx 0。

## 7. 产物路径

- 本轮采集帧：`tmp-final-round10/full/`、`tmp-final-round10/solo/<系统名>/frame_00..07.png`
- R9 对照条带（与本轮 baseline 同源有效）：
  - `docs/cmp-csb-r9-full.png`
  - `docs/cmp-csb-r9-solo-Radial.png` / `-Smoke.png` / `-Wind.png` / `-CS.png` / `-Shockwave.png` / `-Fuzz.png`
- 探针原始 JSON：`tmp-probe-r10.json`
