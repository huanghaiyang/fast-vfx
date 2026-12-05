# holy_buff_crystals_aoe / Simple_StarDust_Noise —— Unity 侧运行时定案探针

- 探针脚本：`D:\unity-editor\projects\VFXRef\Assets\Editor\StarDustRuntimeProbe.cs`（Editor 探针，未改我方 `src/` 与任何 effects/unity-api 数值）
- 原始数据：`D:\sgames\fast-vfx\docs\unity-probe\stardust-runtime.json`
- 截图证据：`D:\sgames\fast-vfx\docs\unity-probe\stardust-runtime-shots\`
- 工程：`D:\unity-editor\projects\VFXRef`，prefab `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Demon VS Angels/Medium/Holy_Buff_Crystals_AoE.prefab`
- 探针时间：2026-11-27，batchmode 跑完已释放工程锁，无残留 `Tuanjie.exe` 批处理进程（仅余 Hub 启动器）。

## 1. 一句话结论

**Unity 侧不是真空。** 该系统在 02–07 帧运行时确有粒子（704 / 832 / 320 / 400 / 400 / 336），且全部落在 cam46 视锥内、屏幕 bbox 在画幅内、顶点色 alpha>0；参考帧 8 帧全空是**该层材质的 alpha-test clip（片元级裁剪）+ mask R 通道过暗/稀疏**把片元裁掉所致，**不是我方抓帧的时间基、机位或几何 clip 口径错误**。

- 时间基：无误。00/01 帧为空符合 `startDelay=1.5s` 门控；02 帧（t=1.875）起应有粒子。
- 机位 / 近远裁：无误。粒子视锥坐标 x≈0.32–0.36、y≈0.63–0.68、z≈53–55（near 0.05 / far 400），换不透明白材质后成片可见（bboxW≈0.49）。
- 几何 clip：排除。opaque 对照变体下粒子成片画出。
- 不可见根因（Unity 材质/Shader 侧）：材质 `Simple_StarDust_Noise_Add` 开 `_ALPHATEST_ON`，alpha 取 `_MainTex` 的 R 通道，阈值 `_Alpha_Clip_Threshold=0.5`；而 mask 贴图 R 通道均值 0.001、仅 0.2% 像素高于 0.106，最终 alpha 几乎全部低于 0.5 被裁。

## 2. 探针口径（复刻参考批渲链路）

- 帧循环（与 `BatchRenderVFX.RenderFrames` 一致）：逐系统 `Stop(true, StopEmittingAndClear)` → `Clear(true)` → `Simulate(t, withChildren:true, restart:true)`，快照后再 `Play(true)`。
- 时间基：span 5.00s，8 个等间隔采样点 `t = 5.00·(i+1)/8`：0.625 / 1.25 / 1.875 / 2.500 / 3.125 / 3.750 / 4.375 / 5.000。
- 机位 cam46（取 r0.md §4.2 记录的参考批渲实际命令参数）：position `[15.4109, 5.9866, 48.8013]`，target `[0, -3.26, 0]`，fov 46，1024²，near 0.05 / far 400，cullingMask -1，背景 `(0.02,0.02,0.03)`。
  - 注：任务备忘里另记一组 `[0,2.2,6.2] → [0,1,0]`，与参考批渲实际命令不一致；本探针以参考帧实际使用的 `[15.4109,5.9866,48.8013] → [0,-3.26,0]` 为准。
- 三变体对照渲染（仅非零帧）：`asIs` 原材质；`opaqueWhite` 换 URP Unlit 不透明白材质（绕过原材质，验证几何/机位）；`noAlphaClip` 原材质实例上关 `_ALPHATEST_ON` 并把阈值置 0（验证是否被 alpha test 裁掉）。
- 指标口径与 `tools/qa-lum.py` / `tools/qa-bbox.py` 一致：背景容差 12，cover=非背景像素占比，peak=最亮像素归一化值。

## 3. 逐帧数字表（16 个 `Simple_StarDust_Noise` 实例合计）

| frame | t (s) | particleCount 预Play | 预Play/PostPlay 一致 | 存活系统数 | 视锥内粒子 | asIs cover / peak | opaqueWhite cover / peak / bboxW | noAlphaClip cover / peak |
|---|---|---|---|---|---|---|---|---|
| 00 | 0.625 | 0 | 0 | 0 | 0 | —（无粒子，未渲染） | — | — |
| 01 | 1.250 | 0 | 0 | 0 | 0 | —（无粒子，未渲染） | — | — |
| 02 | 1.875 | 704 | 704 | 16 | 704 | 0.0000 / 0.0000 | 0.0396 / 1.0000 / 0.489 | 0.0196 / 0.9028 |
| 03 | 2.500 | 832 | 832 | 16 | 832 | 0.0000 / 0.0000 | 0.0502 / 1.0000 / 0.502 | 0.0096 / 0.6093 |
| 04 | 3.125 | 320 | 320 | 8 | 320 | 0.0000 / 0.0000 | 0.0386 / 1.0000 / 0.485 | 0.0105 / 0.6126 |
| 05 | 3.750 | 400 | 400 | 8 | 400 | 0.0000 / 0.0000 | 0.0403 / 1.0000 / 0.490 | 0.0113 / 0.5734 |
| 06 | 4.375 | 400 | 400 | 8 | 400 | 0.0000 / 0.0000 | 0.0405 / 1.0000 / 0.492 | 0.0114 / 0.5538 |
| 07 | 5.000 | 336 | 336 | 8 | 336 | 0.0000 / 0.0000 | 0.0408 / 1.0000 / 0.489 | 0.0110 / 0.6090 |

- 状态字段（快照）：`Simulate` 后 `isPlaying=false / isEmitting=false / isStopped=false / isPaused=true`；`Play(true)` 后 `isPlaying=true / isEmitting=true`，particleCount 不变。
- 07 帧分组：8 个变体 A 已死（count 0），8 个变体 B 各 42（合计 336）。
- 计数与发射模型自洽：变体 A 延迟 1.5s 后 burst 80、寿命 1.5s（存活窗 1.5–3.0s）；变体 B 延迟 1.5s 后 rate 25/s、寿命 2.0s（发射窗 1.5–4.7s）。02 帧 640(A)+64(B)=704；03 帧 640(A)+192(B)=832；04 帧起 A 全部死亡，仅余 B。

## 4. 静态配置（运行时实际值，逐实例见 JSON `configs[]`）

- 层级路径：`Holy_Buff_Crystals_AoE/DefaultHDParticleMaterial/DefaultHDParticleMaterial/Simple_StarDust_Noise`；`activeSelf=true`、`activeInHierarchy=true`；父级 PS 链 3 级壳层；**无子发射器关系**（`referencedAsSubEmitterBy=[]`，prefab 内无 `SubEmitterModule`）。
- 16 实例分两变体（各 8 个）：

| 变体 | duration | loop | playOnAwake | startDelay | startLifetime | startSpeed | rateOverTime | bursts | simulationSpace | maxParticles |
|---|---|---|---|---|---|---|---|---|---|---|
| A ×8 | 0.05 | false | true | 1.5 | 1.5 | 0 | 1 | @0s count 80，cycles 1 | Local | 1000 |
| B ×8 | 3.20 | false | true | 1.5 | 2.0 | 0 | 25 | 无 | Local | 1000 |

- Renderer：Billboard / View 对齐；`enabled=true`；sortingOrder -5；renderingLayerMask 1；GPUInstancing 关；自定义 mesh `UV_Distorted_PolarCords`（368 顶点）；bounds extents 1e-5（编辑态 Simulate 后未随粒子撑开），bounds center 视锥坐标 x=0.340 / y=0.655 / z=54.64，`inFrustum=true`。
- 材质 `Simple_StarDust_Noise_Add`（shader `Piloto Studio/UberFXSG`，renderQueue 3000）：
  - keywords：`_ALPHATEST_ON`、`_SURFACE_TYPE_TRANSPARENT`、`_ALPHATOMASK_ON`、`_DOUBLESIDED_ON`
  - blend：SrcBlend 5 (SrcAlpha) / DstBlend 1 (One)，ZWrite 0
  - `_Alpha_Clip_Threshold=0.5`；`_MainAlphaChannel=(1,0,0,0)`（alpha 取 R 通道）
  - 贴图：`_MainTex` / `_AlphaOverride` = `Simple_Star_Dust_Mask`（2048²）；`_DetailNoise` = `RainbowMirrorNoise`（256²）
- mask 贴图统计（PIL 离线采样 `Simple_Star_Dust_Mask.png`）：R 通道 min 0 / mean 0.001 / max 255，R>0.106 占比 0.002；A 通道全 255。即 R 通道是稀疏星点，绝大多数 texel 接近黑。
- Shader alpha 链（`docs/uberfxsg.hlsl` 1065–1102 行）：采样 `_MainTex` → 通道选择取 R → ×alphaOverride（`_USEALPHAOVERRIDE=0`，即 ×1）→ ×softFade/erosion → ×顶点色 A → `surface.Alpha`；`AlphaClipThreshold=_Alpha_Clip_Threshold(0.5)`。

## 5. 不可见原因定位（三变体 + 对照）

| 对照 | 结果 | 说明 |
|---|---|---|
| asIs（原材质） | 02–07 帧 cover 0.0000 / peak 0.0000，全背景 | 与参考 solo 帧一致（参考 8 帧 meanLum 0.0205、brightFrac 0） |
| opaqueWhite（换不透明白 Unlit） | cover 0.0386–0.0502，peak 1.0，bboxW≈0.49 | 粒子几何、位置、机位全部正确，成片画出；排除几何 clip / 机位 / 近远裁 |
| noAlphaClip（原材质关 alpha test、阈值 0） | cover 0.0096–0.0196，peak 0.55–0.90 | 去掉 alpha test 后稀疏星点可见；剩余暗度来自 mask R 通道本身暗 + 变体 B 顶点 alpha≈0.199 |
| 兄弟层 `Fire_Flames_Green_add_soft`（30 粒子，asIs） | cover 0.000757，peak 1.0，单点可见 | 探针相机/RT/材质链路对其他层正常出图 |
| 调试立方体（目标发射器位置，不透明白） | cover 0.0583，peak 0.999，bboxW 0.591 | 不透明几何在本探针链路下正常渲染 |

结论：粒子在 CPU 侧存在、位置正确、视锥内；原材质下被 alpha-test 按 0.5 阈值成片裁掉。noAlphaClip 仅恢复稀疏暗星，说明除 clip 外，mask R 通道稀疏/暗与变体 B 低顶点 alpha 也压低了可见度。

## 6. 口径排除清单

- **时间基**：排除。00/01 空 = delay 1.5s 门控（t=0.625/1.25 < 1.5）；02 起非零，采样点与参考 span 5.00s / 8 等间隔一致。
- **机位**：排除。粒子 viewport x 0.32–0.36、y 0.63–0.68，z≈53–55；bounds center 入画；opaque 变体 bboxW≈0.49 落在画幅内。
- **近远裁 / 层级 / 激活**：排除。near 0.05 / far 400；layer 0，camera cullingMask -1；`activeInHierarchy=true`、`renderer.enabled=true`。
- **子发射器未触发**：排除。该系统不是任何父级的 sub-emitter，自身 emission enabled，burst/rate 运行时即发射。
- **几何被裁**：排除。opaqueWhite 变体成片可见。
- **剩余差异（另一议题，不在本探针范围）**：我方 FastVFX 侧该层仅 8 实例（ours16 solo：meanLum 0.0362、brightFrac 0.0001），Unity CPU 侧为 16 实例（A 8×burst80 + B 8×rate25/s）；实例数/发射量 parity 与 alpha/贴图通道复刻需另行核对。

## 7. 复跑命令

```powershell
& "D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe" `
  -batchmode -quit `
  -projectPath "D:\unity-editor\projects\VFXRef" `
  -executeMethod StarDustRuntimeProbe.Dump `
  -probeOut "D:\sgames\fast-vfx\docs\unity-probe" `
  -logFile "D:\sgames\fast-vfx\docs\unity-probe\stardust-runtime.log"
```

