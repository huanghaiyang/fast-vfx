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