可选参数（均有默认值）：`-probePrefab <path>`、`-probeSystem <name>`、`-probeFrames 8`、`-probeSpan 5.0`、`-probeRes 1024`、`-probeCam x,y,z`、`-probeTarget x,y,z`、`-probeFov 46`。

## 8. 证据路径

- 原始 JSON：`D:\sgames\fast-vfx\docs\unity-probe\stardust-runtime.json`
- 截图目录：`D:\sgames\fast-vfx\docs\unity-probe\stardust-runtime-shots\`
  - `stardust_frame_02..07.png`（asIs，全背景）
  - `stardust_frame_02..07_opaque.png`（不透明白对照，成片可见）
  - `stardust_frame_02..07_noclip.png`（关 alpha test，稀疏暗星）
  - `sibling_asIs.png` / `sibling_opaque.png`（兄弟层 Fire_Flames 对照）
  - `probe_debugcube.png`（不透明立方体 + 全场景链路对照）
- 参考 solo 帧（Unity 批渲）：`D:\sgames\fast-vfx\docs\unity-ref\holy_buff_crystals_aoe_solo_cam46\Simple_StarDust_Noise\`
- 我方帧：`D:\sgames\fast-vfx\tmp-holy_buff_crystals_aoe-ours16\`、`...-ours5\`
- 材质资产：`D:\unity-editor\projects\VFXRef\Assets\Piloto Studio\Materials\Holy\Simple_StarDust_Noise_Add.mat`
- mask 贴图：`D:\unity-editor\projects\VFXRef\Assets\Piloto Studio\Textures\Simple_Star_Dust_Mask.png`
- Shader 源码转储：`D:\sgames\fast-vfx\docs\uberfxsg.hlsl`
- 探针日志：`D:\sgames\fast-vfx\docs\unity-probe\stardust-runtime.log`

## 9. 边界与备注

- 本探针只读取运行时状态与临时替换材质（实例级，不写资产）；未改动 `D:\sgames\fast-vfx\src\` 下任何渲染代码，未改 effects/unity-api 任何数值。
- 探针早期迭代曾把非目标系统一并 `Stop/Clear(withChildren:true)`，连带清掉同父级目标粒子；最终版已修正为仅关渲染器（与参考 `-vfxSolo` 口径一致），上表数字来自最终版运行。
- 工程锁 `Temp/TuanjieLockfile` 已释放；批处理结束后无残留 `Tuanjie.exe`（仅 Hub 启动器进程）。

## 10. r75 追加：P2-4「age/seed 槽」前提证伪 + 我方同口径实测

### 10.1 Unity 材质/HLSL 真值（静态，无需运行时）
- 材质 `Simple_StarDust_Noise_Add.mat`（guid `b40f9d849d6511949b2ca94ec42fa664`）：
  - `_USEUVOFFSET=0`、`_USERAMP=0`、`_Desaturate=0`、`_MultiplyNoiseDesaturation=0`、`_Fresnel=0`、`_USEALPHAOVERRIDE=0`、`_USESOFTALPHA=0`
  - `_AlphaClip=1` / `_Alpha_Clip_Threshold=0.5` / `_AlphaCutoff=0.106`、`_SrcBlend=5` / `_DstBlend=1`（加法）
  - `_MainAlphaChannel=(1,0,0,0)`（alpha 取 `_MainTex` R）、`_MainTexturePanning=(0,0.01)`、`_v_speed=-1.2`
- `docs/uberfxsg.hlsl` 全文检索：**无 `_v_speed` / `_u_speed` 引用**，只有 `_MainTexturePanning`（走 `_Time` 平移）与 `_Alpha_Clip_Threshold`。
- ⇒ 该系统的 alpha 链 = `tex.R × 顶点色A × alphaOverride(关=1)`，`discard < 0.5`；**不存在 age/seed 槽消费**。P2-4 原立项前提（"实例布局缺 age/seed 槽导致差异"）在真值上不成立。

### 10.2 我方 8 帧实测（`regression-capture.mjs holy_buff_crystals_aoe <dir> Simple_StarDust_Noise`，seed=1234，1024²，默认 8 帧）
- solo 命中 **16/16** 实例（与 Unity 16 实例布局一致：A×8 burst80 + B×8 rate25/s）。
- 口径同 `regression-metrics.py`（BG=(0.02,0.02,0.03) 容差 12）：

| 指标(8 帧均值) | 我方 | Unity solo 参考 | 差 |
|---|---|---|---|
| meanLum | 0.020488 | 0.020457 | +3.1e-5 |
| cover | 4.6e-5（合计 ~48 px） | 0.000000 | +4.6e-5 |
| bright60 | 4.6e-5 | 0 | +4.6e-5 |
| peak | 0.671 | 0 | — |

- 逐帧：两侧 00/01 帧均为空（`startDelay=1.5s` 门控一致）；我方 02–06 帧各有 ~5–8 个高亮星点像素（mask R>0.5 的稀疏星点过 clip），Unity 全帧为 0。
- 结论：**P2-4 已实质闭合**，残余仅为 colorOverLife alpha 微差导致的 ~48 px 星点（0.15% 量级），不按 §9.3 做无真值系数调整。
- 证据：`docs/unity-probe/regression-ours/holy-stardust/`；Unity 参考：`docs/unity-ref/holy_buff_crystals_aoe_solo_cam46/Simple_StarDust_Noise/`。

## 11. r75 追加：age / seed 通道配置逐项真值

> 探针：`Custom1StreamProbe.Dump`（VFXRef，`GetCustomParticleData` 读运行时 Custom1）
> 命令：`-csPrefab Holy_Buff_Crystals_AoE -csTimes 1.55,1.6,1.65,1.8,2.1,2.6,2.9`
> 产物：`docs/unity-probe/custom1-streams-holy.json`（281 系统全量；本节只摘 16 个 StarDust）

### 11.1 静态配置（281 系统全量统计）

| 项 | 真值 | 说明 |
|---|---|---|
| `CustomDataModule` | 281/281 存在；StarDust 16/16 `enabled=1`、`mode0=1`（Vector）、`vectorComponentCount0=4` | 与 `custom1-streams-silver.json` 的 `mode1:"Vector"` 交叉一致 |
| `m_VertexStreams` | 236 个 `0001030422`（Position/Normal/Color/UV/**Custom1XYZW**）、45 个 `00010304`（无 Custom1） | 16/16 StarDust 都在 236 内 → shader 的 `IN.uv0.z` 确为 Custom1.x |
| 模块/流一致性 | **0 处**「模块 enabled 但渲染器无 Custom1 流」 | 45 个无流系统同时 `enabled=0`，Unity 侧无错配 |
| `autoRandomSeed` / `randomSeed` | 281/281 `autoRandomSeed=1` / `randomSeed=0` | Unity 每次 Play 自取随机种子；`src/` 全文 **0 处**消费这两个字段 |

### 11.2 Custom1 曲线真值（16 系统两组）

| 组 | 系统数 | Custom1.x（颜色链 `rgb ×= x+1`） | Custom1.y（dissolve 阈值） | z / w |
|---|---|---|---|---|
| A | 8（idx 13/46/79/112/145/178/211/244） | Curve，`curveMultiplier=300`；键 `(0.0220,0.0837)→(0.0230,1)→(1,0)` | Curve，`mult=2`；`(0,1)→(0.0486,0.55)→(1,1)` | Constant 0 |
| B | 8（idx 33/66/99/132/165/198/231/264） | Curve，`curveMultiplier=1200`；键 `(0,0.0188)→(0.4912,1)→(1,0)` | Curve，`mult=2`；`(0,1)→(0.0505,0.44)→(0.867,0.50)→(1,1)` | Constant 0 |

运行时逐粒子 x（组内所有粒子同值；A 组同为 burst 80、同年龄）：

| 时刻 t | 归一化年龄 | A 组 x（mult 300） | B 组 count / xMean / xMax |
|---|---|---|---|
| 1.55 | ~0（刚出生） | 25.11 | 0 |
| 1.60 | 0.067 | 280.02 | 2 / 57.1 / 91.6 |
| 1.65 | 0.100 | 263.33 | 3 / 91.6 / 160.6 |
| 1.80 | 0.200 | 204.38 | 7 / 228.6 / 432.5 |
| 2.10 | 0.400 | 122.74 | 14 / 486.7 / 879.6 |
| 2.60 | 0.733 | 43.81 | 27 / 766.2 / 1200.0 |
| 2.90 | 0.933 | 12.42 | 34 / 840.7 / 1199.9 |

- ⇒ 结论 1（**age 通道**）：Unity 的 Custom1.x = `AnimationCurve(归一化寿命) × curveMultiplier`，按粒子年龄逐帧求值；A 组粒子同年龄故同值，B 组随发射时间铺开。**该通道改的是 RGB 亮度，不参与 alpha / clip / coverage**（`_MainAlphaChannel=(1,0,0,0)`）。
- ⇒ 结论 2（**seed 通道**）：本材质 Custom1 为 Curve 模式（y 也是 Curve），**无逐粒子随机**，`autoRandomSeed` 不影响 Custom1；`randomSeed` 在 Web 侧完全未消费（库内全局 RNG 由 `?seed=1234` 决定）。
- ⇒ 结论 3（z/w）：Constant 0；`uv0.w` 只在 `UBERFX_DISSOLVE` 分支被读，本材质 keyword 不含 dissolve ⇒ y/z/w 均不参与视觉。

### 11.3 Web 消费链（已接通，无需补数据）

1. `unityLibrary.ts` L413 `mergeCustomData(apiRaw, apiFile)`：api dump 无 `customData` 时从 `public/unity-presets/customdata/<slug>.json` 按 `idx` 补（holy 侧表 281 条与 dump 同序），**StarDust 的 x/y 曲线来自该侧表**。
2. `unityDocFromApi.ts` L886-897：`custom1Component()` 保留 mode / multiplier / 关键帧 `[t,v]`（**丢弃 in/out slope**）。
3. `quarksBridge.ts` L82-92 `bakeCustom1()`：按归一化寿命采 33 点（`C1_STEPS`），`evalCustom1 = multiplier × 采样值`。
4. `BaseSpriteBatch.ts` L174-178：逐粒子按 `age/lifetime` 查表写 `custom1` attribute；`tile_fragment.glsl.ts` L129 `rgb *= (vCustom1.x + 1.0)`。

浏览器内直接回读（5277，`?seed=1234`，holy preset）：
- `S.doc.objects` 中 16 个 StarDust 均带 `custom1`（xMult=300 / 1200、xMode=Curve、keys 与侧表一致）。
- 引擎运行时 `runtimes.get(id).group.children[2].system.uberfxCustom1.xTable` 为 33 点，实测 `[0]=25.109`、`[8]=230.302`、`[16]=153.535`、`[24]=76.767`、`[32]=0` —— 正是 Web 线性采样表（t=0.25/0.5/0.75 处），证明确实逐粒子生效。

与运行时真值一致的部分：乘率量级（300 / 1200）、年龄驱动、A/B 两组初值与峰值均对上。

### 11.4 唯一语义差：线性插值 vs Unity Hermite（本材质像素不可见）

- Web 的 `sampleC1Keys()` 用**线性插值**，Unity 用 **Hermite（含序列化 in/out slope）**。用侧表 slope 复算 Hermite 与运行时 x 吻合（如 t=2.1 归一化 0.4 → Hermite=118.4 vs Unity 122.7；t=2.9 → 10.4 vs 12.4，差异来自年龄估计误差）。
- 相对误差随寿命增大：`L/H` 从 1.01（t=0.03）升到 **2.00×（t=0.84）**；即 Web 在中后段把 x 高估最多 1 倍。
- 但 StarDust 掩膜 `Simple_Star_Dust_Mask` 的星点像素 R=G=B∈[0.502,1]（mean 0.82），过 clip 的像素基色 ≥0.5，乘 `(x+1)≥13` 后**两侧都必然饱和**；因此 §10.2 的 meanLum / cover / bright60 对插值差不可见。**不构成 P2-4 回归，也不按 §9.3 做无像素收益的改动。**
- 影响面（若将来修）：全库 653 preset / 10300 系统含 Curve 型 Custom1.x；高倍率（25/100/500/1200）占多数，与 StarDust 同属饱和型；低倍率（≤5）或非线性曲线才可能出可见差。若修，需带 slope 的 Hermite + `?legacyCustom1Linear=1` 回退，并按 preset 逐层 A/B。

### 11.5 顶点流门控（潜在缺口，本 prefab 无风险）

- Web 只按 `customData.enabled` 决定是否烘表，**不读 renderer 的 `m_VertexStreams`**；而 Unity 只有在启用 `Custom1XYZW` 时 `uv0.zw` 才是 Custom1，否则为 0（`×(0+1)=1`）。
- holy prefab 内模块与流严格一致（0 错配），故本材质无影响；api dump 的 `render` 不含 streams 字段，其他 preset 若存在「模块 enabled、流未启用」的组合，Web 会过度应用 Custom1 —— 记为潜在缺口，需全库 prefab 扫描后才能定论。
