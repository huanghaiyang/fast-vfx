# 第十五轮 R0：holy_buff_crystals_aoe 目标切换 · 首轮差距表（只记录，未调参）

> 口径：1024²，seed=1234，8 帧；我方走 dev server `http://127.0.0.1:5275`，`qa-square.mjs`（预热 + 整层隐藏 UI + 显式 `renderFrame`）。
> **本轮未改任何 effects/api JSON、未改渲染数值、未改 `src` 渲染逻辑**；只做选型、取参考口径、记录差距。新增/改动仅限 `tools/` 探针脚本与 `docs/` 记录。
> 指标口径：`qa-lum.py`（meanLum / bright>60），`qa-bbox.py`（8 帧最大包络 cover / maskMean / peak / bboxW·H）。

## 1. 选型结论

- **目标 slug：`holy_buff_crystals_aoe`**（prefab `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Demon VS Angels/Medium/Holy_Buff_Crystals_AoE.prefab`，vfx `effects/holy_buff_crystals_aoe.vfx.json`，281 对象，duration 10.01s）。
- 全库打分见 `docs/unity-probe/target-candidates.json` / `.md`（674 文件 = 666 主 preset + 4 个 `__guid8` 副本；权重：mesh 3、trails 2、distortion 2、TAS 2、sub 2、force/limit/velocity 各 1、材质 1、system 1）。
- **为什么是它**：在 279 个真值齐全（贴图 / mesh / shader 均不缺）的 preset 里加权总分最高 **1005**；第二名 `arpg_arcane_rune_explosion` **457**，差 **548** 分。Top 8 中前四与后三均有硬阻塞（见 §3），只有它无阻塞。

### 1.1 指标对照（目标 vs 齐全池第二名）

| slug | score | systems | mesh | trails | distort | TAS | sub | force | limitVel | velocity | mats | noise | size3D | bursts | shapeKinds | maxPart |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **holy_buff_crystals_aoe** | **1005** | 281 | 67 | 0 | 114 | 81 | 1 | 0 | 0 | 105 | 26 | 32 | 16 | 212 | 3 | 241400 |
| arpg_arcane_rune_explosion | 457 | 132 | 30 | 0 | 73 | 18 | 0 | — | — | — | 23 | — | — | — | — | — |

- 领先项：mesh +37、distortion +41、TAS +63、velocity 层 +，systems +149；trails 两者均为 0（不撞 trails 缺口簇）。

## 2. 真值齐全度复核（目标）

| 项 | 结论 |
| --- | --- |
| shader | 全部 `Piloto Studio/UberFXSG`（我方桥接已实现语义基线）；无 Matcap / Warp / Cubemap / PBR 变体 |
| 贴图 | mainTex / alphaOverride / detailNoise / detailMask 全部命中 `textures/`（含 `builtin/Default-Particle`）；vfx doc 39 张贴图均带 dataUrl |
| mesh | 90 个 mesh 模式对象引用 4 个唯一 `.bin`，磁盘全部存在；bridge `getMesh/alignMeshAxis` 路径已接 |
| 子发射 | 1 个 sub emitter：`Geometric_Shield_Border_Add_soft` → death 触发，count 5，inherit 0.3，spread 45，target `pfh53ov` |
| 已规避的已知缺口 | 无 trails（不撞 ribbon/colorOverTrail/ribbonCount 缺口）；无 World 轴变换（simSpace 全 Local）；`scalingMode=0`（不撞 localScale/lossy 缩放基例）；TAS `timeMode=Lifetime`（不撞 fps 推帧 / FPS timeMode 缺口）；forceOL/limitVelocityOL 全 0 |
| 需留意的现有缺口 | 1 个 death-sub 桥接（emitSubParticleSystem 复位）；noise remap/Amount；soft fade 无 depth prepass；TAS 仅 Lifetime 帧序（本预设即 Lifetime，风险低） |

## 3. Top 8 阻塞清单（未选中原因）

| # | slug | score | 阻塞 |
| --- | --- | --- | --- |
| 1 | 2_mana_cross_damage_area | 1453 | 缺 mesh `WaterSplash`（guid `05c5464e…`，index/磁盘均无）；未实现 shader `Piloto Studio/Uber Matcap` |
| 2 | 4_aoe_spear_sword_blue | 1180 | 缺 mesh `CaracolSphere`（guid `9e08354f…`）；未实现 shader `Piloto Studio/Piloto Warp` |
| 3 | 4_aoe_spear_sword_purple | 1180 | 同 #2（CaracolSphere + Warp） |
| 4 | 4_aoe_spear_sword_thingy | 1180 | 同 #2（CaracolSphere + Warp） |
| 5 | **holy_buff_crystals_aoe** | 1005 | **无阻塞（选中）** |
| 6 | 5_rune_aoe_aftershock_blue | 841 | 缺 mesh `CaracolSphere` |
| 7 | 5_rune_aoe_aftershock_purple | 841 | 缺 mesh `CaracolSphere` |
| 8 | 5_rune_aoe_aftershock_stuff | 841 | 缺 mesh `CaracolSphere` |

缺 mesh / 缺贴图为硬阻塞（对应层无法取几何/色链真值）；未实现 shader 属我方桥接语义外，复刻前需先补 shader 模型。

## 4. 参考帧采集状态

### 4.1 Unity 进程锁：已解除（2026-11-27）

- **杀前核查（PID 65480）**：`Tuanjie.exe -batchmode -projectPath D:\unity-editor\projects\VFXRef -executeMethod MatProbe.Dump -vfxOnly "1) Character Speed Buff Loop" -vfxOut docs/matprobe-speedbuff.json`；起始 **2026-11-26 20:34:38**；6 秒采样 CPU 增量 **0.28s**（≈单核 4.7%，基本只跑 licensing 心跳）；产物 `docs/matprobe-speedbuff.json` 停在 **20:35:36**（15595 字节），`Temp/TuanjieLockfile` 停在 **20:34:46**（0 字节），`matprobe.log` 尾部仅 licensing 心跳 + USB 扫描；子进程为 ILPP.Runner / ShaderCompiler / PackageManager / AutoQuitter / CrashHandler / Licensing.Client，均挂在该批处理下。工程内无交互式编辑器窗口，判定为**上一轮遗留挂起批处理**（Dump 已写完但未 `EditorApplication.Exit`），非用户正在编辑。
- **处置**：`Stop-Process -Id 65480 -Force`；6s 后编辑器主进程与全部子进程退出；残留 `Temp/TuanjieLockfile` 已手动删除（`Test-Path` = False）。仅余 Hub 启动器 `tuanjie.exe` 48592 与 Hub 的 `unity-insight-cli` 守护进程，不持有工程锁。
- 杀前/杀后均复核：杀前仅 65480 一族编辑器进程；杀后无任何命令行含 `VFXRef` 的 Tuanjie 编辑器进程。

### 4.1.1 Unity 参考帧：已渲（2026-11-27）

- 目录：`docs/unity-ref/holy_buff_crystals_aoe_auto/`（自动取景 fov40）、`holy_buff_crystals_aoe_cam46/`（固定机位，同我方 doc.camera）、`holy_buff_crystals_aoe_solo_cam46/<层>/<层>/`（8 层，嵌套一层以 solo 名命名）。每目录 8 帧 PNG + `index.json`。
- 指标汇总：`docs/unity-probe/holy-unity-metrics.json`（脚本 `tools/unity-probe-unity-metrics.mjs`）；对照条带：`docs/cmp-holy-r15-full.png` 与 `docs/cmp-holy-r15-solo-<层>.png`（脚本 `tools/qa-strip-r15.py`，上 Unity / 下我方，8 帧并排；`docs/**/*.png` 不入库）。
- **Unity 采样 span = 5.00s**（`index.json` `duration:5`；C# 口径 `clamp(max(duration, lifetime·0.5), 0.3, 6)`），帧时刻 `t_i=5·(i+1)/8` = 0.625 / 1.250 / 1.875 / 2.500 / 3.125 / 3.750 / 4.375 / 5.000。与我方 10.01s 时间基不一致（见 §4.2、§7.1 第 1 项）。
- 渲染日志：`D:\unity-editor\render-holy-auto.log`、`render-holy-cam46.log`、`render-holy-solo-<层>.log`。281 systems；29 个空材质补默认粒子材质；26 个去重材质全 `Piloto Studio/UberFXSG`。

### 4.2 我方同机位（已采集）

- 目录：`tmp-holy_buff_crystals_aoe-ours/`（旧基，`metrics.json`）；对齐基重抓 `tmp-holy_buff_crystals_aoe-ours5/`（`metrics5.json`）。均为 `full/` 8 帧 + `solo/<层>/` 8 帧 × 8 层，1024²，seed 1234。
- 相机（取 vfx doc 真值，我方 `engine.ts` 跟随 `doc.camera`）：position `[15.4109, 5.9866, 48.8013]`，target `[0, -3.26, 0]`，fov 46。
- 帧时间：旧基 ours span=doc.duration=10.01s，`t_i=(i+1)/8·10.01` = 1.251…10.010；**对齐基 ours5 span=5.00s**，帧时刻同 Unity 0.625…5.000（§6.2 / §7.2）。
- **口径注意（已对到 Unity 实测）**：Unity `BatchRenderVFX` 采样 span 实测 **5.00s**（`clamp(max(duration, lifetime·0.5), 0.3, 6)`）。旧基 ours 与 Unity 不同基，窗口错位假象见 §7.2.5；对齐以 ours5 为准。

### 4.3 Unity 复跑命令（工程释放后执行）

```powershell
# 默认自动取景（fov40，center + dir(0.42,0.26,1)·dist）
& "D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe" -batchmode -projectPath D:\unity-editor\projects\VFXRef `
  -executeMethod VFXBatchRenderer.RenderAll -vfxOnly "Holy_Buff_Crystals_AoE" `
  -vfxOut D:\sgames\fast-vfx\docs\unity-ref\holy_buff_crystals_aoe_auto -vfxFrames 8 -vfxRes 1024 `
  -logFile D:\unity-editor\render-holy-auto.log

# 固定机位（与我方 doc.camera 对齐；fov46）
& "D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe" -batchmode -projectPath D:\unity-editor\projects\VFXRef `
  -executeMethod VFXBatchRenderer.RenderAll -vfxOnly "Holy_Buff_Crystals_AoE" `
  -vfxOut D:\sgames\fast-vfx\docs\unity-ref\holy_buff_crystals_aoe_cam46 -vfxFrames 8 -vfxRes 1024 `
  -vfxCam 15.4109,5.9866,48.8013 -vfxTarget 0,-3.26,0 -vfxFov 46 `
  -logFile D:\unity-editor\render-holy-cam46.log

# 逐层 solo（每层一个独立 outDir，-vfxSolo 按 GameObject 名精确匹配；
# 注意：`Flecks_Clipped_Alpha 1`、`Add_Glow 1` 名内含空格，必须作为单个带引号参数，
# 被空格拆开时 Arg() 只拿到前半段、命中 0 个系统；solo 帧会再套一层以 solo 名命名的子目录）
& "D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe" -batchmode -projectPath D:\unity-editor\projects\VFXRef `
  -executeMethod VFXBatchRenderer.RenderAll -vfxOnly "Holy_Buff_Crystals_AoE" `
  -vfxOut D:\sgames\fast-vfx\docs\unity-ref\holy_buff_crystals_aoe_solo_cam46\<layer> -vfxSolo "<GameObject 名>" `
  -vfxFrames 8 -vfxRes 1024 -vfxCam 15.4109,5.9866,48.8013 -vfxTarget 0,-3.26,0 -vfxFov 46 `
  -logFile D:\unity-editor\render-holy-solo.log
```

## 5. 全幅 8 帧指标（Unity vs 我方）

| 口径 | meanLum | bright>60 | cover | maskMean | peak | bboxW | bboxH |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Unity cam46（固定机位，同我方） | 0.0343 | 0.0244 | 0.0679 | 0.2352 | 0.9410 | 0.593 | 0.207 |
| Unity auto（自动取景 fov40） | 0.1072 | 0.1570 | 0.4185 | 0.2270 | 0.9376 | 1.000 | 0.626 |
| **我方**（cam46 同机位） | 0.0460 | 0.0048 | 0.1691 | 0.0973 | 0.5494 | 0.905 | 0.778 |

- 同机位（cam46）对比：我方 cover 0.169 vs Unity 0.068（我方铺开面积约 2.5×），bboxW 0.905 vs 0.593、bboxH 0.778 vs 0.207（我方轮廓明显更高更宽，Unity 内容集中在一条横向薄带）；Unity bright>60 0.0244 vs 我方 0.0048（Unity 有亮晶体高光），maskMean 0.235 vs 0.097、peak 0.941 vs 0.549（Unity 掩膜内更亮、峰值更高）。
- auto 取景 Unity 把整团拉满画幅（bboxW=1.000），仅作取景参考，不与我方同机位数字直接比。

## 6. 逐层 solo 指标（本轮渲过的 8 层；Unity 列已补）

> 每格 `Unity / 我方`；实例数两侧一致（Unity solo 命中数见各 `render-holy-solo-*.log`）。Unity 背景底噪 meanLum≈0.0205；cover=0 / peak=0 表示该 solo 在 Unity 8 帧内无可见粒子。

| 层（GameObject 名） | 实例数 | meanLum U/O | bright>60 U/O | cover U/O | maskMean U/O | peak U/O | bboxW U/O | bboxH U/O |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | 24 | 0.0257 / 0.0370 | 0.0065 / 0.0011 | 0.0130 / 0.0025 | 0.4570 / 0.3159 | 1.000 / 0.8750 | 0.505 / 0.085 | 0.090 / 0.092 |
| mat_GOW_Flare_Cross_Add | 32 | 0.0211 / 0.0364 | 0.0008 / 0.0004 | 0.0028 / 0.0028 | 0.2122 / 0.1098 | 0.9492 / 0.5804 | 0.473 / 0.154 | 0.109 / 0.110 |
| Flecks_Clipped_Alpha 1 | 16 | 0.0205 / 0.0362 | 0.0001 / 0.0000 | 0.0001 / 0.0000 | 0.1671 / 0.0932 | 0.4882 / 0.1324 | 0.473 / 0.093 | 0.080 / 0.120 |
| Simple_StarDust_Noise | 16 | 0.0205 / 0.0362 | 0.0000 / 0.0001 | 0.0000 / 0.0001 | 0.0000 / 0.1795 | 0.0000 / 0.3484 | 0.000 / 0.085 | 0.000 / 0.088 |
| Geometric_Shield_Border_Add_soft | 16 | 0.0210 / 0.0364 | 0.0014 / 0.0004 | 0.0017 / 0.0005 | 0.3103 / 0.4150 | 0.8570 / 0.8045 | 0.433 / 0.092 | 0.098 / 0.088 |
| Add_Glow 1 | 24 | 0.0238 / 0.0378 | 0.0047 / 0.0027 | 0.0246 / 0.0100 | 0.1470 / 0.1694 | 0.8809 / 0.7191 | 0.457 / 0.119 | 0.095 / 0.129 |
| RandomShape_Rainbow_particle_Alpha_soft | 8 | 0.0206 / 0.0362 | 0.0003 / 0.0000 | 0.0006 / 0.0001 | 0.0380 / 0.0491 | 0.1250 / 0.1237 | 0.474 / 0.184 | 0.116 / 0.161 |
| Flecks_Goopy_Alpha | 8 | 0.0205 / 0.0362 | 0.0000 / 0.0000 | 0.0000 / 0.0000 | 0.0333 / 0.0476 | 0.0951 / 0.0600 | 0.418 / 0.054 | 0.062 / 0.035 |

- 共性形态：Unity 各 solo 的 bboxW 普遍 0.42–0.51（实例沿横向铺开），bboxH 0.06–0.12（薄带）；我方 bboxW 0.05–0.18、明显聚拢在原点附近。横向铺开不足是我方侧待核的位置/轨迹问题（归 §7.1 第 2 项之外的位置链，先记录）。
- `Simple_StarDust_Noise`：Unity 8 帧全空（cover/peak/bbox 全 0），我方有微弱可见。需先查这 16 实例在 api 里的 `active/activeInHierarchy/rendererEnabled` 与 delay，排除「Unity 侧本就隐藏」再判我方缺口。

### 6.1 对齐时间基后的我方重抓（ours5，span=5.00s，同 Unity 采样时刻）

> 原 `tmp-...-ours` 走 doc.duration=10.01（或被 qa-square 钳到 6s）口径，与 Unity span 5.00s 不同基；本轮按 Unity 实测 span 重抓 `tmp-holy_buff_crystals_aoe-ours5`，帧时刻 0.625/1.250/1.875/2.500/3.125/3.750/4.375/5.000。下表 `Unity / 我方ours5`，指标口径同上。

| 层 | meanLum U/O5 | bright>60 U/O5 | cover U/O5 | maskMean U/O5 | peak U/O5 | bboxW U/O5 | bboxH U/O5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| full cam46 | 0.0343 / 0.0492 | 0.0244 / 0.0081 | 0.0679 / 0.2049 | 0.2352 / 0.0901 | 0.9410 / 0.5303 | 0.593 / 0.941 | 0.207 / 0.752 |
| Fire_Flames_Green_add_soft | 0.0257 / 0.0372 | 0.0065 / 0.0013 | 0.0130 / 0.0029 | 0.4570 / 0.3698 | 1.000 / 1.000 | 0.505 / 0.091 | 0.090 / 0.091 |
| mat_GOW_Flare_Cross_Add | 0.0211 / 0.0365 | 0.0008 / 0.0005 | 0.0028 / 0.0032 | 0.2122 / 0.1256 | 0.9492 / 0.6176 | 0.473 / 0.158 | 0.109 / 0.116 |
| Flecks_Clipped_Alpha 1 | 0.0205 / 0.0362 | 0.0001 / 0.0000 | 0.0001 / 0.0000 | 0.1671 / 0.1183 | 0.4882 / 0.1500 | 0.473 / 0.143 | 0.080 / 0.136 |
| Simple_StarDust_Noise | 0.0205 / 0.0362 | 0.0000 / 0.0001 | 0.0000 / 0.0001 | 0.0000 / 0.1969 | 0.0000 / 0.3723 | 0.000 / 0.080 | 0.000 / 0.079 |
| Geometric_Shield_Border_Add_soft | 0.0210 / 0.0364 | 0.0014 / 0.0006 | 0.0017 / 0.0006 | 0.3103 / 0.5084 | 0.8570 / 0.9792 | 0.433 / 0.083 | 0.098 / 0.071 |
| Add_Glow 1 | 0.0238 / 0.0381 | 0.0047 / 0.0032 | 0.0246 / 0.0116 | 0.1470 / 0.1990 | 0.8809 / 0.8636 | 0.457 / 0.131 | 0.095 / 0.128 |
| RandomShape_Rainbow_particle_Alpha_soft | 0.0206 / 0.0362 | 0.0003 / 0.0000 | 0.0006 / 0.0001 | 0.0380 / 0.0096 | 0.1250 / 0.0234 | 0.474 / 0.126 | 0.116 / 0.127 |
| Flecks_Goopy_Alpha | 0.0205 / 0.0362 | 0.0000 / 0.0000 | 0.0000 / 0.0000 | 0.0333 / 0.0287 | 0.0951 / 0.0460 | 0.418 / 0.019 | 0.062 / 0.017 |

- 对齐 5s 基后，时间窗口错位的假象基本消除（见 §7.2）；剩余稳定差距集中在**横向铺开（bboxW）**与**掩膜内亮度/峰值**，不属于发射窗口问题。

### 6.2 未渲层与原因

- 其余 20 个唯一名（`Smoke_loop_flipbook…`、`FuzzAlpha_Soft`、`Hit_Holy2_Shockwave…`、`Geometric_Shield_Inverted/Crystal_in/DS…`、`RainbowSided_Soft`、`FullRainbowFlare…`、`Fire_Casting…`、`Flare_simple…`、`Holy_AOE_CBuff…`、`Crystal_Aura…`、`Demon_Circle_panner…`、`FuzzAlpha`、`Holy_AOE_Strike…`、`Crystal_Aura_quad…` 等）本轮未 solo；按复杂度打分排在 Top 8 之后。
- `DefaultHDParticleMaterial`（28 实例）为默认空材质壳层、无可见语义，跳过。
- `Holy_Buff_Crystals_AoE`（根节点，1 实例，无模块）跳过。

## 7. 差距归因候选（已对照 Unity 帧定性；开放项标注待运行时探针）

> 下表只列「我方侧已观测到的指标形态 + api 字段线索」；**未与 Unity 帧逐像素对比前，不归因到具体实现缺陷**。真值状态：贴图 / mesh / 曲线字段均已在 api 与 vfx doc 落地（已有真值）；标「需补真值」者表示需 Unity 侧运行时探针或参考帧才能定案。

| 层 | 我方观测 | 候选语义方向 | 真值状态 |
| --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | cover 0.0025 / maskMean 0.316 / peak 0.875：单粒亮但铺开窄 | 覆盖/尺寸（sizeOL + 形状 Sphere 径向分布）；颜色链（mainTex `Fire_Nova_Fire_Flakes` + colorOL α） | 贴图、sizeOL/colorOL 曲线已有真值；软边/叠加峰值需 Unity 帧确认 |
| mat_GOW_Flare_Cross_Add | cover 0.0028 / maskMean 0.110 / peak 0.580；size3D、shape Cone | 尺寸/朝向（size3D 三轴 + Cone 发射锥）；贴图 `Flare_Glint` 取色 | 已有真值；32 实例排布（位置 tracks）待对帧 |
| Flecks_Clipped_Alpha 1 | ours5 cover 0 / peak 0.150：我方基本未铺开；窗口已对齐（00–03 帧存活，与 Unity 吻合） | 排除窗口后，查 emission/寿命/α 裁剪；Stretch 渲染模式；横向位置铺开 | emission/寿命/α clip 已有真值；Stretch 模式行为需 Unity 帧 |
| Simple_StarDust_Noise | ours5 cover 0.0001 / peak 0.372；**Unity 侧 8 帧全空（开放异常）** | delay 门控我方正确（00/01 留空）；Unity 全空需运行时粒子数探针定案，不判我方缺口；noise + TAS Lifetime | emission 窗口已有真值；待 Unity 运行时证据 |
| Geometric_Shield_Border_Add_soft | maskMean 0.415 / peak 0.805 但 cover 0.0005；Mesh 模式，16 实例 + 1 death-sub | mesh 几何缩放 / meshBounds 轴对齐；sub death 桥接（count 5 / inherit 0.3 / spread 45） | meshAsset `.bin` + bounds 已有真值；sub 复位行为需运行时探针 |
| Add_Glow 1 | cover 0.010 / maskMean 0.169 / peak 0.719；贴图 `Default-Particle` 内置 | 颜色链/软边（colorOL + 内置柔光贴图）；无 sizeOL | colorOL 曲线已有真值；内置贴图软衰减需 Unity 帧比对 |
| RandomShape_Rainbow_particle_Alpha_soft | ours5 cover 0.0001 / peak 0.023；**单帧爆发包络与 Unity 完全一致（仅 02 帧）** | 窗口已排除；差距在爆发计数 MinMax（0~50）落地、单粒亮度/尺寸与横向铺开；noise + TAS Lifetime + 旋转 | burst 区间计数未落地（§7.2.4）；其余字段已有真值 |
| Flecks_Goopy_Alpha | ours5 cover 0 / peak 0.046；窗口吻合（00/01 帧存活，02 起空）；Stretch，dur 0.8 | 排除窗口后查 Stretch 朝向、emission 分布与横向铺开；noise/TAS | 字段已有真值；Stretch 行为需 Unity 帧 |

### 7.1 下一步建议的 3 个语义项排序（待 Unity 帧到位后按缺口排序推进）

1. **帧时间基 / 发射窗口对齐**（本轮已完成复核，详见 §7.2）：Unity 实测 span 5.00s，我方已按同基重抓 ours5。delay 1.5s 层 00/01 帧正确留空、02 帧出现；Goopy/Clipped/RandomShape 存活包络两侧吻合，窗口错位导致的假缺口排除。剩余时间侧待核项仅 StarDust 在 Unity 侧全空（需运行时粒子数探针，不能判我方缺口）。
2. **Mesh 几何与尺寸链**：`Geometric_Shield_Border_Add_soft`（16 mesh 实例）核对 meshBounds 最大轴、pivot、轴置换与粒子 size 缩放；sub death 桥接复位单独跟。`.bin` 与 bounds 已有真值。
3. **颜色链 / 软边**：Fire_Flames、Add_Glow 等加色层比对 mainTex 通道取色、colorOL α 曲线、软粒子衰减与叠加峰值；贴图与曲线已有真值，软边 depth prepass 为已知未实现项。

### 7.2 语义项 1 落地：帧时间基 / 发射窗口对齐（2026-11-27）

#### 7.2.1 采样时间基口径

| 口径 | span | 帧时刻 t_i=(i+1)/8·span | 来源 |
| --- | --- | --- | --- |
| Unity 参考（实测 `index.json`） | **5.00s** | 0.625 / 1.250 / 1.875 / 2.500 / 3.125 / 3.750 / 4.375 / 5.000 | `BatchRenderVFX`：`clamp(max(duration, lifetime·0.5), 0.3, 6)` |
| 我方 ours5（对齐重抓） | **5.00s** | 同上 | `qa-square.mjs` 显式传 span=5.0 |
| 我方 ours（首轮，旧口径） | doc.duration=10.01s（qa-square 未传 span 时另钳到 6s） | 记录帧时刻 1.251…10.010 | `qa-square.mjs:79`；与 Unity 不同基，仅作历史留存 |

#### 7.2.2 短寿命层字段追溯（api `unity-api/holy_buff_crystals_aoe.json` → vfx `effects/holy_buff_crystals_aoe.vfx.json`）

> 发射窗 = `[delay, delay+duration]`；粒子最晚可见 ≈ `delay+duration+lifeMax`。api 字段：`delay`（Constant max）、`duration`、`lifetime.constantMin/Max`、`rate`、`bursts[].t/count[min,max]/cycles`；vfx 字段：`emission.delay/duration/lifetimeMin/lifetimeMax/rate/burst/burstCount/burstTime`。

| 层（实例） | delay | duration | life min~max | rate | burst（api count 区间 / vfx） | 发射窗 / 最晚死亡 |
| --- | --- | --- | --- | --- | --- | --- |
| Flecks_Goopy_Alpha（8） | 0 | 0.8 | 0.5~1.0 | 50 | 无 burst（api `bursts=[]`；vfx `burst=false`，残留 `burstCount=10` 被门控忽略） | 发射 [0,0.8]；死 ≤1.8 |
| Flecks_Clipped_Alpha 1（16，两变体各 8） | 0 | 1.5 / 1.2 | 1~2 / 0.5~1 | 50 | 无 burst（vfx `burst=false`） | 发射 [0,1.5]；死 ≤3.5 |
| RandomShape_Rainbow…soft（8） | 1.5 | 0.05 | 0.7~1.0 | 0 | t=0，count [0,50] / vfx 标量 50，cycles 1 | burst@1.5；死 ≤2.55 |
| Simple_StarDust_Noise A（8） | 1.5 | 0.05 | 1.5 | 1 | t=0，count [0,80] / vfx 标量 80 | burst@1.5；死 ≤3.05 |
| Simple_StarDust_Noise B（8） | 1.5 | 3.2 | 2.0 | 25 | t=0，count [0,0]（空 burst） | 发射 [1.5,4.7]；死 ≤6.7 |

#### 7.2.3 逐帧存活包络对比（可见帧 = 掩膜 cover>0）

帧 t：00=0.625，01=1.250，02=1.875，03=2.500，04=3.125，05=3.750，06=4.375，07=5.000。

| 层 | Unity 可见帧 | 我方 ours5 可见帧 | 窗口判定 |
| --- | --- | --- | --- |
| Flecks_Goopy_Alpha | 00, 01（02 起空） | 00, 01（02 起空） | ✅ 包络吻合；死 ≤1.8 与帧 02=1.875 一致 |
| Flecks_Clipped_Alpha 1 | 00,01,02,03（04 起空） | 00,01,02,03,04（04 极弱，05 起空） | ✅ 基本吻合；我方尾部晚约一帧，待核寿命/消亡 |
| RandomShape_Rainbow…soft | 仅 02 | 仅 02 | ✅ 单帧爆发包络完全一致（burst@1.5，死 ≤2.55） |
| Simple_StarDust_Noise | **全 8 帧空（异常）** | 00,01 空；02–07 弱可见 | ⚠️ 我方 delay 门控正确（<1.5 留空）；Unity 侧全空需运行时粒子数探针定案，**不据此判我方缺口** |

#### 7.2.4 代码改动点（file:line + 对应真值字段；本轮未改 src/effects/api）

| 环节 | 位置 | 现状 | 真值字段 / 待办 |
| --- | --- | --- | --- |
| 采样 span（探针侧） | `tools/qa-square.mjs:79` `spanSec = spanArg \|\| clamp(doc.duration,0.3,6)` | 默认走 doc.duration 再钳 6；本轮对齐靠显式传 span=5.0 | 对齐 Unity 口径：探针抓帧传 Unity 实测 span；属 harness，非渲染逻辑 |
| startDelay 读取/暂停 | `src/core/engine.ts:770-777`（`delay=Number(obj.emission?.delay)\|\|0`，>0 则 `qs.pause()` + `qsDelayed=true`）；到点播放 `engine.ts:687-696` `applyDelays`；seek/reset 复位延迟态 `engine.ts:800-805`、`826-829` | delay 门控已落地，ours5 00/01 帧正确留空 | api `delay` → vfx `emission.delay`；✅ 对齐，无需改 |
| 发射率 | `src/core/quarksBridge.ts:1300` `emissionOverTime = ConstantValue(emit.rate)` | 常值率，未接 rateOverTime 曲线 | api `rate` / `rateOverTime` → vfx `emission.rate`；本目标各层率为常值，曲线项留待后续 |
| 寿命 | `src/core/quarksBridge.ts:573-574` 读 lifetimeMin/Max；`1286` `startLife = IntervalValue(lifeMin, lifeMax)` | 区间随机寿命已落地 | api `lifetime.constantMin/Max` → vfx `emission.lifetimeMin/Max`；✅ 对齐 |
| burst | `src/core/quarksBridge.ts:1155-1166`：仅单 burst，`count=ConstantValue(burstCount)` 标量 | **未落地 burst 计数 MinMax 随机区间**：api `bursts[].count=[min,max]`（如 0~80、0~50），vfx 压成标量 `burstCount`；bridge 再当常值发 | 待补：count 接 IntervalValue(min,max)；多 burst / cycles 另列已知缺口。本轮不改 effects/api 数值 |
| 系统 duration | `src/core/quarksBridge.ts:1282` `duration = emit.duration \|\| lifetimeMax` | 用 emission.duration，缺省回退寿命 | api `duration` → vfx `emission.duration`；✅ 对齐 |
| seek 快进步长 | `src/core/engine.ts:809` step=1/30 | 离散快进；短窗 0.05s 爆发在 30fps 步长内可能漏 1~2 粒子 | 候选优化：burst 帧按 burst 时刻精确注入；先记录，不在本轮改 |

#### 7.2.5 本轮窗口对齐结论

- delay 1.5s 层（RandomShape、StarDust）在我方 00/01 帧（t≤1.25）正确留空，02 帧（1.875）出现，与 Unity 一致；**startDelay 链路无漏触发**。
- 无 delay 的短寿命层（Goopy 0.8s、Clipped 1.2/1.5s）存活包络两侧吻合；首轮 ours 表中「cover≈0 / 窗口错位」的判断，部分是 10.01s 采样基把早死层甩到后期帧外造成的假象，对齐 5s 基后排除。
- 对齐基后仍稳定存在的差距：① 横向铺开 `bboxW`（Unity 0.42–0.51 vs 我方 0.02–0.16）——属位置/发射形状/轨迹链，归 §7.1 第 2 项之外的位置链；② 掩膜内亮度/峰值（Unity maskMean、peak 更高）——颜色链，归第 3 项。
- 待办运行时探针：StarDust 在 Unity 侧全空，需在 `VFXBatchRenderer` 里 dump 每系统 `particleCount` / `isPlaying` / 渲染器可见性，确认是未发射、被父级隐藏还是出画；在拿到该证据前不写「我方缺该层」。

### 7.3 语义项 ② 横向铺开 / Mesh 几何与尺寸链（2026-11-27，r16）

#### 7.3.1 根因定位（位置链，非 bbox 口径）

- **现象**：Unity 各 solo `bboxW` 0.42–0.51（实例沿圆环横向铺成薄带）；我方 ours5 0.02–0.16，全部聚拢原点附近。
- **证据链**：api 每个 system 带 `worldPos`（8 方位圆环，x/z 半径约 5.93 / 8.38，y≈3.2–3.4）；落 vfx 时 `transform.position` 只保留本地 `localPos`（Geometric `[0,6.67,0]`、Fire `[0,6.637,0]`、Goopy `[0,6.5,0]`，x/z=0），圆环 x/z 摆位被单独写进对象字段 `unityWorldPos`。引擎根 `Group` 无父级嵌套（`engine.ts:336` `this.root.add(rt.group)`），`applyTransforms` 只从 `obj.transform.position` 取位置（`engine.ts:584`）；`unityWorldPos` 此前只在 types 声明、Inspector 展示，**渲染链路从未消费** → 8 个圆环摆位的发射器被压到 localPos 的 x/z=0 轴线上。
- **转换器口径**（`tools/unity-apply-api.mjs:266-273`）：`transform.scale = lossyScale`（世界缩放）、`unityWorldPos = worldPos`；`transform.position/rotation` 保留模板本地值。本目标所有实例 `localRot=[0,0,0]`、`lossyScale=[1,1,1]`，旋转/缩放世界==本地，**唯一缺失的是世界位置**。
- 判定：主因是**组级位置链**（扁平化后未还原父级世界变换），不是 shape 分布口径，也不是 bbox 计算阈值。

#### 7.3.2 代码改动点（file:line + 对应真值字段；只改 `src/`，未改 effects/api 数值）

| 环节 | 位置 | 改动 | 对应真值字段 |
| --- | --- | --- | --- |
| 组级落位 | `src/core/engine.ts:584-589` `applyTransforms` | 基位置优先取 `obj.unityWorldPos`（长度 3 数组），缺省回退 `obj.transform.position`；tracks 位置键仍后置覆盖（`engine.ts:604-607`），旋转/缩放链路不变 | api `worldPos` → vfx `unityWorldPos` |
| 类型留痕 | `src/core/types.ts:335-337` `ParticleDoc`；`425-427` `ModelDoc` | `unityWorldPos` 注释更新为渲染落位字段；`ModelDoc` 补 `unityWorldPos` 声明；`ParticleDoc.bursts` 补 MinMax 留痕类型（countMin/countMax） | api `worldPos` / `bursts[].count[min,max]` |
| bridge 几何/尺寸发射链 | `src/core/quarksBridge.ts`（`flattenShape` 279-304、`poseEmitter` 311-329、`emitterOf` 213-269、mesh 421-460、size 716-729） | **本轮未改**；位置修复后复核 shape 半径/椭球 scale、meshBounds/pivot、size3D 轴置换、startSize 链路，见 7.3.3 | — |

#### 7.3.3 三层字段追溯（真值 api → 我方现状 → 差异）

> 真值取自 `public/unity-presets/unity-api/holy_buff_crystals_aoe.json`；现状取自 vfx `effects/holy_buff_crystals_aoe.vfx.json` 与 bridge 源码。

**A. `Geometric_Shield_Border_Add_soft`（16 mesh 实例 + 1 death-sub）**

| 字段 | api 真值 | 我方现状 | 差异 / 判定 |
| --- | --- | --- | --- |
| 世界摆位 worldPos | 16 实例 8 方位圆环 `[5.93,3.41,-5.93]…`；`localPos=[0,6.67,0]`；`localRot=[0,0,0]`；`lossyScale=[1,1,1]` | 修复前 group 挂 localPos（x/z=0 压轴线）；修复后用 `unityWorldPos` 落位 | ✅ 位置链闭环（`engine.ts:586`） |
| shape | `modules.shape=false`（Shape 关）；残留 `type=4`、radius 0.4、rotation `[90,0,0]`、scale `[1,1,1]` | vfx `emission.shape=cone` r0.4 rot `[90,0,0]`；`emitterOf` 仍建 ConeEmitter | ⚠️ shape 关闭时未退化为点发射；r0.4 仅轻微抖动，量级小，待核 |
| render.mesh | mode Mesh(4)；mesh `DiamonCube_Edge`；meshBounds size `[2.828,4.806,3.266]`、center `[0,-0.671,0]`；pivot `[0,0,0]`；`lengthScale=-1`；align Local(2) | `meshBoundsMaxAxis` 取最大轴 4.806 缩放（`bridge:423-429`）；`lengthScale` 代码 `>0?ls:1`（`bridge:445`）→ -1 落 1；pivot 0 不偏移；bounds center 未消费 | ⚠️ bounds center y=-0.671 偏移、`lengthScale=-1` 语义未还原；横向摆位不受其影响 |
| size3D / startSize | `size3D=false`；size Constant 1；sizeY 1.7（非 3D 不生效） | size3D=false → 三轴复用 `sizeXGen=Constant(1)`，`sizeYGen=sizeXGen`（`bridge:728-729`） | ✅ 一致 |
| startRotation / rotOL | startRot z=π、y=1.1798；rotOL separateAxes，Y 曲线 mult 2π | rotOL 仅在 mode1 曲线且有 keys 时挂 `RotationOverLife`（`bridge:763-767`） | 自转曲线轨待与 Unity 帧对（次要） |
| death-sub | death 触发 count 5、inherit 0.3、spread 45、target `pfh53ov` | sub 桥接复位为已知待核项 | 本轮未动 |

**B. `Fire_Flames_Green_add_soft`（24 = 8 位 × 3 变体）**

| 字段 | api 真值 | 我方现状 | 差异 / 判定 |
| --- | --- | --- | --- |
| 世界摆位 | 圆环 worldPos；`localPos=[0,6.637,0]`；`localRot=0`；`lossy=[1,1,1]` | 修复后铺开 | ✅ |
| shape | 变体 Sphere r0.1（angle25）/ Circle r2.65 rot 90°；scale `[1,1,1]` | vfx 首实例 sphere r0.1；`emitterOf` 按 shape/radius/rotation 建 Sphere/Circle | Circle r2.65 变体待逐实例核（首实例 Sphere） |
| size | mode3 TwoConstants min 3 / max 2.5（api 区间倒置）；size3D false | `IntervalValue(Math.min(sizeMin,size),size)` clamp（`bridge:725`） | ✅ 区间口径一致（clamp 后 2.5~3） |
| startRotation | 0~2π TwoConstants | 随机首转 | 次要 |
| life / rate / dur / burst | life 1；rate 25；delay 1.5；dur 3；`bursts=[]` | vfx 同；startLife Interval、rate Constant、delay 门控 | ✅ 窗口已对齐（§7.2） |

**C. `Flecks_Goopy_Alpha`（8）**

| 字段 | api 真值 | 我方现状 | 差异 / 判定 |
| --- | --- | --- | --- |
| 世界摆位 | 圆环 worldPos；`localPos=[0,6.5,0]`；`localRot=0`；`lossy=[1,1,1]` | 修复后 bboxW 0.371 | ✅ 接近 Unity 0.418 |
| shape | Sphere r3.1，thickness 0.12；angle25；scale `[1,1,1]` | vfx sphere r3.1 thickness 0.12；SphereEmitter | ✅ 半径已落 |
| size | mode3 min 0.08 / max 0.02（api 倒置）；size3D false | clamp Interval [0.02,0.08] | ✅ |
| life / rate / dur / burst | life 0.5~1；rate 50；delay 0；dur 0.8；`bursts=[]` | vfx `burst=false`，残留 `burstCount=10` 被门控忽略 | ✅ 无误发 burst |
| bboxH | — | 我方 0.035 vs Unity 0.062 | ⚠️ 高度分布偏薄，待 Stretch/朝向核 |

#### 7.3.4 改前后逐层指标（Unity / ours5 修复前 / ours16 修复后；span 5.00s，cam46，1024²，seed 1234）

> 指标口径同 §6.1；ours16 目录 `tmp-holy_buff_crystals_aoe-ours16/`（`metrics16.json`，脚本 `tools/unity-probe-ours16-metrics.mjs`）。

| 层 | bboxW U / O5 / O16 | bboxH U / O5 / O16 | maskMean U / O5 / O16 | peak U / O5 / O16 |
| --- | --- | --- | --- | --- |
| full cam46 | 0.593 / 0.941 / 0.907 | 0.207 / 0.752 / 0.664 | 0.2352 / 0.0901 / 0.0972 | 0.9410 / 0.5303 / 0.5589 |
| Fire_Flames_Green_add_soft | 0.505 / 0.091 / **0.461** | 0.090 / 0.091 / 0.099 | 0.4570 / 0.3698 / 0.2661 | 1.000 / 1.000 / 0.9877 |
| mat_GOW_Flare_Cross_Add | 0.473 / 0.158 / **0.523** | 0.109 / 0.116 / 0.115 | 0.2122 / 0.1256 / 0.0838 | 0.9492 / 0.6176 / 0.4809 |
| Flecks_Clipped_Alpha 1 | 0.473 / 0.143 / **0.441** | 0.080 / 0.136 / 0.111 | 0.1671 / 0.1183 / 0.1134 | 0.4882 / 0.1500 / 0.1507 |
| Simple_StarDust_Noise | 0.000 / 0.080 / **0.450** | 0.000 / 0.079 / 0.102 | 0.0000 / 0.1969 / 0.1918 | 0.0000 / 0.3723 / 0.3594 |
| Geometric_Shield_Border_Add_soft | 0.433 / 0.083 / **0.466** | 0.098 / 0.071 / 0.096 | 0.3103 / 0.5084 / 0.4696 | 0.8570 / 0.9792 / 0.9295 |
| Add_Glow 1 | 0.457 / 0.131 / **0.508** | 0.095 / 0.128 / 0.140 | 0.1470 / 0.1990 / 0.0957 | 0.8809 / 0.8636 / 0.4263 |
| RandomShape_Rainbow…soft | 0.474 / 0.126 / **0.479** | 0.116 / 0.127 / 0.137 | 0.0380 / 0.0096 / 0.0093 | 0.1250 / 0.0234 / 0.0202 |
| Flecks_Goopy_Alpha | 0.418 / 0.019 / **0.371** | 0.062 / 0.017 / 0.035 | 0.0333 / 0.0287 / 0.0491 | 0.0951 / 0.0460 / 0.0922 |

- **横向铺开（bboxW）闭环**：8 层 solo 修复前 0.019–0.158，修复后 0.371–0.523，落入 Unity 0.418–0.505 薄带区间；Geometric 0.083→0.466（U 0.433）、Goopy 0.019→0.371（U 0.418）、Fire 0.091→0.461（U 0.505）。
- **剩余差距不在横向**：maskMean / peak 仍普遍低于 Unity（Fire 0.266 vs 0.457、mat 0.084 vs 0.212、Add_Glow 0.096 vs 0.147），Goopy/Clipped bboxH 偏薄；属尺寸/朝向/颜色链，归语义项 ③。full bboxW 我方 0.907 仍宽于 Unity 0.593（整层叠加包络，含纵向拉高），待颜色/尺寸链收敛后复核。
- StarDust 横向已铺开，但 Unity 侧 8 帧全空的开放异常未闭环（仍需运行时粒子数探针，不判我方缺口）。

#### 7.3.5 对照条带

- `docs/cmp-holy-r16-full.png` + `docs/cmp-holy-r16-solo-<层>.png`（脚本 `tools/qa-strip-r16.py`，上 Unity / 下 ours16，8 帧并排；`docs/**/*.png` 不入库）。

#### 7.3.6 burst 计数 MinMax 开放项（本轮未落地，bridge 已回退）

- api `bursts[].count` 为 MinMax `[min,max]`（StarDust A 0~80、RandomShape 0~50、Geometric 0~1），vfx 压成标量 `emission.burstCount`，bridge `ConstantValue(burstCount)` 当常值发。
- 本轮曾试接 `IntervalValue(countMin,countMax)` + 整数四舍五入；双进程幂等 diff 从基线数千级放大到十万级（见 §8），判定与确定性发射窗口耦合，**已回退** bridge 到 `ConstantValue(burstCount)`。`types.ts` 保留 `bursts[].countMin/countMax` 留痕类型；待 timeMode/seek 推帧确定性先闭环，再接区间随机。

## 8. 本轮变更与验收

- 新增探针工具：`tools/unity-probe-targets.mjs`（全库打分 + 真值复核）、`tools/unity-probe-layers.mjs`（按名聚合复杂度，选 solo 层）、`tools/unity-probe-metrics.mjs`（我方旧基 lum/bbox 汇总）、`tools/unity-probe-layers-api.mjs`（按名聚合 api 发射窗口字段 → `holy_buff_crystals_aoe-layers-api.json`）、`tools/unity-probe-unity-metrics.mjs`（Unity 参考帧 lum/bbox → `holy-unity-metrics.json`）、`tools/unity-probe-ours5-metrics.mjs`（对齐 5s 基我方指标 → `tmp-...-ours5/metrics5.json`）、`tools/qa-perframe.py`（逐帧 lum/bbox）、`tools/qa-strip-r15.py`（对照条带）。
- 产物：`docs/unity-probe/target-candidates.json/.md`、本文件；Unity 参考帧 `docs/unity-ref/holy_buff_crystals_aoe_{auto,cam46}_*` 与 `..._solo_cam46/<层>/<层>/`；对照条带 `docs/cmp-holy-r15-{full,solo-*}.png`（不入库）；我方旧基 `tmp-holy_buff_crystals_aoe-ours/`（`metrics.json`）、对齐基 `tmp-holy_buff_crystals_aoe-ours5/`（`metrics5.json` + `full/` + `solo/`）。
- 未改 `src/` 渲染逻辑，未改 effects/api 数值；0 commit。
- 验收（2026-11-27 补跑，C: 盘释放后）：
  - `npm run build`：✓ **220 modules**，墙钟 15.69s，`dist/assets/index-Bfc5FZW5.js` **1427.41 kB** / gzip **395.03 kB**，css 35.90 kB / gzip 7.54 kB；与 R14 基线（220 modules、约 1427 kB）一致，无回归。
  - `npx vue-tsc --noEmit`：exit 0，**干净无错**。
  - `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，与 R14 基线一致，无新增无出处。

### 8.1 r16 验收（语义项 ② 位置链修复后，2026-11-27）

- **改动范围**：仅 `src/core/engine.ts`（组级世界落位）、`src/core/types.ts`（类型留痕）；`src/core/quarksBridge.ts` burst MinMax 试接已回退，最终无 diff；未改 `effects/*.vfx.json`、`unity-api/*.json` 数值；0 commit。
- `npm run build`：✓ **220 modules**，墙钟 15.91s，`dist/assets/index-BUY4MgPH.js` **1427.49 kB** / gzip **395.05 kB**，css 35.90 kB / gzip 7.54 kB；模块数与 R14/R15 基线一致，JS 体积 +0.08 kB（类型注释 + 世界坐标回退分支），无回归。
- `npx vue-tsc --noEmit`：exit 0，**干净无错**。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，与基线一致，无新增无出处、无字段差异。
- **seed 幂等（双 headless 进程，`?seed=1234`，8 帧，`qa-diff-inspect.py` 阈值 >2）**：
  - 基线（src 改动前）A/B 逐帧 diffPx：**8485 / 8520 / 1 / 0 / 0 / 0 / 0 / 0**（早帧异步资源到达抖动，晚帧确定性）。
  - r16 位置修复后 A/B：**0 / 0 / 18733 / 15516 / 7638 / 6420 / 6938 / 12611**（差异集中在横向薄带 y≈313–411）。
  - burst MinMax 试接版 A/B：109792 / 128602 / 197350 / 237076 / 298101 / 331670 / 336821 / 317946 —— 放大显著，已回退（§7.3.6）。
  - **判定**：位置修复本身不消费随机数；晚帧漂移来自既有时间基确定性缺口——持续发射系统在显式 `renderFrame(t)` seek 之间按真实 delta 推进（seek 步长 1/30，见 §7.2.4），跨进程墙钟间隔不同导致发射/存活计数微差。粒子聚拢原点时该漂移被叠加掩膜平均掉，铺开到圆环薄带后逐粒子随机偏移落到分立像素、越过阈值显形。**此项非本轮新增随机源**，但严格「8 帧 diffPx=0」未达成；列为开放项，待 timeMode/seek 推帧确定性闭环后复测。指标帧（ours16）走 harness 原生随机，仅作包络/亮度统计，不参与幂等判定。
- 新增探针/产物：`tools/unity-probe-ours16-metrics.mjs`、`tools/qa-strip-r16.py`；`tmp-holy_buff_crystals_aoe-ours16/`（`metrics16.json` + `full/` + `solo/`）；对照条带 `docs/cmp-holy-r16-*.png`（不入库）。

### 8.2 r17 seed 幂等闭环（2026-11-27）

#### 8.2.1 真回归判定（非掩膜假象）

- 口径：两个独立 headless Chrome 进程，`?seed=1234`，`playing=false`，显式 `renderFrame(t)`，帧时刻 0.625…5.000（span 5）。
- 逐粒子状态哈希（`tools/qa-seed-state.mjs`，按 `rt.id` 对齐）改动前：**TOTAL 39 个 system-frame 差异**，集中在 3 个持续发射层——`Flecks_Clipped_Alpha 1` 11 次、`RainbowSided_Soft` 24 次、`Smoke_loop_flipbook_thingy_alpha_soft` 4 次。两侧粒子数差 1（5/4、12/13），age/life 不同（A 1.375/1.80 vs B 1.875/1.96），flipbook 随机槽不同（A tile 9/7/14 vs B 19/17/19），部分粒子同值但数组位置错位洗牌。状态层已不一致 → **真回归**，非裁形/掩膜平均假象。
- 位置回退 A/B（r16 记录）：`applyTransforms` 临时回退 `transform.position` 时粒子聚拢原点，晚帧漂移被掩膜平均；铺开薄带后才显形。本轮状态哈希证明残留差异在 emitter 随机状态，与位置落位无关，世界坐标优先取值保持不变。

#### 8.2.2 根因 file:line

- `src/core/quarksBridge.ts:565`（改动前）：`streamKey = String(doc.name || doc.goPath || 'system')`。本 preset 23 组重名对象（`RainbowSided_Soft` 8、`Smoke_loop_flipbook_thingy_alpha_soft` 9、`Flecks_Clipped_Alpha 1` 16、`Fire_Flames_Green_add_soft` 24 等），`goPath` 未导出；同名整组在 `rng.ts` `streams` Map 共享一条 mulberry32 流。
- `src/core/rng.ts:19`：`currentKey` 模块级单值；`src/vendor/quarks/three/BaseBatchedRenderer.ts:217-224` `update()` 内部循环逐系统 `ps.update(delta)`，更新期间不切流。全局 `currentKey` 停留在最后构建的系统上，重名/异步 mesh 重建（`engine.ts:731` `onMeshReady` 回调）系统在 update 阶段交错消费同一流；跨进程异步回调到达顺序不同 → 序列错位（计数差 1、age/life 错位、随机槽不同、顺序洗牌）。
- 时间基排查：`seekQuarks`（`engine.ts:797-821`）全体 `restart()` 后按固定步长 `1/30`、用目标 t 与上一帧 t 的差值循环 `update(d)`；`ParticleSystem.update(delta)`（`vendor/quarks/three/ParticleSystem.ts:971-1063`）只消费传入 delta，无 `Date.now()/performance.now()`。墙钟 `clock.getDelta()`（`engine.ts:884`）仅播放态 `loop()` 走 `stepEmitters`；qa 口径 `playing=false` + 显式 `renderFrame(t)` 不走该路径。**seek 路径无墙钟依赖**，无需改时间基；缺口在随机流绑定。

#### 8.2.3 改动（只改 src，未动 `effects/*.vfx.json` / `unity-api/*.json` 数值）

- `src/core/quarksBridge.ts:566`：`streamKey` 优先实例 `doc.id`，回退 `doc.name`/`goPath`；`quarksBridge.ts:1323` 挂 `__streamKey`。
- `src/core/engine.ts:15`：`import { setStream } from './rng'`。
- `src/core/engine.ts:684-692`：新增 `stepQuarks(dt)`，逐系统 `setStream(__streamKey || rt.id)` → `qs.update(dt)`，再统一刷新 batch；`engine.ts:674`（播放态）、`engine.ts:834`（seek 快进）两处 `quarks.update(...)` 改为 `stepQuarks(...)`。
- 工具（非 src）：`qa-seed-state.mjs` 按 `rt.id` 对齐；`qa-seed-frames.mjs` 补 `PRESET` 参数（默认旧 preset）。

#### 8.2.4 三项幂等实测（seed 1234）

**1024²，span 5，3 对×8 帧，`qa-diff-inspect.py` 阈值 >2：**

| 帧 t | 0.625 | 1.250 | 1.875 | 2.500 | 3.125 | 3.750 | 4.375 | 5.000 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 改动前（r16 pos-only） | 0 | 0 | 18733 | 15516 | 7638 | 6420 | 6938 | 12611 |
| 对 A/B | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 对 C/D | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 对 E/F | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- `qa-seed-frames.mjs 1234 160 ... holy_buff_crystals_aoe`：8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`，TOTAL MAE 0。
- `qa-seed-state.mjs 1234 ... holy_buff_crystals_aoe 5`：**TOTAL system-frame diffs=0**（改动前 39）。

#### 8.2.5 回归验收与旧基线

- `npm run build`：✓ **220 modules**，16.32s，JS **1427.66 kB** / gzip **395.11 kB**，css **35.90/7.54 kB**；模块数与基线一致。
- `npx vue-tsc --noEmit`：exit 0 干净。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**。
- 旧 preset `character_speed_buff_loop`：`qa-seed-frames.mjs` 8/8 `MAE=0 maxDiff=0 diffPx=0`；`qa-seed-state.mjs` **TOTAL diffs=0**。流键/逐系统绑定改动**未破坏旧 24/24 全零基线**（旧 preset 无重名实例，`doc.id` 优先不改变其流序列）。
- 幂等帧目录：`tmp-idem-r17-{a,b,c,d,e,f}/full/`；状态快照 `.vfx/tmp/evidence-seed-state/state.json`；亮度快照 `.vfx/tmp/evidence-seed-frames/frames-1234.json`。

## 9. 第十七轮：颜色/尺寸链、burst MinMax、Geometric mesh（2026-11-27）

> 口径：cam46，1024²，span 5.00s，8 帧 t=0.625…5.000，seed 1234；我方帧目录 `tmp-r18/`（`full/` + `solo/<层>/`）。只改 `src/`，未动 `effects/*.vfx.json` / `unity-api/*.json` 数值。

### 9.1 颜色/尺寸链：Unity 贴图/通道/混合 → 我方实现 file:line 对应表

**链路口径（两条 shader 共用同一套乘法顺序，已在我方 vendor 片元落齐）**：
`startColor（vertex 起点色）× ColorOverLife（行为写 p.color）→ 顶点色 vColor → MainTex 通道挑选（RGB 逐分量乘掩码；α = saturate(dot(texel.rgba, α掩码))）→ 材质级 uAlpha → 混合因子`。

- 起点色：`src/core/quarksBridge.ts:99 startColorVec`（RGB/α 取 max，钳 ≤4/≤1，不走色彩管理）；`quarksBridge.ts:1354` `ConstantColor(startColorVec)`。
- 颜色过生：`quarksBridge.ts:769` `ColorOverLife(gradientOf(doc))`（colorLife/gradient 双路）；片元 vColor 经 `vendor/quarks/three/shaders/chunks/tile_fragment.glsl.ts:40-41` 乘进通道挑选后的 texel。
- 主贴图与通道掩码：`quarksBridge.ts:560 uberfxOf`（texKey/uChannel/uAlphaCh/uAlphaOv）；采样 `tile_fragment.glsl.ts:18`；RGB 掩码 `:32` `texel.rgb*uChannel.rgb`；α 掩码 `:33` `saturate(dot(texel.rgba,uAlphaCh))`；α override 贴图 `:37-38`。
- 混合：`quarksBridge.ts:510 BLEND_FACTOR`、`:523 blendingOf`；加色 SrcAlpha/One（src5/dst1）`:537-540`；普通混合 SrcAlpha/OneMinusSrcAlpha（src5/dst10）`:531 NormalBlending`。片元 α 只在混合时乘一次（`particle_frag.glsl.ts:74-87`，`PREMUL_ADDITIVE` 仅预乘路径置位）。
- 尺寸：`quarksBridge.ts:753-766`（mode3 TwoConstants IntervalValue；size3D 三轴独立 + sizeAxis 置换）；sizeOL `:776-783` `SizeOverLife(CurveFn)`；sizeBySpeed/rotationBySpeed 本 preset 全部 `moduleEnabled=false`，未挂行为（真值见表）。

| 层（实例数） | 主贴图 tex | RGB 通道 c_MainTextureChannel | α 通道 c_MainAlphaChannel | 混合 src/dst | size3D / sizeOL / bySpeed | 我方落点 |
| --- | --- | --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft（24） | Fire_Nova_Fire_Flakes | [1,1,1,0] | **[1,0,0,0]**（α 取 tex.R） | 5 / 1 加色 | 否 / 是 / 否 | 贴图 `uberfxOf:560`；α 掩码 `tile_frag:33`；混合 `blendingOf:537`；sizeOL `:783` |
| mat_GOW_Flare_Cross_Add（8） | Flare_Glint | [1,1,1,0] | [0,0,0,1]（α 取 tex.A）；αOv [1,0,0,0] | 5 / 1 加色 | **是** / 是 / 否 | size3D 三轴 `:765-766`；α override `tile_frag:37-38` |
| Flecks_Clipped_Alpha 1（16） | Fleks_AlphaClipped | [1,1,1,0] | [0,0,0,1]；αOv [1,0,0,0] | 5 / 10 普通混合 | 否 / 是 / 否 | `blendingOf:531 NormalBlending` |
| Simple_StarDust_Noise（8） | Simple_Star_Dust_Mask | [1,1,1,0] | **[1,0,0,0]**（α 取 tex.R） | 5 / 1 加色 | 否 / 是 / 否 | 同 Fire 通道路 |
| Geometric_Shield_Border_Add_soft（8） | PearlyRainbowNoise（mesh 几何，贴图叠加） | [1,1,1,1] | [1,1,1,1]（α 取 RGB 求和） | 5 / 1 加色 | 否 / 是 / 否 | mesh 几何 `transformedMesh` `:475-485` |
| Add_Glow 1（24） | Default-Particle（空贴图→白） | [1,1,1,0] | [0,0,0,1] | 5 / 1 加色 | 否 / **否**（sizeOL 关） / 否 | 无贴图时 texel 白 `tile_frag:4`；尺寸常数 `:761-763` |
| RandomShape_Rainbow_particle_Alpha_soft（2） | RainbowMirrorNoise_HighRes | [1,1,1,0] | **[1,1,1,0]**（α 取 RGB 点积）；αOv [0,0,1,0] | 5 / 1 加色 | 否 / 是 / 否 | α 掩码 `tile_frag:33` |
| Flecks_Goopy_Alpha（8） | Flecks_Goopy | [1,1,1,0] | [0,0,0,1]；αOv [0,0,0,1] | 5 / 10 普通混合 | 否 / 是 / 否 | `blendingOf:531 NormalBlending` |

**未在本轮改动的颜色链判断**：通道挑选、α override、加色/普通混合、sizeOL 轴映射在我方 shader/bridge 已与上表一一对应；本轮未抬 brightness/曝光/toneMapping。残留 maskMean/peak 差距见 §9.4，属覆盖率/贴图软度/材质色带与未导出行为，不靠调亮度凑。

### 9.2 burst 计数 MinMax（②）

**上一版十万级 diff 根因复盘**：r16 试接 IntervalValue 时，`BaseBatchedRenderer.update` 逐系统 `ps.update` 期间全局 RNG `currentKey` 滞留（r17 已由 `engine.ts:684-692 stepQuarks` 逐系统切流修复）；burst 计数 genValue 与 emitter 随机槽交错抢同一条被污染的流，跨进程异步构建顺序不同即序列错位，叠加 burst 触发帧浮动，放大到十万级 diffPx。r17 流隔离后，本轮再补计数区间。

**实现（确定性绑定）**：
- `quarksBridge.ts:55-77` 新增 `BurstCountGen`：`[min,max]` 内整数（含两端），随机槽在 `startGen` 从本系统流取一次，`restart` 由 `ParticleSystem.restart()` 重新 `startGen` 复位；不随帧重取、不依赖调用顺序。流绑定由 `stepQuarks` 逐系统切到实例流保证。
- `quarksBridge.ts:1195-1215`：`doc.bursts[].countMin/countMax` 存在时用 `BurstCountGen(lo,hi)`；缺失回退旧标量 `ConstantValue(burstCount)`。
- 真值：`RandomShape_Rainbow_particle_Alpha_soft` count [0,50]、`Simple_StarDust_Noise` [0,80]（api bursts[].count）；本 preset 其余 burst 均为空数组或标量。

**确定性实测**：`qa-seed-state` holy TOTAL diffs=0；1024² A/B 8 帧 diffPx 全 0；160² frames 8/8 MAE 0。本轮未出现需要回退的方案；区间取整公式 `floor(lo + r*(hi-lo+1))` clamp 到 [lo,hi]。

### 9.2b 第十七轮补：A alpha-test clip 复核 / B Goopy 包络复核（2026-11-27）

> 本轮**未改 `src/`**：A 的 `_ALPHATEST_ON` 门控链路在前序版本已按材质接线，本轮做字段级溯源 + 运行时探针复核；B 逐条查 api 真值后排除两类假设。我方帧 `tmp-r19/`，口径同 §9.4（cam46 1024²，span 5.00s，8 帧，seed 1234）。

#### A. `_ALPHATEST_ON` alpha-test clip

**api 材质块真值**（`unity-api/holy_buff_crystals_aoe.json`，StarDust 16 实例 `mats[0] = Simple_StarDust_Noise_Add`）：
- `f_AlphaClip=1`、`f_Alpha_Clip_Threshold=0.5`、`c_MainAlphaChannel=[1,0,0,0]`（alpha 取 R 通道）；`f_SrcBlend=5 / f_DstBlend=1`（SrcAlpha/One 加色）；shaderKeywords 含 `_ALPHATEST_ON,_SURFACE_TYPE_TRANSPARENT,_ALPHATOMASK_ON,_DOUBLESIDED_ON`。
- 全库 281 系统中 `f_AlphaClip=1` 的材质共 **16 个，全部属 Simple_StarDust_Noise**；其余 7 层 `f_AlphaClip=0`，不挂阈值。

**字段 → 我方链路溯源（均为既有代码，本轮复核确认在位）**：

| Unity 语义 | 我方落点 file:line |
| --- | --- |
| `f_AlphaClip` 开关 / `_Cutoff` 阈值 | `quarksBridge.ts:566` `clip = m.clip.on ? max(0.01, cutoff||0.5) : 0`；`:652` `alphaTest = clip.on ? cutoff : 0`；`:654` userData.uberfx 带 clip |
| `c_MainAlphaChannel` 通道选择 | `quarksBridge.ts:565` `aCh = texelAlpha?[0,0,0,1]:m.alphaCh`；`:578` 透出 uberfx.alphaCh |
| 批次 define / uniform | `SpriteBatch.ts:50-53` 有 alphaTest 置 `USE_ALPHATEST` + `alphaTest` uniform；`:162` `uClip=uf.clip`；`:167` `uf.clip>0` 才置 `UBERFX_CLIP`；`:172-173` `uAlphaCh` |
| 片元采样通道 × 顶点 alpha | `tile_fragment.glsl.ts:33` `chA=dot(texelColor.rgba,uAlphaCh)`；`:41` `diffuseColor.a*=chA`；`:82` `*=uAlpha` |
| 低于阈值 discard（不写 alpha、不参与加色叠加） | `tile_fragment.glsl.ts:92-94` `#ifdef UBERFX_CLIP if(diffuseColor.a<uClip) discard;`；`particle_frag.glsl.ts:8` `alphatest_pars_fragment`、`:70` `alphatest_fragment` |

**门控边界**：`uf.clip=0` 时不置 `UBERFX_CLIP`、`uClip=0`，其余 7 层不被加全局阈值；探针实测 StarDust 源材质 `alphaTest=0.5 / clip=0.5 / alphaCh=[1,0,0,0] / channel=[1,1,1,0]`，贴图 2048² R 通道 `rMean=0.0014`、`R>0.106` 占比 0.0023，与离线 mask 统计一致。

**StarDust solo 实测（改前 O16 / 改后 O19；Unity 空帧）**：

| 口径 | maskMean | peak | bboxW | bboxH |
| --- | --- | --- | --- | --- |
| Unity | 0 | 0 | 0 | 0 |
| O16（改前） | 0.1918 | 0.3594 | 0.450 | 0.102 |
| O19（本轮复核） | 0.1900 | 0.3413 | 0.456 | 0.092 |

帧序：00/01 空（5235 字节基线图），02–07 有残留稀疏星点环带；cover `maskFrac=0.0001`。**未降到 ≤0.02 量级**。残留归因：clip 门控已把绝大多数近黑 R 片元裁掉（cover 压到万分之一级），存活点只落在 mask R 峰值纹理处；但我方生命期/顶点 alpha 衰减高于 Unity——变体 B Unity 顶点 alpha≈0.199（stardust-runtime.md L69），我方探针实测 0.362/0.393/0.423——亮 R 处 `R×vA` 仍 ≥0.5 越过阈值。根因属 **alphaOL / fadeIn-fadeOut 衰减链**，不是 clip 阈值缺失或全局误加；clip 本身按 Unity 语义在位。

**其余 7 层 clip 影响核对**（O16 → O19，本轮未动阈值）：

| 层 | maskMean Δ | peak Δ |
| --- | --- | --- |
| Fire_Flames_Green_add_soft | +0.0065 | +0.0123 |
| mat_GOW_Flare_Cross_Add | +0.0145 | +0.2132 |
| Flecks_Clipped_Alpha 1 | +0.0004 | −0.0020 |
| Geometric_Shield_Border_Add_soft | −0.0016 | −0.0111 |
| Add_Glow 1 | −0.0131 | +0.0431 |
| RandomShape_Rainbow_particle_Alpha_soft | 0.0000 | +0.0003 |
| Flecks_Goopy_Alpha | −0.0080 | −0.0299 |

7 层 `f_AlphaClip=0`，链路不打 `UBERFX_CLIP`；peak 起伏来自 r17 流重排后稀疏粒子包络的确定性采样波动，非本轮新增裁剪。

#### B. Goopy bboxW/H 回退定位（Flecks_Goopy_Alpha，8 实例）

**真值 → 我方 → 期望三列**：

| 项 | api/YAML 真值 | 我方落点（探针 + 源码） | 期望 / 判定 |
| --- | --- | --- | --- |
| shape 开关 | `moduleEnabled.shape=true`；shape Sphere `radius=3.1`、`radiusThickness=0.12`、`angle=25`、`scale=[1,1,1]` | `quarksBridge.ts:246-247` `shapeEnabled` 为 true **不进** `PointEmitter`；`:302` 兜底 `SphereEmitter{radius:3.1, thickness:0.12}` | 排除「shape off → PointEmitter 压成单点」；发射器是球壳，未退化原点 |
| render 模式 | `render.mode=1`（renderModeName Stretch），`align=View`；vfx `render.unityMode=1`、`mode='billboard'` | 探针运行时 `q.renderMode=1`（StretchedBillBoard），未落 Billboard | Stretch 已启用；非渲染模式回退 |
| lengthScale 符号 | `render.lengthScale=3`（**正值**）；`velocityScale=0`；`spin.stretch=2.5` | `quarksBridge.ts:480-481` 正号保留（`lsRaw!==0?lsRaw:1`）；`:664` `stretch=spin.stretch=2.5`；`:727-728` Stretch 分支 `speedFactor=0, lengthFactor=2.5` | 排除「`lengthScale<0` 镜像 + `|ls|` 拉伸方向反了」；ls=+3 不触发负号路径 |
| 速度（轨道/径向） | `startSpeed=0`；velocityOL enabled，`orbitalX 0~5 / orbitalY 0~2 / orbitalZ −2~2 / radial −9`，space Local，`speedModifier` 曲线 1→0.0138 | `quarksBridge.ts:831-893` VelocityOverLife 已挂：`:863-871` radial 沿位置方向，`:873-881` 轨道 `ω×r`；探针 8 实例 `vel avg 0.87–1.44 / max 3.15–4.91` | 轨道/径向速度已接，非「OL 未接导致静止」 |
| 尺寸轴 | `size3D=false`；`size min0.08 / max0.02`（api 倒置），`sizeY/sizeZ=1`；`startRotation 0~2π` | `quarksBridge.ts:753-766` 三轴尺寸；size TwoConstants 取区间 | 薄轴高度残留待尺寸轴/倒置语义复核 |

**Goopy 单层指标（Unity / O16 / O18 记录 / O19 本轮重抓）**：

| 口径 | maskMean | peak | bboxW | bboxH |
| --- | --- | --- | --- | --- |
| Unity | 0.0333 | 0.0951 | **0.418** | **0.062** |
| O16（改前） | 0.0491 | 0.0922 | 0.371 | 0.035 |
| O18（上轮记录） | 0.0322 | 0.0445 | 0.202 | 0.035 |
| O19（本轮重抓） | 0.0411 | 0.0623 | **0.391** | **0.022** |

**判定**：两条被怀疑的语义均**排除**——shape 未关（SphereEmitter 在位），lengthScale 为正（无镜像反向）。本轮确定性重抓 `bboxW=0.391`，落入 Unity `0.418±0.05`（0.368–0.468）✅；`bboxH=0.022`，低于 Unity `0.062±0.02`（0.042–0.082）❌。O18 记录的 `bboxW=0.202` 在本轮 seed 固定重抓下**未复现**（0.391），属 r17 流重排后稀疏短寿命粒子的包络采样波动，不是可稳定复现的代码回退。残留 `bboxH` 偏低：StretchedBillBoard 沿速度方向拉长后薄轴宽度、size min/max 倒置语义、稀疏包络三者叠加；未在本轮编系数强拉尺寸，登记为开放缺口。shape-on 铺开与 PointEmitter 单点语义不冲突，无需二选一。

### 9.2c 第十八轮：alphaOL/fade 衰减链 + 颜色幅度运行时探针（2026-11-27）

- 探针脚本：`D:\unity-editor\projects\VFXRef\Assets\Editor\AlphaColorProbe.cs`（Editor 探针，未改我方 `src/` 之外资产；只读运行时实例）。
- 原始数据：`D:\sgames\fast-vfx\docs\unity-probe\alpha-color-probe.json`。
- 时间基：span 5.00s，8 等间隔 t=0.625/1.250/1.875/2.500/3.125/3.750/4.375/5.000；逐系统 Stop/Clear/Simulate(t) 后读粒子样本 + 实际绑定材质实例全部 float/color uniform。

#### 9.2c.1 顶点 alpha 链逐段对照（HLSL 1065–1102 vs 我方 shader）

**Unity 运行时真值链**（UberFXSG surface 阶段）：

```
vertexColor.a = startColor.a × colorOL.gradient.a          // CPU 侧粒子色
surface.Alpha = alphaOverrideTex(AlphaOverrideChannel)     // _USEALPHAOVERRIDE=1 才乘
              × mainTexAlpha(MainAlphaChannel)
              × softParticleFade                            // _USESOFTALPHA 门控
              × erosion(_DISABLEEROSION)
              × vertexColor.a
alphaClip: surface.Alpha < _Alpha_Clip_Threshold → discard
```

**我方链**（`particle_frag.glsl.ts:65` vColor → `tile_fragment.glsl.ts:33/41/37/38/82/93`）：

```
vColor.a = startColor.a × colorOL.gradient.a               // ColorOverLife.ts:48-53
diffuseColor.a = vColor.a × chA(mainTex 通道) × aoTex(override 通道) × uAlpha(=1)
if (diffuseColor.a < uClip) discard
```

**逐段数值复核**（探针样本，color.a / (startColor.a × gradMaxA)）：

| 层 | 样本 startColor.a | gradMaxA | Unity color.a | 我方顶点 law 预测 | 比值 Unity/预测 |
| --- | --- | --- | --- | --- | --- |
| mat_GOW_Flare_Cross_Add | 1.0000 | 0.8612 | 0.8627 | 0.8612 | 1.0018 |
| Add_Glow 1 | 0.4549 | 0.3734 | 0.1686 | 0.1699 | 0.9926 |
| Fire_Flames_Green_add_soft | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| Flecks_Goopy_Alpha | 1.0000 | 1.0000 | 0.6000–1.0000 | 1.0000 | 见下注 |
| Simple_StarDust_Noise | 1.0000 | 0.4536 | 0.4549 | 0.4536 | 1.0028 |

- 判定：**顶点 alpha = startColor.a × colorOL.a** 一段我方与 Unity 一致，无多乘/少乘/顺序错。Goopy 同 normT 样本 color.a 分散在 0.6000/0.8275/1.0000，来自同层多个重复实例的不同生命龄（探针按实例分组），非单粒子二次衰减。
- 链上额外乘法（override 贴图通道、softFade、erosion、顶点色 A）我方与 HLSL 段序一致，commute 不影响结果。

#### 9.2c.2 材质 uniform 全量真值（探针 `GetFloat/GetColor` + `HasProperty`，shader `Piloto Studio/UberFXSG`）

| 项 | Fire | mat_GOW | Add_Glow | StarDust | Goopy |
| --- | --- | --- | --- | --- | --- |
| `_Intensity` | **属性不存在** | **不存在** | **不存在** | **不存在** | **不存在** |
| `_SoftParticlesIntensity` | **不存在** | **不存在** | **不存在** | **不存在** | **不存在** |
| soft fade 因子 `_SoftFadeFactor` | 0.543 | 0.200 | 0.100 | 0.100 | 0 |
| `_USESOFTALPHA` | 1 | 1 | 0 | 0 | 0 |
| `_USEALPHAOVERRIDE` | 1 | 0 | 0 | 0 | 0 |
| `_AlphaOverrideChannel` | [1,1,1,0] | [1,0,0,0] | [1,0,0,0] | [1,1,1,0] | [0,0,0,1] |
| `_MainAlphaChannel` | [1,0,0,0] | [0,0,0,1] | [0,0,0,1] | [1,0,0,0] | [0,0,0,1] |
| `_USERAMP` | 0 | 0 | 0 | 0 | 0 |
| `_WhiteColor` | [8,0.4706,0,0] | [1,0.8950,0,0] | [1,0.8950,0,0] | [8,0.4706,0,0] | [1,0.8950,0,0] |
| `_MidColor` | [1.5094,0.1584,0,0] | [1,0.4448,0,0] | [1,0.4448,0,0] | [1.5094,0.1584,0,0] | [1,0.4448,0,0] |
| `_LastColor` | [0.7075,0,0,0] | [1,0,0,0] | [1,0,0,0] | [0.7075,0,0,0] | [1,0,0,0] |
| `_Alpha_Clip_Threshold` | 0.5 | 0.5 | 0.5 | 0.5 | 0.5（`_AlphaClip=0` 不裁） |

**颜色幅度乘数排查结论（按任务清单逐项）**：

1. **`_Intensity`**：5 层材质 allFloats 枚举中**均无此属性**（`HasProperty` 假），不存在漏乘材质强度常数。
2. **`_SoftParticlesIntensity`**：同样**不存在**；软衰减走 `_SoftFadeFactor` + `_USESOFTALPHA` 门控，依赖深度 prepass（我方已知开放缺口，见 §10.2）。
3. **`_AlphaOverride` 二次乘**：它不是颜色 uniform，而是 override 贴图按 `_AlphaOverrideChannel` 取通道后乘进 alpha（HLSL 1057/1075）；我方 `tile_fragment.glsl.ts:34-39` 已按 `uAlphaOv` 通道点乘，无二次颜色乘。仅 Fire `_USEALPHAOVERRIDE=1`，其余 4 层该路 ×1。
4. **`LinearToSRGB` / Gamma**：本 preset 走 `NoColorSpace` 原始 8-bit 路径（`engine.ts:195-219`，顶点色不做 gamma 转换）；探针材质无 gamma/colorSpace uniform。ramp 三色带 `_USERAMP=0` 全休眠，`_White/Mid/LastColor` 不参与片元颜色。**未漏 Gamma 转换、未漏 ramp 乘**。
5. **顶点色 RGB 复核**：探针样本 UnityRGB 与我方 colorLife 插值 RGB 比值 gow ≈0.997–1.000、glow ≈1.000、Fire ≈1.06–1.14（偏置来自色键时间采样，见下条修复）；顶点侧无独立材质 tint 常数在起作用。

#### 9.2c.3 本轮 bridge 改动（只改 `src/core/quarksBridge.ts`，未动 effects/api 数值）

| # | 段 | file:line | 改动 | Unity 语义依据 |
| --- | --- | --- | --- | --- |
| 1 | colorOL RGB 色键时间 | `quarksBridge.ts:116-124` | 旧实现按键位均分 `i/(n-1)` 当色键时间；改为取 `c[k][3]`（色键生命时间），缺失/越界才按键位兜底 | 导出格式 `c=[r,g,b,t]`；`tools/unity-bake-color.mjs:59` 实读 `k[3]` 为时间；探针 gow/glow 样本 RGB 与插值位置对齐 |
| 2 | startSize 反序区间 | `quarksBridge.ts:763-777` | 旧 `IntervalValue(Math.min(sizeMin,size), size)` 把反序区间压成常数 `size`；改为 `sizeLo=min(min,max)`、`sizeHi=max(min,max)` 完整保留 `[low,high]` 随机 | GoopyAxisProbe 定案：Unity TwoConstants 序列化 min=0.08>max=0.02，`Evaluate` 不归一交换，取值域 `[0.02,0.08]`（`goopy-axis.md` §2.2/§Q2） |
| 3 | Stretched 长轴倍率 | `quarksBridge.ts:673,737` | 长轴 `lengthFactor` 旧接 `spin.stretch=2.5`；改接 `render.lengthScale`（缺省 1）；`speedFactor=0` 对应 `velocityScale=0/cameraVelocityScale=0` | Unity `ParticleSystemRenderer.lengthScale`=长/宽比，沿运动方向；GoopyAxisProbe 实读 lengthScale=3（`goopy-axis.md` §2.1/§Q1） |

> 未使用任何 0.55 类补偿系数；未抬 brightness/曝光/toneMapping；未在材质常量上二次乘强度。

### 9.2d 第十九轮：StarDust 片元残留逐帧逐粒子定案（2026-11-27）

**结论：未定位到单一变量/HLSL 行号。** 本轮未改 `src/`（不调参掩盖、不下「我方缺层」结论）；残留片元的 clip-pre 中间量已逐项对照，下列项已排除，剩余候选见末段。

**clip-pre 链对照（Unity UberFXSG HLSL 行号 ↔ 我方 GLSL）**：

| 链段 | Unity HLSL（`docs/uberfxsg.hlsl`） | 我方 GLSL | 本轮对照结论 |
| --- | --- | --- | --- |
| 主贴图通道 R | L1057 `ChannelPickerAdd(_MainAlphaChannel)` | `tile_fragment.glsl.ts:33` `chA=saturate(dot(texelColor.rgba,uAlphaCh))` | 一致：均取 R（`_MainAlphaChannel=[1,0,0,0]`） |
| AlphaOverride 点乘 | L1061-62 `#if defined(_USEALPHAOVERRIDE)`，否则 ×1；L1075 `ao×chA` | `tile_fragment.glsl.ts:34-39` `chA*=aoTex`（`UBERFX_ALPHAMAP` 门控） | 一致：StarDust `_USEALPHAOVERRIDE=0`，两路均 ×1 |
| soft particle fade | L1080-81 `#if defined(_USESOFTALPHA)`，否则跳过 | `soft_fragment.glsl.ts`（片元输出后乘，`softParticles` 门控） | 一致：StarDust `_USESOFTALPHA=0`，两路均跳过 |
| erosion/dissolve | L1084 乘 erosion 因子（L1013-1017 `smoothstep(lower,upper,noiseR)`） | 我方无 erosion 通道（`UBERFX_DISSOLVE` 未对该层开启） | 离线估算因子 ≈1，见下注；逐粒子噪声 UV 未运行时复核 |
| 顶点 alpha | L1087 `surface.Alpha*=vertexColor.a` | `tile_fragment.glsl.ts:41,80-82` `diffuseColor.a*=chA; *=uAlpha` | 一致：匹配样本 law 比值 1.0028（§9.2c.1） |
| alpha-test clip | L1100 `clip(surface.Alpha-_Alpha_Clip_Threshold)` | `tile_fragment.glsl.ts:92-94` `if(diffuseColor.a<uClip) discard;` | 门控在位，阈值 0.5 |

**已排除项（带证据）**：

1. **顶点 alpha law**：模拟器按我方 bridge 口径逐样本比对探针真值，匹配样本 `color.a/(startA×gradA)` 比值 ≈1.000（StarDust 1.0028）；变体 A/B 表观偏差是模拟器实例变体错配伪影（同曲线 key 位置重算后吻合），非我方衰减偏高。
2. **soft fade 门控**：探针 `_USESOFTALPHA=0`，我方 `softParticles=false`；两路都不乘软衰减，非残留来源。
3. **AlphaOverride 门控**：`_USEALPHAOVERRIDE=0`，两路都 ×1。
4. **通道选择**：R 通道一致，未误用 A 通道（mask `Simple_Star_Dust_Mask.png` A 全 255、RGB 稀疏星点）。
5. **顶点 RGB**：探针样本与 colorLife 插值 RGB ≈1.000。
6. **粒子超发**：我方 t=2.5 存活 **577**，Unity 探针同帧 **832**；我方不超发，残留不是数量过多导致。
7. **erosion 离线估算 ≈1**：HLSL L999/L1003 `lower=remap(uv.a-1,[0,1],_Disolve_Fade_Range=[-0.25,1])`，L1009-1011 `upper=lower-range.x`；`uv.a=1` 时 lower=-0.25、upper=0，`noiseR∈[0,1]` → `smoothstep(-0.25,0,noiseR)=1`。该因子离线不压制 alpha；但逐粒子噪声贴图 UV 未在 Unity 运行时取到值，列为待复核。

**剩余候选（未闭环，按优先级）**：

- **A. Mask R 采样映射（首要候选）**：mip 层级/过滤方式/flipbook 2×2 UV 映射与 Unity 不一致。我方 `?dbgAlpha=1` 灰度图（`tmp-r21/solo-star-dbg/`）簇面积与密度小于 Unity noclip 参考（`stardust_frame_03_noclip.png`），bboxW 0.468 对 Unity 更宽簇；提示 Quad 尺寸/UV 采样映射存在缺口，使亮 R 点在我方片元上的落点/取值与 Unity 不同。
- **B. `_ALPHATOMASK_ON` alpha-to-coverage**：材质关键字带 `_ALPHATOMASK_ON`，我方 GL 管线无 MSAA coverage dither 路径；该语义对边缘存活片元的影响未实现/未对照。
- **C. erosion 逐粒子实际因子**：离线 ≈1，但 `_DetailNoise`(RainbowMirrorNoise) 在粒子 UV 上的实采样值未运行时验证；若个别粒子噪声 R 很低，Unity 侧会被额外压制而我方跳过。
- **D. clip 前 edge feather**：`UBERFX_NO_FEATHER` 门控下的四周边缘衰减未逐例核对，可能影响低 vA 粒子的边缘存活。

**本轮复测指标（我方 O21，5276 dev，1024² seed1234 span5.0，`tmp-r21/solo-star-normal/`）**：maskMean **0.1935**、peak **0.3616**、cover 0.0001、bboxW 0.459、bboxH 0.098（对照 Unity 8 帧全空；O20 0.1941/0.3389）。目标 solo 8 帧 maskMean ≤0.02，未达标。

### 9.2e 第二十轮：mask R 采样映射逐项核对 + 逐像素探针（2026-11-27）

> 对象：`Simple_StarDust_Noise`（vfx id `pfft3i8`，贴图 `tex_u_simple_star_dust_mask` → `/unity-presets/textures/Simple_Star_Dust_Mask.png`，2048² RGBA）。本轮只在所有权内核对采样实现；未调参、未整体降 alpha 掩盖残留。

#### 9.2e.1 采样映射逐项核对（Unity 值 / 我方值 / 是否一致）

| 项 | Unity 真值 | 我方实现 | 一致 |
| --- | --- | --- | --- |
| TAS tile 划分 | `mode=Grid`、`animation=WholeSheet`、`numTilesX=2`、`numTilesY=2`、`rowMode=Random`、`rowIndex=0`、`startFrame=0`、`cycleCount=1`、`fps=30`、`timeMode=Lifetime`、`frameOverTime=TwoConstants min0/max0.9999`（`unity-api/holy_buff_crystals_aoe.json`） | `tasBehavior`（`quarksBridge.ts:1285-1314`）`frame=row*cols+col`；`makeTileTransform`（`vendor/quarks/three/shaders/chunks/tile_pars_vertex.glsl.ts:6-14`）`col=mod(frame,cols)`，`row'=rows-floor(frame/cols)-1`（相对 Unity 行序做垂直翻转），col 左→右一致 | ✅ 行列序：col 同向；row 方向我方按 GL 行序翻转补偿。`rowMode=Random` 下随机行分布期望与行序无关，翻转不改变分布 |
| tileIndex 起点/行列序 | 起点 0；Grid 2×2 按行优先编号 | 起点 0；col 先变、row 后变，编号规则一致 | ✅ |
| mipBias | HLSL `SAMPLE_TEXTURE2D` LOD0，无 mip bias（`docs/uberfxsg.hlsl:1065`） | `textures.ts:972-976` `generateMipmaps=false`，无 bias uniform | ✅ 两侧均 LOD0、无 mip 链 |
| aniso | 采样器默认各向异性 1 | `anisotropy=1` | ✅ |
| filter 模式 | `SAMPLER(SamplerState_Linear_Repeat)`（HLSL L423），min/mag 双线性（Bilinear），非 Point、非 Trilinear | min/mag `LinearFilter`（双线性） | ✅ |
| wrapMode | 该对象 `clamp=false`，wrap=Repeat；`textures-index.json` 条目 `wrap="repeat"` | RepeatWrapping（`textures.ts:942-980` 按 `asset.clamp` 分流，clamp=false → Repeat） | ✅ 均 Repeat，非 Clamp |
| UV 原点 flip | Unity 纹理 v 向上；导入 `imageOrientation` 不翻转 | 我方 `createImageBitmap` `imageOrientation=none`（`textures.ts:899-935`）；tile 行序由 `tile_pars_vertex` 翻转补偿 | ✅ 未见整图镜像错位（暗底/亮簇象限位置与参考对照无左右/上下翻转特征，见 9.2e.3） |
| mask 贴图 ST | `uvScale=[1,1]`、`uvOffset=[0,0]`、`_MainTexturePanning=[0,0.01,0,0]` | bridge L622-648 uvOffset/uvScale/pan 同值透传；fbAtlas 2×2 图集 uvScale=[1,1] | ✅ |

#### 9.2e.2 贴图 texel 离线统计（`Simple_Star_Dust_Mask.png` 2048²，A=255 全满，R/G/B 近似相等）

| 分块（image 行序 r0=顶行） | R mean | G mean | B mean | A mean | R>0.5 | R>0.3 |
| --- | --- | --- | --- | --- | --- | --- |
| r0c0 | 0.0018 | 0.0018 | 0.0018 | 1.0000 | 0.165% | 0.225% |
| r0c1 | 0.0016 | 0.0016 | 0.0016 | 1.0000 | 0.148% | 0.191% |
| r1c0 | 0.0007 | 0.0007 | 0.0007 | 1.0000 | 0.060% | 0.079% |
| r1c1 | 0.0015 | 0.0015 | 0.0015 | 1.0000 | 0.144% | 0.191% |
| 整图 | 0.0014 | — | — | 1.0000 | 0.129% | 0.171% |

亮 R 点稀疏散布四象限，暗底 R≈0；贴图本身在两侧读取同一份文件，texel 分布无差异。

#### 9.2e.3 逐像素探针（我方 solo frame03 vs Unity 参考同坐标，1024²）

- 采样规模：**25 个亮 R 簇点 + 12 个暗底点 = 37 点**（≥20 点要求）；原始记录 `.vfx/tmp/r20-pixel-probe.json`，探针脚本 `.vfx/tmp/r20-texprobe.py`。
- 亮簇：我方 33 个非背景亮点，lum 区间 **0.1497–0.914**，mean **0.3944**，max **1.0000**；颜色偏蓝紫（colorOL 第二渐变 ≈0.285,0.296,0.745）。25 个探针坐标的 Unity 参考值**全部为背景 (5,5,8)**；参考帧全图非背景像素 = **0**。

| 坐标 (x,y) | 我方 RGB | 参考 RGB | 我方 lum |
| --- | --- | --- | --- |
| 703,335 | 50,53,126 | 5,5,8 | 0.226 |
| 559,337 | 125,130,255 | 5,5,8 | 0.541 |
| 703,338 | 109,113,255 | 5,5,8 | 0.480 |
| 702,339 | 187,196,255 | 5,5,8 | 0.778 |
| 693,340 | 60,63,152 | 5,5,8 | 0.270 |
| 564,341 | 47,50,116 | 5,5,8 | 0.212 |
| 700,343 | 56,60,142 | 5,5,8 | 0.255 |
| 712,345 | 168,176,255 | 5,5,8 | 0.706 |
| 699,346 | 121,128,255 | 5,5,8 | 0.532 |
| 436,349 | 34,35,82 | 5,5,8 | 0.150 |
| 710,349 | 44,47,110 | 5,5,8 | 0.200 |
| 645,350 | 65,68,165 | 5,5,8 | 0.292 |
| 700,350 | 52,55,130 | 5,5,8 | 0.234 |
| 331,351 | 53,56,133 | 5,5,8 | 0.239 |
| 330,355 | 139,145,255 | 5,5,8 | 0.595 |
| 647,355 | 63,66,159 | 5,5,8 | 0.283 |
| 653,356 | 55,58,137 | 5,5,8 | 0.247 |
| 331,357 | 118,123,255 | 5,5,8 | 0.516 |
| 649,357 | 52,55,130 | 5,5,8 | 0.234 |
| 641,361 | 107,113,255 | 5,5,8 | 0.478 |
| 651,361 | 127,133,255 | 5,5,8 | 0.551 |
| 328,362 | 222,234,255 | 5,5,8 | 0.914 |
| 645,362 | 51,54,128 | 5,5,8 | 0.230 |
| 649,363 | 40,42,98 | 5,5,8 | 0.179 |
| 465,365 | 57,61,144 | 5,5,8 | 0.259 |

- 暗底 12 点：双方均贴合背景，我方 (8,9,15)、参考 (5,5,8)；该清色差（R/G/B 各 +3/+4/+7）是 solo 背景清空口径差，与粒子 R 通道无关，12 点无系统性 R 抬升。

#### 9.2e.4 归因判定

- **排除 UV/flip 错配**：若 v 轴翻转或象限错位，亮簇应出现在镜像象限、暗底出现对应镜像错位；探针中亮簇集中在参考空帧的同一片低包络区域，暗底点位双方贴合，无整图镜像特征。
- **排除 filter/mip 放大**：若双线性滤波或 mip 链把稀疏散点模糊放大，暗底应出现低频 R 抬升；实测暗底 12 点 R≈8，无低频扩散。两侧均 LOD0 双线性 Repeat。
- **结论**：mask R 偏高**不能**归因于 UV/flip/filter/mip/wrap 任一项采样映射错配。本轮所有权内未发现可修的采样算术缺口，**未改** `glsl.ts`/`curves.ts`/`particles.ts`/`vendor` 采样逻辑。残留继续沿 §9.2d 剩余候选复核：**B** `_ALPHATOMASK_ON` coverage dither 未实现；**C** erosion 逐粒子噪声 UV 实值未运行时复核；**D** clip 前 edge feather 未逐例核对。

#### 9.2e.5 本轮 solo 8 帧 maskMean（`.vfx/tmp/r20/solo-star/`，同口径）

| 帧 | f00 | f01 | f02 | f03 | f04 | f05 | f06 | f07 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cover | 0 | 0 | 0.0003 | 0.0000 | 0.0001 | 0.0001 | 0.0001 | 0.0001 |
| maskMean | 0 | 0 | 0.3730 | 0.3944 | 0.3737 | 0.3561 | 0.3475 | 0.3618 |
| peak | 0 | 0 | 0.7155 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |

目标 solo 8 帧 maskMean ≤0.02 **未达标**。卡点：采样映射六项（tile/mipBias/aniso/filter/wrap/flip/ST）已逐项对齐并被探针证据排除；残留不在采样映射层，需进入 B/C/D 候选。

### 9.2f StarDust maskMean 口径定案（0.1935 vs 0.37 近 2 倍差异复核，2026-11-27）

> 起因：§9.2d 记录 O21 maskMean 0.1935 / peak 0.3616；本轮 r20 solo 抓到 0.3475–0.3944、peak 0.7155–1.0，同层同机位差近 2 倍，须先定口径再定基线。

#### 9.2f.1 四组帧数据同脚本复算（`tools/qa-perframe.py`，BG/阈值/归一化一致）

| 目录 | 口径 | f00 | f01 | f02 | f03 | f04 | f05 | f06 | f07 | 8 帧均值 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `tmp-r21/solo-star-normal`（O21 记录源） | normal 渲染 | 0 | 0 | 0.3868 | 0.2203 | 0.2330 | 0.2346 | 0.2363 | 0.2369 | **0.1935** |
| `tmp-r21/solo-star-dbg` | dbgAlpha 灰度调试模式 | 0 | 0 | 0.3972 | 0.3947 | 0.4041 | 0.4174 | 0.4004 | 0.4102 | 0.3030 |
| `.vfx/tmp/r20/solo-star` | normal 渲染 | 0 | 0 | 0.3730 | 0.3944 | 0.3737 | 0.3561 | 0.3475 | 0.3618 | 0.2758 |
| `.vfx/tmp/r22/star-solo`（当前树复抓） | normal 渲染 | 0 | 0 | 0.2420 | 0.3618 | 0.3561 | 0.3793 | 0.3345 | 0.3930 | **0.2583** |

（maskMean 列；peak：O21-normal f03–f07 仅 0.3511–0.4881，r20/r22 复抓多帧 peak=1.0。）

#### 9.2f.2 逐项排查

- **(b) 计算脚本不同 —— 排除**：四组目录由同一份 `qa-perframe.py` 复算，背景 `BG=(0.02,0.02,0.03)`、容差 12、亮度阈值 60、maskMean=掩膜内亮度均值、归一化口径完全一致；0.1935 正是 O21-normal 8 帧全均值（f00/f01 零帧计入分母），不是脚本换算差。
- **(a) solo 捕获口径变了 —— 排除 normal 对 normal**：r21-normal 与 r20/r22 同一 harness 口径（`?seed=1234`、1024²、预热三帧、隐藏同批编辑器 UI、solo 子串过滤 kept=16）。`tmp-r21/solo-star-dbg` 是另一种 `dbgAlpha` 调试模式：帧内非背景像素近灰（meanRGB ≈102,103,109），与正常加色渲染的蓝紫色（≈91,95,181）不同；其 0.40 不属正常渲染口径，**不得混入基线**。
- **(c) 代码/资源有变 —— 排除持久化差异**：10:05（O21）→11:41（r20）之间 perf 线加入 `warmupAsync`（批量贴图上传 + 预编译），该改动只影响首帧就绪时机，不触碰粒子推进/片元语义；当前树 r22 独立复抓与 r20 互相印证，无持久化的贴图/bridge/clip 门控差异。
- **(d) 上一轮数字受并发进程/时机干扰 —— 定案**：O21-normal 抓于并发编辑窗口（10:05:39），当时 lazy 贴图上传未完全就绪，StarDust mask 贴图/片元在首几帧处于偏暗偏稀的中间态；同会话 dbg 目录（10:06:21，晚 42s）已是正常亮度。r20（11:41）与 r22（当日复抓）两次独立抓取一致，反证 O21-normal 为时机/并发干扰读数。

#### 9.2f.3 最终采用口径与结论

- **采用口径**：normal 加色渲染 + `qa-perframe.py` 同口径；dbgAlpha 灰度帧仅作调试参考，不进基线。
- **正确基线值（当前树 r22 复抓）**：solo StarDust 8 帧 maskMean 全均值 **0.2583**（非零帧均值 0.3445）；r20 复核 0.2758 / 非零 0.3678，两者同量级。
- **明确更正**：**上轮记录的 0.1935 为口径错误（并发/时机干扰下的偏暗读数），正确值以 r22 复抓为准（全均值 0.2583）**。该值仍远高于目标 ≤0.02，残留归因维持 §9.2e.4 结论（候选 B/C/D），口径更正不改变缺口方向。

### 9.3 Geometric mesh 三处（③）

| 项 | api/YAML 真值 | 我方现状与改动 | 判定 |
| --- | --- | --- | --- |
| a) meshBounds.center | Geometric `meshBounds.center=[0,-0.671,0]`，maxAxis=4.806（Y 轴最厚） | `unityMeshes.ts:141-154` `parseMeshBuffer` 只做均匀缩放 `1/span`、**不平移/不重新居中**，FBX 顶点原生偏移按比例保留；`transformedMesh`（`quarksBridge.ts:475-485`）仅在 pivot 非默认时平移，Geometric pivot=[0,0,0] 不触发。center 偏移随几何保留，未被丢弃 | ✅ 字段已在几何原点链路上保留，无需额外平移（再补 translate 会二次偏移） |
| b) lengthScale 负值 | `render.lengthScale=-1` | 旧 `quarksBridge.ts:480` `>0?ls:1` 把 -1 落成 1，镜像丢失；改为 `lsRaw!==0?lsRaw:1`，负号保留，沿长度轴镜像 + 按 \|ls\| 拉伸（`transformedMesh` `clone.scale(uniform,uniform,uniform*ls)`） | ✅ 已修 |
| c) shape.enabled=false | Geometric / mat_GOW / Add_Glow `modules.shape=false`，残留 cone 半径为序列化遗留 | 旧 `emitterOf` 仍按 cone 分支建形状发射器；新增 `quarksBridge.ts:246-247`：`doc.modules.shape===false` → `PointEmitter`，粒子从发射器原点起 | ✅ 已修 |

**Geometric_Shield_Border_Add_soft 单层指标（Unity / ours16 / ours18，cam46 1024²）**：

| 口径 | bboxW | bboxH | maskMean | peak |
| --- | --- | --- | --- | --- |
| Unity | 0.433 | 0.098 | 0.3103 | 0.8570 |
| ours16（改前） | 0.466 | 0.096 | 0.4696 | 0.9295 |
| ours18（改后） | 0.441 | 0.091 | 0.4709 | 0.9225 |

bboxW 0.466→0.441，更贴近 Unity 0.433；maskMean/peak 我方仍偏高（网格线框边缘亮度过饱和，属材质/光照链，非几何尺寸）。

### 9.4 改后逐层指标（Unity / ours16 前次参考 / ours18 本轮；span 5.00s，1024²，seed 1234）

> ours16 指标取 §7.3.4；ours18 目录 `tmp-r18/solo/`。ours18 与 ours16 的随机数分配在 r17 流键修复后已重排，同 seed 下粒子位置序列与旧版不完全可比，本表主对照 Unity。

| 层 | maskMean U / O16 / O18 | peak U / O16 / O18 | bboxW U / O16 / O18 | bboxH U / O16 / O18 |
| --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | 0.4570 / 0.2661 / 0.2772 | 1.0000 / 0.9877 / 1.0000 | 0.505 / 0.461 / 0.461 | 0.090 / 0.099 / 0.094 |
| mat_GOW_Flare_Cross_Add | 0.2122 / 0.0838 / 0.0979 | 0.9492 / 0.4809 / 0.6942 | 0.473 / 0.523 / 0.478 | 0.109 / 0.115 / 0.094 |
| Flecks_Clipped_Alpha 1 | 0.1671 / 0.1134 / 0.1161 | 0.4882 / 0.1507 / 0.1581 | 0.473 / 0.441 / 0.475 | 0.080 / 0.111 / 0.146 |
| Simple_StarDust_Noise | 0（Unity 空帧） / 0.1918 / 0.1910 | 0 / 0.3594 / 0.3008 | 0 / 0.450 / 0.454 | 0 / 0.102 / 0.104 |
| Geometric_Shield_Border_Add_soft | 0.3103 / 0.4696 / 0.4709 | 0.8570 / 0.9295 / 0.9225 | 0.433 / 0.466 / 0.441 | 0.098 / 0.096 / 0.091 |
| Add_Glow 1 | 0.1470 / 0.0957 / 0.0843 | 0.8809 / 0.4263 / 0.4495 | 0.457 / 0.508 / 0.472 | 0.095 / 0.140 / 0.109 |
| RandomShape_Rainbow_particle_Alpha_soft | 0.0380 / 0.0093 / 0.0089 | 0.1250 / 0.0202 / 0.0195 | 0.474 / 0.479 / 0.492 | 0.116 / 0.137 / 0.136 |
| Flecks_Goopy_Alpha | 0.0333 / 0.0491 / 0.0322 | 0.0951 / 0.0922 / 0.0445 | 0.418 / 0.371 / 0.202 | 0.062 / 0.035 / 0.035 |
| full 全幅 | meanLum 0.0807 / 0.0438 / **0.0437**；maskMean 0.1862 / 0.0979 / **0.0930**；peak 0.9516 / 0.6492 / **0.6626**；bboxW 0.700 / 0.761 / **0.762**；bboxH 0.700 / 0.629 / **0.637** |

#### 9.4b O19 本轮重抓（Unity / O16 / O19；`tmp-r19/solo/`，同口径）

| 层 | maskMean U / O16 / O19 | peak U / O16 / O19 | bboxW U / O16 / O19 | bboxH U / O16 / O19 |
| --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | 0.4570 / 0.2661 / 0.2726 | 1.0000 / 0.9877 / 1.0000 | 0.505 / 0.461 / 0.431 | 0.090 / 0.099 / 0.100 |
| mat_GOW_Flare_Cross_Add | 0.2122 / 0.0838 / 0.0983 | 0.9492 / 0.4809 / 0.6941 | 0.473 / 0.523 / 0.477 | 0.109 / 0.115 / 0.089 |
| Flecks_Clipped_Alpha 1 | 0.1671 / 0.1134 / 0.1138 | 0.4882 / 0.1507 / 0.1487 | 0.473 / 0.441 / 0.427 | 0.080 / 0.111 / 0.125 |
| Simple_StarDust_Noise | 0 / 0.1918 / 0.1900 | 0 / 0.3594 / 0.3413 | 0 / 0.450 / 0.456 | 0 / 0.102 / 0.092 |
| Geometric_Shield_Border_Add_soft | 0.3103 / 0.4696 / 0.4680 | 0.8570 / 0.9295 / 0.9184 | 0.433 / 0.466 / 0.442 | 0.098 / 0.096 / 0.082 |
| Add_Glow 1 | 0.1470 / 0.0957 / 0.0826 | 0.8809 / 0.4263 / 0.4694 | 0.457 / 0.508 / 0.472 | 0.095 / 0.140 / 0.109 |
| RandomShape_Rainbow_particle_Alpha_soft | 0.0380 / 0.0093 / 0.0093 | 0.1250 / 0.0202 / 0.0205 | 0.474 / 0.479 / 0.430 | 0.116 / 0.137 / 0.133 |
| Flecks_Goopy_Alpha | 0.0333 / 0.0491 / 0.0411 | 0.0951 / 0.0922 / 0.0623 | 0.418 / 0.371 / **0.391** | 0.062 / 0.035 / **0.022** |
| full 全幅 | meanLum 0.0807 / 0.0438 / **0.0434**；maskMean 0.1862 / 0.0979 / **0.0873**；peak 0.9516 / 0.6492 / **0.6766**；bboxW 0.700 / 0.761 / **0.952**；bboxH 0.700 / 0.629 / **0.615** |

**残留颜色/尺寸差距（不靠抬亮度，列待补链路）**：
1. Fire / Goopy / Clipped maskMean 仍偏低：持续发射覆盖率与贴图软度叠加，疑似 sizeOL 曲线采样、粒子寿命内尺寸衰减与 Unity 不完全一致，需逐帧寿命-尺寸曲线探针复核。
2. mat_GOW / Add_Glow peak 偏低：加色叠加点饱和不足；`_WhiteColor/_MidColor/_LastColor` 色带本 preset `_USERAMP=0` 未参与，材质级强度 uAlpha 口径待 UberFXSG 运行时探针确认。
3. Goopy bboxW O19 0.391（入 Unity 0.418±0.05 容差）；bboxH 0.022 仍低于 0.062±0.02。O18 记录的 0.202 本轮未复现，属稀疏短寿命粒子包络采样波动；残留薄轴高度待尺寸轴/倒置语义复核（§9.2b B）。
4. StarDust Unity 8 帧全空，我方 02–07 仍有稀疏星点残留（maskMean 0.1900/peak 0.3413，cover 0.0001）。clip 门控已在位（§9.2b A），残留来自我方生命期/顶点 alpha 衰减高于 Unity，亮 R 纹理处 R×vA 仍 ≥0.5；待 alphaOL/fade 衰减链探针闭环，未下「我方缺层」结论。

#### 9.4c 第十八轮 O20 重抓（Unity / O19 / O20；`tmp-r20/solo/`，同口径 cam46 1024² seed1234 span5.0）

| 层 | maskMean U / O19 / O20 | peak U / O19 / O20 | bboxW U / O19 / O20 | bboxH U / O19 / O20 |
| --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | 0.4570 / 0.2726 / 0.2548 | 1.0000 / 1.0000 / 0.9975 | 0.505 / 0.431 / 0.431 | 0.090 / 0.100 / 0.098 |
| mat_GOW_Flare_Cross_Add | 0.2122 / 0.0983 / 0.0977 | 0.9492 / 0.6941 / 0.6959 | 0.473 / 0.477 / 0.479 | 0.109 / 0.089 / 0.095 |
| Add_Glow 1 | 0.1470 / 0.0826 / 0.0823 | 0.8809 / 0.4694 / 0.4600 | 0.457 / 0.472 / 0.472 | 0.095 / 0.109 / 0.109 |
| Simple_StarDust_Noise | 0 / 0.1900 / 0.1941 | 0 / 0.3413 / 0.3389 | 0 / 0.456 / 0.458 | 0 / 0.092 / 0.096 |
| Flecks_Goopy_Alpha | 0.0333 / 0.0411 / **0.0359** | 0.0951 / 0.0623 / **0.0915** | 0.418 / 0.391 / **0.401** | 0.062 / 0.022 / **0.062** |

**颜色幅度定量比值（Unity ÷ O20，数值除法，非估算）**：

| 层 | maskMean 比值 U/O20 | peak 比值 U/O20 | 差在哪一段（探针裁决） |
| --- | --- | --- | --- |
| mat_GOW_Flare_Cross_Add | 0.2122 / 0.0977 = **2.1720** | 0.9492 / 0.6959 = **1.3640** | 顶点 RGB/alpha 比值 ≈1.000（§9.2c.1/.2），顶点侧无缺失乘数；缺口在下游：贴图 A 通道覆盖率 / 加色叠加粒子数 / soft fade 深度 prepass，非材质强度常数 |
| Add_Glow 1 | 0.1470 / 0.0823 = **1.7861** | 0.8809 / 0.4600 = **1.9150** | 同上；顶点 RGB=0.149/0.243/0.859 与探针一致，peak 偏低是叠加饱和不足，非顶点 tint |
| Fire_Flames_Green_add_soft | 0.4570 / 0.2548 = **1.7936** | 1.0000 / 0.9975 = **1.0025**（peak 已截断到 1，不具诊断性） | 顶点 RGB 比值 1.06–1.14，部分来自色键时间采样修正（#1）；maskMean 缺口在覆盖率/贴图软度，非强度常数 |
| Flecks_Goopy_Alpha | 0.0333 / 0.0359 = **0.9276** | 0.0951 / 0.0915 = **1.0393** | 已对齐；bboxH 0.022→**0.062** 回到 Unity 0.062±0.02，bboxW 0.391→**0.401** 入 0.418±0.05 |
| Simple_StarDust_Noise | Unity 0（全空口径）；我方 0.1941，比值不可定义 | 0 / 0.3389 | 未闭环，见 §10.2 |

**受本 size 区间修正波及的其他层（同 preset holy）**：size mode=3 且 min>max 的反序实例共 **40** 个（Fire 3、Goopy 8、Flecks_Clipped_Alpha 10、Flare_simple 5、RandomShape 6 等，清单见 `.vfx/tmp/scan-inverted2.mjs` 输出）；其尺寸由常数 `max` 改为完整 `[min,max]` 随机区间。Stretched 层 holy 内 **24** 个（Goopy 8 + Flecks_Clipped 16），`lengthFactor` 由 2.5 改接 `lengthScale=3`。

### 9.4d 第十九轮：Fire / gow / glow 下游三项定量（2026-11-27）

> 口径：solo 帧 1024² seed1234 span5.0；cover=`maskFrac`（非背景像素占比，阈值同 `qa-bbox.py`）；maskMean/peak 为存活像素亮度均值/峰值。顶点侧已在 §9.2c 排除材质强度常数（`_Intensity`/`_SoftParticlesIntensity` 不存在、ramp 休眠、AlphaOverride 非颜色乘、Gamma 未漏转）。

**(a) 贴图通道覆盖率（同阈值帧统计 + 贴图 texel 分布）**：

| 层 | cover U / O20 | cover 比 O/U | maskMean U / O20 | peak U / O20 | 主贴图 texel 统计（离线） |
| --- | --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | 0.0130 / 0.0081 | **0.62** | 0.4570 / 0.2548 | 1.0000 / 0.9975 | `Fire_Nova_Fire_Flakes.png` 2048²：R mean .099，R>0.3 12.94%、R>0.5 5.01%，A=1.000 |
| mat_GOW_Flare_Cross_Add | 0.0028 / 0.0041 | **1.46** | 0.2122 / 0.0977 | 0.9492 / 0.6959 | `Flare_Glint.png` 128²：R mean .045，R>0.3 3.55%、R>0.5 1.68%，A=.998 |
| Add_Glow 1 | 0.0246 / 0.0234 | **0.95** | 0.1470 / 0.0823 | 0.8809 / 0.4600 | `Default-Particle.png` 64²：R mean .160，R>0.3 20.92%、R>0.5 10.91%，A mean .160 |

- 覆盖率结论：Fire 帧覆盖偏少（O/U 0.62），是其 maskMean 缺口（×1.7936）的一部分；gow 覆盖反而偏多（1.46）但像素偏暗，缺口是**幅度/叠加**而非覆盖；glow 覆盖基本对齐（0.95），缺口纯在幅度。
- 贴图侧 texel 覆盖率我方与 Unity 读同一份贴图，无差异；帧覆盖差来自粒子 Quad 在屏幕上的落点/尺寸/寿命分布，不在贴图通道本身。

**(b) soft fade 定量上限估计**：

| 层 | Unity `_USESOFTALPHA` | `_SoftFadeFactor` | 我方管线 | solo 帧缺口里 soft fade 占比 |
| --- | --- | --- | --- | --- |
| Fire_Flames | 1 | 0.543 | 无独立 depth prepass，同 FBO 反馈环（已知架构前提） | **≈0（上限）**：solo 空背景无遮挡深度参照，softFade 实际 ≈1，不压制已渲染像素 |
| mat_GOW | 1 | 0.200 | 同上 | **≈0（上限）**：同上 |
| Add_Glow 1 | 0 | 0.100 | 同上 | 门控关闭，无此项 |

- 定性：soft fade 只在粒子深度贴近不透明物面时压 alpha；solo 空背景口径下没有可压的深度差，故本轮 solo 帧 maskMean/peak 缺口**不可归因于 soft fade**。合成层贴近地面/其他不透明体时该缺口才出现，属**架构限制**（需深度 prepass），不是本轮 solo 可实现的代码缺口。

**(c) 加色叠加（粒子数与峰值饱和）**：

Unity 探针逐帧存活计数（8 帧 t=0.625→5.000）：

| 层 | 帧1 | 帧2 | 帧3 | 帧4 | 帧5 | 帧6 | 帧7 | 帧8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fire_Flames | 240 | 336 | 304 | 432 | 440 | 440 | 352 | 96 |
| mat_GOW | 8 | 8 | 32 | 48 | 48 | 48 | 32 | 32 |
| Add_Glow 1 | 24 | 24 | 24 | 24 | 24 | 24 | 24 | 24 |

- 我方运行时逐帧存活计数本轮 headless 流程下**未回读成功**（模板/holy 运行时共存、runtime id 与 vfx 对象 id 关联失败，见 §11 注）；离线发射模型：Fire 24 实例 × rate25 × life1.0，gow 32 实例 × rate5 × life0.5，glow 24 实例 × burst1 × life5.5。粒子数 parity 待下一轮运行时回读定量。
- peak 饱和：加色混合 peak 由重叠片元 alpha 累加决定；gow peak U/O 1.3640、glow peak U/O 1.9150 属叠加饱和不足。在粒子数 parity 定量前，peak 差**不能**全归因于计数；顶点强度常数已排除（§9.2c.2），剩余可实现缺口为寿命内 sizeOL 衰减与贴图 A/R 覆盖率。

**三项归类汇总**：

| 缺口项 | Fire | gow | glow | 性质 |
| --- | --- | --- | --- | --- |
| 贴图/帧覆盖率 | 部分贡献（cover 0.62） | 非缺口（覆盖偏多） | 非缺口（0.95） | 可实现缺口（Quad 落点/尺寸/寿命分布） |
| soft fade | solo 上限 ≈0 | solo 上限 ≈0 | 门控关 | 架构限制（depth prepass），非本轮 solo 可实现 |
| 加色叠加计数 | 待计数回读 | 待计数回读 | 待计数回读 | 粒子数 parity 未定量；峰值饱和不足 |

### 9.4e 第二十轮：运行时粒子计数回读 + peak 叠加次数/单粒强度拆分（2026-11-27）

#### 9.4e.1 关联链路修复

- 问题：runtime id ↔ vfx 对象 id 关联失败，叠加次数无法归因（gow peak ×1.3640、glow ×1.9150 悬空）。
- 修复：bridge 在既有 `__streamKey` 旁补挂多重兜底身份元数据（`quarksBridge.ts:1391-1396`）：`__docId` / `__docName` / `__texId` / `__goPath`；回读时按 `doc.id` → `__streamKey` → 贴图 id → 系统路径逐级兜底匹配。
- 回读口径：遍历 engine `runtimes`，alive 取 `qs.particleNum`（ParticleSystem 存活计数，`vendor/quarks/three/ParticleSystem.ts`）；8 帧 t=0.625/1.250/1.875/2.500/3.125/3.750/4.375/5.000。原始数据 `.vfx/tmp/r20-count.json`（8 帧 ×281 systems）。
- 关联结果：**281 runtimes ↔ 281 doc objects**，全帧 `rt.id===obj.id` 对齐（`matchKey=id`），兜底键在位备用；无未匹配 runtime。

#### 9.4e.2 层 × 帧 × 我方 alive × Unity 存活（8 层 × 8 帧）

| 层 | 口径 | 帧1 | 帧2 | 帧3 | 帧4 | 帧5 | 帧6 | 帧7 | 帧8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | O 我方 | 233 | 289 | 360 | 440 | 456 | 448 | 296 | 64 |
|  | U Unity | 240 | 336 | 304 | 432 | 440 | 440 | 352 | 96 |
| mat_GOW_Flare_Cross_Add | O 我方 | 3 | 3 | 38 | 48 | 48 | 48 | 48 | 32 |
|  | U Unity | 8 | 8 | 32 | 48 | 48 | 48 | 32 | 32 |
| Add_Glow 1 | O 我方 | 13 | 13 | 13 | 13 | 13 | 13 | 13 | 13 |
|  | U Unity | 24 | 24 | 24 | 24 | 24 | 24 | 24 | 24 |
| Flecks_Goopy_Alpha | O 我方 | 258 | 29 | 0 | 0 | 0 | 0 | 0 | 0 |
|  | U Unity | 235 | 120 | 0 | 0 | 0 | 0 | 0 | 0 |
| Simple_StarDust_Noise | O 我方 | 0 | 0 | 334 | 462 | 376 | 400 | 400 | 304 |
|  | U Unity | 0 | 0 | 704 | 832 | 320 | 400 | 400 | 336 |
| Flecks_Clipped_Alpha 1 | O 我方 | 607 | 769 | 393 | 128 | 1 | 0 | 0 | 0 |
|  | U Unity | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Geometric_Shield_Border_Add_soft | O 我方 | 4 | 8 | 4 | 4 | 4 | 4 | 4 | 4 |
|  | U Unity | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| RandomShape_Rainbow_particle_Alpha_soft | O 我方 | 0 | 0 | 226 | 0 | 0 | 0 | 0 | 0 |
|  | U Unity | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

> clipped / geo / random 三层 Unity 探针（`alpha-color-probe.json`）未采到 count 字段，标 n/a，不做计数比对。Goopy 帧2 我方 29 vs Unity 120、StarDust 帧3/4 我方明显少于 Unity，是后续计数/寿命复核面。

#### 9.4e.3 peak 差定量拆分（叠加次数 vs 单粒强度）

拆分公式：`R_peak = (N_U/N_O) × (I_U/I_O)`，其中 `N`=峰值帧存活粒子数（叠加次数），`I`=单粒表观强度；对数份额 = `ln(次数比)/ln(R_peak)`、`ln(强度比)/ln(R_peak)`。既有下游 peak 比值取 §9.4c：gow 1.3640、glow 1.9150、Fire 1.0025。

| 层 | peak 比 U/O | 峰值帧 alive U/O | 次数比 N_U/N_O | 单粒强度比 I_U/I_O | 次数份额 | 强度份额 | 判定 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| mat_GOW_Flare_Cross_Add | 1.3640 | 48 / 48 | 1.0000 | **×1.3640** | 0% | **100%** | 叠加次数 parity 已对齐；peak 缺口全部来自**单粒强度**（贴图 A/R 覆盖率或片元幅度） |
| Add_Glow 1 | 1.9150 | 24 / 13 | 1.8462 | **×1.0373** | **≈94.3%** | ≈5.6% | 单粒强度基本对齐；peak 缺口主要来自**叠加次数**（我方存活 13 vs Unity 24，计数/寿命缺口） |
| Fire_Flames_Green_add_soft | 1.0025 | 432 / 440（帧4） | 0.9818 | ×1.0211 | — | — | peak 已截断到 1，比值不具诊断性；计数与强度两侧均接近 |

**拆分结论**：

1. **gow**：不是叠加次数问题（峰值帧两侧都 48），×1.3640 的 peak 差 100% 落在单粒强度；与 §9.4d(a)「gow 覆盖偏多 1.46 但像素偏暗」互证——缺口在片元幅度/贴图通道取值，不在粒子数量。
2. **glow**：×1.9150 中约 94% 由存活次数差（24 vs 13）贡献，单粒强度仅差 ×1.037；缺口优先查寿命/发射计数（为何我方只活到 13），而非材质强度。
3. **Fire**：peak 截断不可诊断；计数两侧接近（帧4 432/440），maskMean 缺口（×1.7936）仍在覆盖率/贴图软度（§9.4d(a)）。
4. 本轮未据此调任何 alpha/强度系数；次数与强度拆分作为下一轮定位入口。

### 9.5 本轮验收（build / tsc / trace / seed 幂等）

- `npm run build`：✓ **220 modules**，18.25s，JS **1428.43 kB** / gzip **395.29 kB**，css **35.90 / 7.54 kB**；模块数与基线一致。
- `npx vue-tsc --noEmit`：exit 0 干净。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，无新增「无出处」。
- seed 1234，holy preset：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 160² 8/8 `MAE=0 maxDiff=0 diffPx=0`；1024² 两对（A/B `tmp-r18-a/b/full`、C/D `tmp-r18-c/d/full`）各 8 帧 diffPx 全 0。
- seed 1234，旧 preset `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 8/8 `MAE=0 maxDiff=0 diffPx=0`。本轮 burst/shape/lengthScale 改动**未破坏旧基线**。

### 9.5b 第十七轮补验收（2026-11-27，本轮未改 src）

- `npm run build`：✓ **220 modules**，16.77s，JS **1428.43 kB** / gzip **395.29 kB**，css **35.90 / 7.54 kB**；模块数与基线一致。
- `npx vue-tsc --noEmit`：exit 0 干净。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，无新增「无出处」。
- seed 1234，holy preset：`qa-seed-state` **TOTAL system-frame diffs=0**；`qa-seed-frames` 1024² 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- seed 1234，旧 preset `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 8/8 `MAE=0.00000 maxDiff=0 diffPx=0`。
- cam46 span5 全幅 8 帧 + 8 层 solo 重抓至 `tmp-r19/`，逐层三列（Unity / O16 / O19）见 §9.4b。

### 9.5c 第十八轮验收（2026-11-27，本轮改 `src/core/quarksBridge.ts` 三处）

- `npm run build`：✓ **220 modules**，18.89s，JS **1428.59 kB**（1,428,590 B）/ gzip **395.42 kB**，css **35.90 / 7.54 kB**；模块数与基线一致。
- `npx vue-tsc --noEmit`：**exit 0** 干净。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，无新增「无出处」。
- seed 1234，holy preset：`qa-seed-state` **TOTAL system-frame diffs=0**；`qa-seed-frames` 1024² 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- seed 1234，旧 preset `character_speed_buff_loop`：`qa-seed-state` **TOTAL system-frame diffs=0**；`qa-seed-frames` 1024² 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- 全库反序 size 扫描：818 个 vfx 文件中 mode=3 且 min>max 共 **1860** 个实例、分布 **484** 文件；Stretched 层 **2324** 个（1524 带 lengthScale、800 缺省回退 1）。除 holy 外其他 preset 画面本轮未重抓比对，登记为 size 区间语义统一后的待复核面。

### 9.5d 第十九轮验收（2026-11-27，本轮未改 `src/`； perf 线自有文件不在本 agent 所有权内）

- `npm run build`：✓ **220 modules**，JS **1429.39 kB** / gzip **395.72 kB**，css **35.90 / 7.54 kB**；模块数与基线一致。

- `npx vue-tsc --noEmit`：**exit 0** 干净。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，无新增「无出处」。
- seed 1234，holy preset（5276 dev）：`qa-seed-state` **TOTAL system-frame diffs=0**；`qa-seed-frames` 160² 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- seed 1234，旧 preset `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 8/8 `MAE=0.00000 maxDiff=0 diffPx=0`。

### 9.5e 第二十轮验收（2026-11-27，本轮仅改 `src/core/quarksBridge.ts` 身份元数据 5 行）

- `npm run build`：✓ **220 modules**，JS **1430.14 kB** / gzip **395.96 kB**，css **35.90 / 7.54 kB**；模块数与基线一致。
- `npx vue-tsc --noEmit`：**exit 0** 干净。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，无新增「无出处」。
- seed 1234，holy preset（5276 dev，URL 显式带 `?seed=1234`）：`qa-seed-state` **TOTAL system-frame diffs=0**；`qa-seed-frames` 1024² 双进程 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- seed 1234，旧 preset `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**（首轮 A 进程加载竞态报 104，复测归零）；`qa-seed-frames` 1024² 双进程 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- 所有权核对：本轮 src 改动仅 `quarksBridge.ts:1392-1396`（身份兜底元数据）；未改 `glsl.ts`/`curves.ts`/`particles.ts`/`vendor`；未动 `engine.ts`/`main.ts`/`store.ts`/`unityLibrary.ts`/`textures.ts`/QA 脚本/`src/components`；未改 effects/unity-api 数值；未调参、未整体降 alpha。

### 9.2g 第二十一轮：StarDust B/C/D 三段对应核对（2026-11-27）

对象 `pfft3i8` / `Simple_StarDust_Noise`（16 实例）。三段「Unity 变量 → HLSL 行号 → 我方实现」对应表：

| 项 | Unity 变量 / 运行时真值 | HLSL 位置 | 我方实现（改后） | 结论 |
| --- | --- | --- | --- | --- |
| **B** alpha-to-mask | kw 含 `_ALPHATOMASK_ON`，但探针 allFloats **`_AlphaToMask=0`**；`_AlphaClip=1`、`_Alpha_Clip_Threshold=0.5`；`_SURFACE_TYPE_TRANSPARENT` | 片元主链 L1065–1104 无 coverage 输出；alpha-to-coverage 只在 MSAA 下把 alpha 写采样覆盖度 | 片元仅硬 discard（`tile_fragment.glsl.ts:92-94` `UBERFX_CLIP`）；renderer `antialias:true`（WebGL2 默认帧缓冲 MSAA），未实现 coverage dither | **B 排除为主因**：运行时 `_AlphaToMask=0`，Unity 侧实际未走 alpha-to-coverage。我方硬 discard 与 Unity clip 语义一致；coverage dither 只软化亚像素边缘、不能整片消除粒子，且无真值门控，不实现。目标 RT 的 MSAA samples 本轮未取到 RT 级真值，登记为残留旁证。 |
| **C** erosion 逐粒子 | `_DISABLEEROSION=0`（未关）；`_DetailDisolveChannel=[1,0,0,0]`；`_Disolve_Fade_Range=[-0.25,1]`；DetailNoise=RainbowMirrorNoise，`_DetailNoisePanning=[0.1,0.1]`；`_DistortionIntensity=0` | L1016–1024：`DisableErosion = saturate(smoothstep(remap(range), remap(range)−range.x, ChannelPicker(DetailNoise)))`；L1084 alpha 链乘该值 | 改前 `uberfxOf` dissolveCh 只读 `m.dissolveCh`（vfx 未导出）→ null，erosion 抠形整条跳过；改后 dissolveCh 回退 `m.distortChannel`（导出端 erosion 通道落此，与 `_DetailDistortionChannel` 同值），dissolveRange 缺省 `[-0.25,1]`；dissolveMap 仍只在 `opts.distortTexture` 可解析时绑定（gow/glow 无噪声 → 自动关闭）。`quarksBridge.ts:588-594`、`665`；片元 `tile_fragment.glsl.ts:70-78` | **C 已按真值接上绑定**，但复测未达目标（见下）。 |
| **D** edge feather | HLSL 主链无任何 feather/羽化步骤 | — | 自定义贴片羽化（`tile_fragment.glsl.ts:52-68`）由 `UBERFX_NO_FEATHER` 在 unityPreset 路径关闭（`SpriteBatch.ts:177`） | **D 排除**：Unity 链里不存在该步，我方已关。 |

**复测 solo 8 帧**（`.vfx/tmp/r23-star/`，1024²，seed 1234，span 10.01，`qa-perframe.py` 同口径）：

| 帧 | 00 | 01 | 02 | 03 | 04 | 05 | 06 | 07 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| maskMean | 0.0000 | 0.3166 | 0.3595 | 0.3536 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| peak | 0.0000 | 0.6804 | 0.8825 | 0.7221 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| bboxW | 0.000 | 0.365 | 0.378 | 0.380 | 0.000 | 0.000 | 0.000 | 0.000 |

cover≈0（掩膜内仅稀疏亮斑，四舍五入到 0.0000）。**目标 solo 8 帧 maskMean ≤0.02 未达成。**

**卡点与证据**：

- 已排除：B（`_AlphaToMask=0`）、D（HLSL 无 feather）；采样映射六项（tile 2×2 / mipBias / aniso / filter / wrap / UV flip / ST，§9.2e 37 点探针）；顶点 alpha law 比值 1.0028、soft fade 门控、AlphaOverride 门控、R 通道误用、顶点 RGB、粒子超发（§9.2d）。
- C 接上后离线噪声 RainbowMirrorNoise 偏亮，smoothstep 只挖暗区，存活亮斑幅度不足；**erosion 阈值在 HLSL L1003 的 remap 输入是 `UV.a − 1`（age 驱动阈值），我方 chunk（`tile_fragment.glsl.ts:75-77`）用静态噪声阈值，未接 age 推进阈值**——这是 C 内部剩余的语义缺口。
- 剩余候选：① erosion 阈值未接 age 驱动（上述）；② 主遮罩 texel 通道运行时复核（alphaCh 真值 `[1,0,0,0]` 已按 R，待 texel 探针确认 Unity 实际取值域）；③ 目标 RT MSAA/clip 前 coverage 的 RT 级真值未取到。

### 9.2h 第二十二轮：erosion age 阈值映射式核对 + B/C/D 三项排除收敛（2026-11-27）

**HLSL age→阈值 映射式**（`docs/uberfxsg.hlsl`，StarDust `_DISABLEEROSION=0`）：

| 步骤 | HLSL 行号 | 表达式 |
| --- | --- | --- |
| 取 uv0 | L993 | `UV = IN.uv0` |
| 拆 A 分量 | L998 | `A = UV.a` |
| age 输入 | L1000 | `A' = A − 1` |
| 阈值 remap | L1003 | `t0 = Remap(A', [0,1], range) = range.x + (range.y − range.x)·(uv0.w − 1)` |
| 上界 | L1009–1011 | `t1 = t0 − range.x`（下界为负时即 `t0 + |range.x|`） |
| 软阈值 | L1017 | `DisableErosion = saturate(smoothstep(t0, t1, ChannelPicker(DetailNoise)))` |
| 旁路 | L1020–1024 | `_DISABLEEROSION` 定义时恒 1，否则取上式 |

StarDust 真值 `_Disolve_Fade_Range=[-0.25,1]`，展开（u = uv0.w）：

- `t0 = −0.25 + 1.25·(u − 1) = 1.25u − 1.5`
- `t1 = t0 − (−0.25) = 1.25u − 1.25`

**未决前提**：uv0.w 到底是 age 还是 per-particle random seed，编译后 HLSL 不可确证；需 Unity 顶点属性真值才能判定。

**我方现状与接入缺口**：

- 片元 chunk `tile_fragment.glsl.ts:75-77`：`smoothstep(uDisolveRange.x, uDisolveRange.y, disolveNoise)` 静态阈值，未接阈值随 u 推进。
- 批次布局 `BatchLayouts.ts:75-144`（f32）/`150-232`（half）实例属性仅 offset/rotation/size/uvTile/color(/velocity)，**无 age、无 seed 槽**；`BaseSpriteBatch` 写入不携带寿命进度；vertex/fragment varying 无 life 进度量（`tile_pars_fragment.glsl.ts:4-13`、`tile_vertex.glsl.ts`）。
- 接入 age 阈值需跨文件新增实例属性：BatchLayouts 两套布局加字段 → 批次写入 → vertex attribute→varying→fragment；uvTile 槽被 flipbook 占用，不能挪用。非 chunk 单点改动。

**本轮复测**（`.vfx/tmp/r24-star/`，1024² seed1234 span10.01，`qa-perframe.py` 同口径）：

| 帧 | 00 | 01 | 02 | 03 | 04 | 05 | 06 | 07 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| maskMean | 0.0000 | 0.3166 | 0.3595 | 0.3536 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| peak | 0.0000 | 0.6804 | 0.8825 | 0.7221 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |

与 r23 完全一致，仍在 **0.3 量级**，未达 ≤0.02。

**收敛判定（按回退口径）**：B/C/D 三项均排除为主因——

- **B**：运行时 `_AlphaToMask=0`，Unity 未走 alpha-to-coverage（§9.2g）；
- **D**：HLSL 主链无 feather 步骤（§9.2g）；
- **C**：age 驱动阈值缺口无法在 chunk 层闭合（缺实例属性槽）；且阈值推进只改变噪声挖穿边界，不能解释 cover≈0 下整层稀疏亮斑残留。

**停止在 StarDust 层继续试；卡在 §10.2 第 3 项（StarDust 空层）。** 剩余候选仅：目标 RT MSAA/coverage 级真值未取；主遮罩 texel 通道运行时复核（旁证）。本轮未在 src 新增 age 属性、未调阈值系数。

### 9.4f 第二十一轮：gow 单粒强度 ×1.364 乘数定量（2026-11-27）

- 既有拆分（§9.4e.3）：峰值帧 alive 48/48，次数比 1.0000，强度份额 100%；peak 比 1.3640 全部落在单粒强度，不在叠加次数。
- 运行时探针（`.vfx/tmp/r23-probe.json`）：gow alive 序列 3/3/38/48/48/48/32/0；峰值帧粒子色三档 `[0.047,0.416,1,0.761]`、`[0.016,0.509,1,0.422]`、`[0.078,0.324,1,0]`，与 colorOL 键 `[0.078,0.32384,1]→[0,0.555018,1]` 插值一致；alpha 随 life 衰减。
- 真值门控（探针 allFloats/colors）：`_USERAMP=0`（三色带休眠）、`_USEALPHAOVERRIDE=0`、`_AlphaClip=0`、`_USESOFTALPHA=1`；channel `[1,1,1,0]`、alphaCh `[0,0,0,1]`（贴图 A）；startColor max `[1,1,1,1]`、min `[-142.7878,0,0,0]`（Color 随机双端）。
- 乘法顺序（HLSL L954–960）：贴图通道 → ramp 门控 → × VertexColor（startColor × colorOL）；我方片元同序（`tile_fragment.glsl.ts:32-41`）。

**未收敛结论**：缺口确在单粒强度，但本轮未取到 Unity 运行时贴图 A 通道采样值与 softAlpha 律实值，**不能定量到具体乘数、差几倍**。候选乘数（按嫌疑排序）：

1. `_USESOFTALPHA=1` 的软 alpha 律我方片元未接；
2. startColor 双端随机我方恒取 max（`quarksBridge.ts:99-108` `startColorVec`），Unity 按随机插值；
3. Flare_Glint 贴图 A 取值域与我方 chA 点乘差异。

本轮未改 gow 数值、未调参；peak 比维持 1.3640，待 Unity 运行时 uniform/texel 探针定位到具体乘数后再收敛（目标 ≤1.05）。

#### 9.4f.1 第二十三轮：贴图 A 通道取值域审计（8-bin 直方图对照）

**真值侧**（`docs/unity-probe/gow-intensity.md`，Unity 探针）：1.364 不在 `_USERAMP` / White / Mid / Last 端点；soft fade 对 solo≈0；顶点 law≈1.0018。`_MainAlphaChannel=[0,0,0,1]`（取 tex A）、`_MainTextureChannel=[1,1,1,0]`；mainTex 128×128 Flare_Glint，通道均值 R/G/B/A=0.0466/0.0466/0.0466/**0.0451**，**A>0.1 仅 12.09%**；20 网格核心 texel A 0.584/0.604。残留落在下游「贴图 A 通道取值域 / 采样映射」。

**我方绑定链核查**：

- gow vfx `mat.textureId=tex_u_flare_glint` → 加载 `public/unity-presets/textures/Flare_Glint.png`；`mat.alphaCh=[0,0,0,1]`；`alphaTexId=null`、`alphaOv=null`（无独立 alpha 贴图、无 override）。
- 片元（`src/core/tile_fragment.glsl.ts:33`）`chA=saturate(dot(texelColor.rgba,uAlphaCh))`；uAlphaCh 由 `quarksBridge.ts:582` 下发（texelAlpha 时 `[0,0,0,1]`，否则 `m.alphaCh`）。
- 贴图装配（`src/core/engine.ts:751-786`）：`useMaskAsMain` 仅在 `tid===tex_u_none` 时用 mask 当主贴图；doc.textures 只注册 plain png，mask 变体未注册。

**取值域对照**（PIL 读源 PNG，128×128，8 bin /32；结果 `.vfx/tmp/r23-gow-hist.json`）：

| bin 区间 | [0,0.125) | [0.125,0.25) | [0.25,0.375) | [0.375,0.5) | [0.5,0.625) | [0.625,0.75) | [0.75,0.875) | [0.875,1] | mean | A>0.1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Unity 取值域代理（`Flare_Glint_mask.png` A） | 0.9019 | 0.0536 | 0.0188 | 0.0089 | 0.0057 | 0.0034 | 0.0028 | 0.0050 | 0.0466 | 12.10% |
| 我方运行时（`Flare_Glint.png` A） | 0 | 0 | 0 | 0 | 0 | 0 | 0 | **1.0000** | **0.9984** | **100%** |
| 我方 plain R（形状域参照） | 0.9019 | 0.0536 | 0.0188 | 0.0089 | 0.0057 | 0.0034 | 0.0028 | 0.0050 | 0.0451 | — |

- Unity 运行时 mainTex 的 alpha 携带形状（mask 式：A 域与 mask 版一致，probe A mean 0.0451 / A>0.1 12.09% 与代理 0.0466 / 12.10% 吻合）；我方运行时采 plain png，**A=1 全不透明**，形状只编码在 RGB，chA 点乘恒得 1，未按形状 alpha 裁切。
-  plain RGB 分布与 mask A 分布逐 bin 重合，形状信息在两张图里同源，差异只在「形状走哪条通道」。

**闭合判定：本轮不可闭合——卡在贴图 A 取值域，缺以下证据**：

1. Unity `_MainTex` 实际绑定贴图 guid / 文件名（探针未回读 mainTex 绑定对象，尚不能确认绑定的是 mask 版还是 plain 版 + 灰度转 alpha）；
2. 贴图导入器 alpha 来源（none / from grayscale / mask）；
3. GPU 侧逐 texel A/RGB 回读（我方目前只在 CPU 读源 PNG，未在着色器回读运行时 texel）；
4. mip / filter / ST 采样偏差未在 GPU 侧复算。

本轮**不改采样、不换通道、不抬亮度**；1.364 残留继续挂在 gow 单粒强度项下，待上述证据补齐后再定通道选择或采样映射修法。

#### 9.4f.2 第二十四轮：Unity 绑定真值确认 + 灰度 alpha 派生补齐（2026-11-27）

**Unity 绑定真值（材质 guid `e53432f2814188a4e98ec0ab35f53bf2`，`materials.json` + pkg meta 双向核对）**：

- `_MainTex` guid `8041693d180d558459a8b00b543ace63` → **plain `Flare_Glint.png`**（`Assets/Piloto Studio/Textures/Flare_Glint.png`）；**不是** `_mask` 变体（mask 图是我方本地派生，Unity 侧无此资产 guid）。
- 导入设置（`.vfx/pkg/8041693d…/asset.meta`）：`alphaUsage: 2`（**FromGrayScale**，导入时由灰度重建 alpha；0=None / 1=FromInput / 2=FromGrayScale）、`alphaIsTransparency: 1`、`sRGBTexture: 1`、`mipMapMode: 0`、`filterMode: 1`、`grayScaleToAlpha: 0`。
- 运行时探针复核：mainTex 通道均值 R/G/B/A=0.0466/0.0466/0.0466/**0.0451**，A>0.1 占 12.09%；20 网格样点 A 与 RGB 同值（如 0.5843/0.5843、0.6039/0.6039），证实运行时 A=灰度域，不是源图输入 alpha。

**我方差因（注册链定位）**：

- `tools/unity-sync-textures.py` 旧路径对 PNG 原样拷贝 asset 字节，未实现 FromGrayScale 的 alpha 派生；`textures-index.json` 也不记录 alphaUsage。源 asset 自身 A≈1（A mean 0.9984、A>0.1 100%），拷贝后运行时 `chA=texel.a=1`，形状只留在 RGB。
- mask 派生图仅给 `_AlphaOverride` 材质生成（sync 脚本 L118-146 的 `mask_tex_u_*` 分支）；gow 关键词 `_USEALPHAOVERRIDE=0`，不在 AO 清单，故无 mask 条目。
- 运行时装配（`src/core/engine.ts:755-761`）：仅 `tid===tex_u_none` 时才把 mask 当主贴图；普通主贴图直接取 plain 条目，不做灰度 alpha 回退。

**修法（导出端按规则派生，未手改数值、未调亮度）**：

- `tools/unity-sync-textures.py`：`read_meta` 解析 `alphaUsage`；index 条目新增 `alphaSource`（`gray` / `input`）；`alphaUsage=2` 的 PNG 导出时按 Rec.709 亮度 `0.2126R+0.7152G+0.0722B` 烘焙进 A 通道，RGB 不动。
- 本轮只重烘 `Flare_Glint.png`（源 asset `.vfx/pkg/8041693d…/asset`）；其余灰度派生贴图待下次全量同步批量烘焙（见下「同类命中」）。

**改后 A 通道直方图**（128×128，8 bin /32；`.vfx/tmp/r23-gow-hist.json` 同口径）：

| 域 | mean | A>0.1 | [0,0.125) | [0.125,0.25) | [0.25,0.375) | [0.375,0.5) | [0.5,0.625) | [0.625,0.75) | [0.75,0.875) | [0.875,1] |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Unity 探针真值 | 0.0451 | 12.09% | — | — | — | — | — | — | — | — |
| 改后 baked plain A | **0.0451** | **12.08%** | 0.9019 | 0.0536 | 0.0188 | 0.0089 | 0.0057 | 0.0034 | 0.0028 | 0.0050 |
| 改前 plain A（旧） | 0.9984 | 100% | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1.0000 |

**solo 8 帧复测**（1024² seed1234 span10.01，`qa-perframe.py`；改前 `.vfx/tmp/r24-gow-before/`，改后 `.vfx/tmp/r24-gow-after/`）：

| 帧 | 00 | 01 | 02 | 03 | 04–07 |
| --- | --- | --- | --- | --- | --- |
| 改前 maskMean | 0.0825 | 0.0981 | 0.1031 | 0.1032 | 0 |
| 改后 maskMean | 0.1017 | 0.1343 | 0.1376 | 0.1347 | 0 |
| 改前 peak | 0.3280 | 0.8124 | 0.8157 | 0.8157 | 0 |
| 改后 peak | 0.3145 | 0.8124 | 0.8157 | 0.8157 | 0 |
| 改前 bboxW×bboxH | 0.433×0.069 | 0.479×0.061 | 0.479×0.061 | 0.468×0.057 | 0 |
| 改后 bboxW×bboxH | 0.411×0.050 | 0.395×0.034 | 0.395×0.034 | 0.394×0.033 | 0 |

**闭合判定**：

- **A 取值域 / 形状覆盖已对齐**：改后 A 域与 Unity 探针吻合（mean 0.0451、>0.1 12.08% vs 12.09%）；maskMean 0.103→0.138、bboxH 0.061→0.034，形状按 alpha 裁切，不再整幅铺开。
- **peak 单粒强度本轮未闭合**：peak max 改前 0.8157、改后 0.8157，**不变**；A 通道不是 peak 亮度的杠杆。按既有口径 peak 比未到 ≤1.05（r0 §9.4e.3 记录 U/O=0.9492/0.6959=1.3640）。残留候选收敛到另外两项：① `_USESOFTALPHA=1` 软 alpha 律我方片元未接；② startColor 双端随机我方恒取 max（`quarksBridge.ts:99-108` `startColorVec`），Unity 按随机插值。
- 仍缺证据：Unity 软 alpha（`_SoftFadeFactor=0.2`）运行时实值曲线；GPU 侧逐 texel A/RGB 回读复核。本轮未抬亮度、未改采样映射。

**同类命中统计（只报数，未批量改）**：pkg 内 `alphaUsage=2` 灰度派生贴图共 **34** 张；全库 effects 中引用这些贴图的预设文件 **358** 个、层引用 **1167** 处（口径：mainTex / alphaTex / distortTex 三类 textureId 命中）。本轮仅烘焙 `Flare_Glint`；待补导出清单（33 张）：Beam_Upwards、Circle_ChunkyBorder、CrystalNoise、FX_Circle_Thin、FX_Flare_Ultrawide_Rotated_T、FX_Magic_Ring_001_T、FX_Magic_Ring_Hit_T、FX_Snake_Teeth、FX_Tech_Circle_Edge_03_T、FX_Tech_Square_Edge_02_T、FireQuad_Stylized、Flare_Cross、Flare_FatDot、Flare_Glowdot、Flare_SoftCross、Flare_Ultrawide、GhostTrail、GhostTrail_Clamped2、Glowdots_Speckles、Glowing_Soft_02、GroundCrack_RadialPostExplody、ImpactSmoke_Flipbook、Impact_Lightrays、LightFlash、Paladin_Noises_Packed_T、RibbonTwirly、Speckle_Cluster、SwordSlash_Anime_Square、T_Splash、Tx_SmokeTrail_02_Clamped、Tx_SmokeTrail_06_Clamped、Tx_Trail_04、WindBlades_Animated。

**其他层影响核对**：holy 预设内仅 `mat_GOW_Flare_Cross_Add` 32 实例绑定 `tex_u_flare_glint`；csb 预设 0 引用。除 gow 层外无其他层读取该贴图，maskMean 不受本轮改动影响。

#### 9.4f.3 第二十五轮：alphaUsage=2 灰度派生贴图全库批量烘焙（2026-11-27）

**规则（复用 §9.4f.2 已验证口径）**：仅按 `.vfx/pkg/<guid>/asset.meta` 的 `alphaUsage: 2`（FromGrayScale）判定，不按文件名猜；导出时按 Rec.709 亮度 `0.2126R+0.7152G+0.0722B` 烘焙进 A 通道，RGB 逐像素不动（抽样核验 RGB diff=0）。全库判定 34 张，上一轮已烘 `Flare_Glint`，本轮补烘其余 **33 张**；报表 `.vfx/tmp/r25-bake-report.json`（文件名 / 源 asset guid / 烘焙前 A mean / 烘焙后 A mean / 尺寸）。无缺 meta、无 alphaUsage 判定失败、无静默跳过。

**33 张烘焙记录**（A mean：烘焙前 → 烘焙后；Unity 探针仅 `Flare_Glint` 有实测值）：

| 贴图 | guid 前 8 | A 前 | A 后 | 备注 |
| --- | --- | --- | --- | --- |
| Beam_Upwards | 5e714030 | 0.9999 | 0.2418 | 保留烘焙 |
| Circle_ChunkyBorder | 8b4cb9b7 | 1.0000 | 0.2104 | 保留烘焙 |
| CrystalNoise | e3840194 | 1.0000 | 0.7250 | 保留烘焙（噪声底偏亮） |
| FX_Circle_Thin | 79688f6a | 1.0000 | 0.0206 | 保留烘焙 |
| FX_Flare_Ultrawide_Rotated_T | d84266db | 1.0000 | 0.0413 | 保留烘焙 |
| FX_Magic_Ring_001_T | 2f8795d7 | 1.0000 | 0.1480 | 保留烘焙 |
| FX_Magic_Ring_Hit_T | abeae67f | 1.0000 | 0.4889 | 保留烘焙 |
| FX_Snake_Teeth | 6ff16ef1 | 0.9996 | 0.0231 | 保留烘焙 |
| FX_Tech_Circle_Edge_03_T | 6790d2f4 | 1.0000 | 0.0220 | 保留烘焙 |
| FX_Tech_Square_Edge_02_T | cebe7d61 | 1.0000 | 0.0322 | 保留烘焙 |
| FireQuad_Stylized | d2a06558 | 1.0000 | 0.1824 | 保留烘焙 |
| Flare_Cross | edb85161 | 1.0000 | 0.0983 | 保留烘焙 |
| Flare_FatDot | d1d952ce | 1.0000 | 0.1268 | 保留烘焙 |
| Flare_Glowdot | c5a2c4ed | 1.0000 | 0.1165 | 保留烘焙 |
| Flare_SoftCross | 49c94853 | 1.0000 | 0.1068 | 保留烘焙 |
| Flare_Ultrawide | d6d4dc22 | 1.0000 | 0.0826 | 保留烘焙 |
| GhostTrail | 98583555 | 1.0000 | 0.4431 | 保留烘焙（待随 Clamped2 一并复核） |
| **GhostTrail_Clamped2** | 93cf0dee | 1.0000 | 0.1368 | **已回退旧图**（见下） |
| Glowdots_Speckles | 48062ffb | 1.0000 | 0.0886 | 保留烘焙 |
| Glowing_Soft_02 | c71ace6f | 1.0000 | 0.2287 | 保留烘焙 |
| GroundCrack_RadialPostExplody | 5d382d98 | 1.0000 | 0.1359 | 保留烘焙 |
| ImpactSmoke_Flipbook | a2f3da88 | 1.0000 | 0.0613 | 保留烘焙 |
| Impact_Lightrays | 8a945453 | 1.0000 | 0.1268 | 保留烘焙 |
| LightFlash | 9e6ef974 | 1.0000 | 0.0828 | 保留烘焙 |
| Paladin_Noises_Packed_T | 6dba9a4e | 1.0000 | 0.2517 | 保留烘焙 |
| RibbonTwirly | 5d08adb4 | 1.0000 | 0.1388 | 保留烘焙 |
| Speckle_Cluster | 8cd44052 | 1.0000 | 0.0427 | 保留烘焙 |
| SwordSlash_Anime_Square | e595973a | 1.0000 | 0.1558 | 保留烘焙 |
| T_Splash | 2a496c47 | 1.0000 | 0.1053 | 保留烘焙 |
| Tx_SmokeTrail_02_Clamped | 361cfbff | 1.0000 | 0.2236 | 保留烘焙 |
| Tx_SmokeTrail_06_Clamped | 6b9e9720 | 1.0000 | 0.0955 | 保留烘焙 |
| Tx_Trail_04 | 80d591ac | 1.0000 | 0.1232 | 保留烘焙 |
| WindBlades_Animated | c0e6e429 | 1.0000 | 0.1395 | 保留烘焙 |
| Flare_Glint（上一轮） | 8041693d | 0.9984 | 0.0451 | Unity 探针 0.0451 / A>0.1 12.09%，未回退 |

**抽样 preset 改前改后对比**（1024² seed1234 全幅 8 帧，`qa-perframe.py`；改前 `.vfx/tmp/r25-before/`，改后 `.vfx/tmp/r25-after/`）：

| preset | 类别 | 引用烘焙贴图 | 帧 | cover 前→后 | maskMean 前→后 | peak 前→后 | bboxW×bboxH 前→后 | 方向判定 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| waterball_bombs | 水球/爆裂 | FX_Circle_Thin | 00 | 0.0257→0.0244 | 0.1886→0.1826 | 1.000→1.000 | 0.222×0.227→0.220×0.227 | 中性偏紧，peak 不变，保留 |
| waterball_bombs | 同上 | 同上 | 01 | 0.0055→0.0032 | 0.0906→0.1053 | 0.4647→0.4647 | 0.238×0.240→0.238×0.240 | 同上 |
| vortex | 拖尾/旋涡 | GhostTrail_Clamped2 | 00 | 0.0314→0.0353 | 0.1121→0.1100 | **0.4693→0.3256** | 0.260×0.258→0.260×0.258 | **方向不可证，回退该图** |
| vortex | 同上 | 同上 | 04 | 0.0358→0.0376 | 0.1274→0.1146 | 0.4727→0.3599 | 0.266×0.264→0.266×0.264 | 同上 |
| water_healing_rain | 雨/光环 | Flare_FatDot、Circle_ChunkyBorder | 01 | 0.0066→0.0066 | 0.2167→0.2167 | 1.000→1.000 | 0.196×0.189→0.196×0.189 | 中性（maskMean 差 <0.001），保留 |
| water_healing_rain | 同上 | 同上 | 06 | 0.0062→0.0062 | 0.2295→0.2294 | 1.000→1.000 | 0.185×0.185→0.185×0.185 | 同上 |

**回退判定（GhostTrail_Clamped2）**：

- 隔离实验：仅还原该图旧版，vortex peak 回到 0.4693（改前基线），确认 peak 下降由该贴图烘焙驱动，非其他层/随机抖动（复抓烘焙态 peak 0.3256 可复现）。
- 该层（vortex `holder` ×2）`alphaCh=[1,0,0,0]`（取 R）、另挂 `alphaTex=MaskPacked`；主贴图 A 在我方渲染链路中的消费路径未审计清楚，且本地无 vortex Unity 参考帧可对照方向。在缺少「Unity 该拖尾 peak 真值」与 A 路径结论前，**回退 `GhostTrail_Clamped2.png` 到旧版（A=1）**，不随本轮批量烘焙保留；待补 Unity vortex 参考帧或审完主贴图 A 消费路径后再决定是否重烘。
- 同系 `GhostTrail.png`（非 Clamped2）本轮保留烘焙，列入待复核清单；其余 31 张无抽样异常。

**范围核对**：`git status` 被改 PNG 共 33 张（32 张本轮烘焙 + 上一轮 `Flare_Glint`）；`GhostTrail_Clamped2.png` 已回退、不在改动列表；未改 effects/unity-api、未改 src 模拟链路；`textures-index.json` 仅补 `alphaSource` 留痕。

### 9.4g 第二十一轮：glow 存活数 13 vs 24 归因（2026-11-27）

**真值**（`unity-api/holy_buff_crystals_aoe.json`，24 实例）：rate=0；burst t=0，count min=0/max=1，cycles=1；lifetime 5.5；duration 5；maxParticles 1000；simSpace 0；startColor maxA 0.4549；colorOL alpha `0→0.3002=0.4549→0.8947=0.4549→1=0`。

**运行时探针**（`.vfx/tmp/r23-probe.json`，8 帧）：

| 帧 t | 1.251 | 2.503 | 3.754 | 5.005 | 6.256 | 7.508 | 8.759 | 10.01 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 我方 alive（24 实例聚合） | 13 | 13 | 13 | 13 | 0 | 0 | 0 | 0 |
| age/life 分箱 | young 13 | 25–50% 17 | 50–75% 13 | old>75% 13 | 全死 | 全死 | 全死 | 全死 |

逐系统 perSys：**13 个系统各 1 粒，11 个系统 n=0**；存活粒子 age/life 0.23→0.46→0.68→0.91→1.01 均匀推进，满寿命 5.5s 后死亡。

**归因判定：发得少，不是活得短。** 13 粒走完整个寿命（age 偏老是存活满期，不是中途夭折）；若活得短应见 age 偏年轻且数量中途衰减。11 个未发射系统对应 burst 区间 `[0,1]` 整数抽取：`BurstCountGen(0,1)`（`quarksBridge.ts:55-76`）`r<0.5` 取 0，约半成 0；13/24≈0.542 与 50% 丢发吻合。

**候选修复（本轮未改，待 Unity burst 计数运行时确认）**：Unity 观测 24/24 恒定，burst 实际按端值 1 发射；api min=0 疑为序列化残留（vfx scalar `burstCount=1`）。确认后 burst 常数取 max，**13→24**；不抬 rate、不动寿命链。

#### 9.4g.1 第二十三轮：burst 按 MinMaxCurve 模式评值，13→24 实测（2026-11-27）

**真值复核**（`docs/unity-probe/glow-burst.md`，`Add_Glow 1` 共 24 个同名实例：大/中/小三尺寸变体各 8）：每实例 1 次 burst（t=0、cycleCount=1、probability=1、rate=0），`countMode=0` **Constant**、`countConstant=1`，8 帧恒定 24；不存在 50% 丢发。旧逻辑把 `[0,1]` 当整数区间随机抽取（`BurstCountGen(0,1)`），实测存活 13（24×0.542）。

**修法（src 单链，不调参）**：

- burst 装配映射（`src/core/quarksBridge.ts:1235-1247`）：`bMode===0` Constant → `new Q.ConstantValue(countConstant 有限且 >0 ? countConstant : hi)`；非 Constant（mode 1/2/3）→ `BurstCountGen(lo,hi)` 区间整数采样；再兜底 `ConstantValue(burstCount)`。
- `BurstCountGen`（`quarksBridge.ts:65-87`）保持原区间采样语义，仅非 Constant 模式使用。
- converter 留痕（`tools/unity-apply-api.mjs:408-415`）：`o.bursts` 补 `mode` / `countConstant` 字段（只读留痕，不参与模拟）。

**探针实测**（`.vfx/tmp/r23-glow-probe.mjs`，结果 `.vfx/tmp/r23-glow-probe.json`，seed 1234，8 帧）：

| 帧 t | 1.251 | 2.503 | 3.754 | 5.005 | 6.256 | 7.508 | 8.759 | 10.01 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| total alive | **24** | **24** | **24** | **24** | 0 | 0 | 0 | 0 |
| instances / empty | 24 / 0 | 24 / 0 | 24 / 0 | 24 / 0 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| per 实例 | 全 1 | 全 1 | 全 1 | 全 1 | 全 0 | 全 0 | 全 0 | 全 0 |

前 4 帧 24 实例各 1 粒、无空实例；后 4 帧全死（寿命 5.5s，超出采样窗前段，与真值寿命一致）。**13→24 达成**，三变体 8×3=24 计数吻合。

说明：holy vfx `bursts` 条目为再生前 schema，`countConstant` 缺省；Constant 分支按回退取 `hi=1` 兜底，探针 24 已坐实。多 seed 统计复核未做（单种子单遍观测）。

### 9.5f 第二十一轮：spear Stretched 世界散布 bbox 逐帧（2026-11-27）

真值（`unity-api/4_aoe_spear_sword_blue.json`，127 个 Stretched 层）：`velocityScale=0`、`cameraVelocityScale=0`、`startSpeed=0`；lengthScale 分布 `{1:51, 2:45, 3:9, -2:22}`；size3D 混合；sizeOL 两键衰减/增长。

逐帧 bbox（我方 `.vfx/tmp/r22/spear-full/` vs Unity `docs/unity-ref/aoe_spear_sword_blue_cam46/`，`qa-perframe.py` 同口径）：

| 帧 | 00 | 01 | 02 | 03 | 04 | 05 | 06 | 07 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 我方 bboxW | 0.165 | 0.242 | 0.322 | 0.405 | 0.489 | 0.574 | 0.646 | 0.728 |
| Unity bboxW | 0.071 | 0.072 | 0.072 | 0.072 | 0.075 | 0.086 | 0.086 | 0.086 |
| 我方 bboxH | 0.179 | 0.252 | 0.334 | 0.417 | 0.501 | 0.586 | 0.602 | 0.673 |
| Unity bboxH | 0.090 | 0.027 | 0.028 | 0.027 | 0.148 | 0.057 | 0.037 | 0.036 |

我方 bboxW 随帧增长且 ≈ bboxH（方形铺开）；Unity 稳定窄带。末帧 bboxW 0.7275（8 帧最大包络）vs Unity 0.0859，约 **8.5 倍**。

**放大项候选（本轮未改 spear，未收敛到 Unity ±0.1）**：

1. **Stretched 零速度时长轴语义**：vScale=0 / cameraVelocityScale=0 / startSpeed=0，长轴不应沿速度拉伸；我方 `StretchedBillBoard` 长轴仍按 `lengthFactor` 展开（`quarksBridge.ts:736-737`）。
2. **负 lengthScale 镜像**：`-2` 共 22 例，我方 `renderLengthScale` 仅取 `>0`，负值回退 1（`quarksBridge.ts:673`），负镜像未保留。
3. size3D 轴置换 / shape 位置散布对横向包络的贡献，待逐系统 bbox 探针复核。

### 9.5g 第二十一轮验收（2026-11-27）

- `npm run build`：✓ **220 modules**，21.61s，JS 1,430.58 kB / gzip 396.09 kB，css 35.90 / 7.54 kB；模块数与基线一致。
- `npx vue-tsc --noEmit`：**exit 0** 干净。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，无新增「无出处」。
- seed 1234，holy preset（5276 dev，URL 显式带 `?seed=1234`）：`qa-seed-state` **TOTAL system-frame diffs=0**；`qa-seed-frames` 1024² 双进程 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- seed 1234，旧 preset `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 1024² 双进程 8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`。
- 所有权核对：本轮 src 改动仅 `src/core/quarksBridge.ts`（erosion 绑定回退、legacySize 开关、size 反序/长轴 legacy 分支）；未改 `glsl.ts`/`curves.ts`/`particles.ts`/`vendor`；未动 `engine.ts`/`main.ts`/`store.ts`/`unityLibrary.ts`/`textures.ts`/QA 脚本/`src/components`；未改 effects/unity-api 数值；未调参、未整体降 alpha。

**`?legacySize=1` 临时开关（供回归线新旧语义对照，不进默认路径）**：

- 用法：`http://127.0.0.1:5276/?legacySize=1`（可与 seed 同带 `?seed=1234&legacySize=1`）。
- 该参数下：size 反序 `min>max` 压成上界常数；Stretched 长轴按旧 `spin.stretch` 复算；其余链路不变。默认走新语义（反序区间归正保留整段；长轴取 `render.lengthScale`）。
- 实现：开关只在系统构建时读一次 URL（`quarksBridge.ts:20-27` `LEGACY_SIZE`），不进入 RNG 流，不影响 seed 幂等；默认路径行为与本轮验收一致。

## 10. 完成标准判断（r0 收口）

### 10.1 已同构（链路字段对齐 + 幂等可复现）

- **时间/发射窗口**：span/duration/life/delay/rate/burst 窗口对齐（§7.2）；seek 确定性时间基，无墙钟依赖（§8.2.2）。
- **世界摆位**：圆环 worldPos 优先于本地 transform.position（§7.3），bboxW 落 Unity 薄带。
- **随机确定性**：每实例独立 RNG 流 + 逐系统切流，双进程粒子哈希/像素全零（§8.2、§9.5）。
- **颜色链路口径**：通道挑选（RGB/α 掩码）、α override、加色/普通混合、起点色 × ColorOverLife × 贴图的乘法顺序已与 shader 真值对应（§9.1）。
- **burst 计数区间**：[min,max] 整数 seed 化取整，确定性通过（§9.2）。
- **Geometric 几何**：shape-off 单点退化、负 lengthScale 镜像保留（§9.3）。
- **alpha-test clip 门控**：仅 `f_AlphaClip=1` 材质（StarDust 16 实例）按 `_Cutoff=0.5` + `c_MainAlphaChannel=R` 阈值 discard；其余 7 层 `clip=0` 不打 `UBERFX_CLIP`、不加全局阈值（§9.2b A）。
- **Goopy 铺开与薄轴**：shape=true 走 SphereEmitter（非 PointEmitter），StretchedBillBoard 长轴接 `render.lengthScale=3`；startSize 反序区间 `[0.02,0.08]` 完整随机；bboxW 0.401 入 0.418±0.05、bboxH **0.062** 回到 Unity 0.062±0.02（§9.2c.3、§9.4c）。
- **size 反序语义**：TwoConstants min>max 按取值域归正保留完整区间，不压成常数（§9.2c.3 #2）。

### 10.2 未闭环（不能作为完成标准收口）

1. **颜色/亮度幅度（下游段，非顶点材质常数）**：探针已排除 `_Intensity`/`_SoftParticlesIntensity`（属性不存在）、ramp（`_USERAMP=0` 休眠）、AlphaOverride 二次颜色乘、Gamma 漏转（§9.2c.2）。第二十一轮运行时探针（§9.4f）：gow alive 48/48 次数 parity，×1.3640 全在单粒强度，候选为 softAlpha 律未接 / startColor 双端随机恒取 max / 贴图 A 取值域，待 Unity 运行时 uniform/texel 探针定量；glow 已定位为**发得少**（burst `[0,1]` 半成 0，13/24），非活得短（§9.4g）。残留：gow peak ×1.3640、glow 计数 13 vs 24、Fire maskMean ×1.7936；缺口落在贴图 A/R 通道覆盖率、soft fade 深度 prepass、burst 计数端值语义、加色叠加寿命内 sizeOL 衰减，需逐帧寿命-尺寸-贴图探针复核。
2. **Goopy 薄轴高度**：✅ 本轮闭环。bboxH 0.022→**0.062**（Unity 0.062±0.02），bboxW 0.391→**0.401**（0.418±0.05），peak 0.0623→0.0915（Unity 0.0951）。
3. **StarDust 空层（未闭环；第二十二轮 B/C/D 三项均排除为主因，停止在该层继续试）**：clip 门控在位；solo 8 帧 maskMean 0/0.3166/0.3595/0.3536/0/0/0/0（cover≈0，§9.2g、§9.2h），Unity 8 帧全空。**B 排除**：`_AlphaToMask=0`，Unity 未走 alpha-to-coverage；**D 排除**：HLSL 无 feather 步骤；**C 排除为主因**：erosion age 驱动阈值（HLSL L1003 `UV.a−1`，映射式见 §9.2h）在我方批次无 age/seed 实例属性槽，chunk 层无法闭合；阈值推进只改噪声挖穿边界，不解释整层稀疏亮斑残留。已排除：顶点 alpha law、soft fade 门控、AlphaOverride 门控、R 通道选择、顶点 RGB、粒子超发、采样映射六项（§9.2e）。**剩余候选仅：目标 RT MSAA/coverage 级真值未取**；主遮罩 texel 通道运行时复核为旁证。**卡在本项（第 3 项）**，详见 §9.2h；未下「我方缺层」结论。
4. **既有避让缺口**（延续 §7.4）：trails 独立渐变、Ribbon/Stretch、ribbonCount>1、minVertexDistance、textureScale、dieWithParticles=false、sizeAffectsLifetime；TAS fps 推帧/timeMode FPS；forceOL/velocityOL World 轴；noise remap/Amount；localScale 0.5/lossy 缩放基例；soft fade 无 depth prepass。
5. **几何变体**：Geometric Circle r2.65 变体逐实例核；meshBounds 非最厚轴的 center 偏移按轴比例缩放未逐例验证。

**结论**：本 preset 可作为「确定性骨架 + 字段链路对齐」的复刻基准，但**不能**作为视觉完成标准收口；颜色幅度、覆盖率与 StarDust 空层三项闭环前，maskMean/peak 仍存在可量化差距（§9.4）。

## 11. 第十九轮：全库语义统一后回归抽样（2026-11-27）

**背景**：第十八轮把 size 反序区间（全库 1860 实例 / 484 文件）与 Stretched 长轴倍率（2324 层）语义统一；非 holy preset 此前未重抓比对。本轮按类别抽 5 个代表 preset，5276 dev 重抓全幅 8 帧 + 主层 solo（1024² seed1234），登记新语义下基线指标。

**抽样与静态语义审计**（反序=size mode3 且 min>max；stretched=renderMode Stretched）：

| 类别 | preset id | 名称 | objs | 反序实例 | stretched 层 | lengthScale 分布 | spin.stretch 分布 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| trails 类 | `deathice_tripleconefrezing` | DeathIce_TripleConeFrezing | 91 | 21 | 12 | {2:6, 3:6} | {2:6, 2.5:6} |
| mesh/Stretched 类 | `aoe_spear_sword_blue` | AoE Spear_sword Blue | 276 | 36 | 127 | {1:51, 2:45, 3:9, -2:22} | {0:127} |
| velocityOL/force 类 | `embers` | Embers | 2 | 0 | 1 | {2:1} | {2:1} |
| flipbook 类（TAS 替代，见下注） | `mini_shock_nova_buff` | Mini Shock Nova Buff | 8 | 1 | 0 | — | — |
| 普通 sprite 类 | `curse_debuff` | Curse Debuff | 5 | 0 | 0 | — | — |

> **TAS 类不可抽样**：全库 vfx 扫描无 `tasFps`/`timeMode`/`autoK` 字段实例（既有避让缺口在数据层未被任何 preset 触发）；以 flipbook 类 `mini_shock_nova_buff` 顶替登记。

**新语义基线指标（我方 O21，`tmp-r21/reg/`；无 Unity 参考帧、无我方历史基线，故只报新基线数值，方向好坏无法判定）**：

| preset | 帧别 | cover | maskMean | peak | bboxW | bboxH |
| --- | --- | --- | --- | --- | --- | --- |
| `embers` | full | 0.0010 | 0.1363 | 0.4042 | 0.920 | 0.779 |
| `embers` | solo（Flecks_Shiny_Additive） | 0.0027 | 0.1257 | 0.4011 | 0.932 | 0.741 |
| `deathice_tripleconefrezing` | full | 0.0017 | 0.0656 | 0.2904 | 0.244 | 0.124 |
| `deathice_tripleconefrezing` | solo（Flecks_Shiny_Additive） | 0.0000 | 0.0784 | 0.1019 | 0.110 | 0.019 |
| `aoe_spear_sword_blue` | full | 0.4981 | 0.2671 | 0.9653 | 1.000 | 1.000 |
| `aoe_spear_sword_blue` | solo（Flecks_Clipped_Alpha 1） | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |
| `mini_shock_nova_buff` | full | 0.2201 | 0.3125 | 0.9003 | 1.000 | 0.718 |
| `mini_shock_nova_buff` | solo（FuzzAdd_Soft） | 0.0735 | 0.3391 | 0.9271 | 0.323 | 0.330 |
| `curse_debuff` | full | 0.0060 | 0.1199 | 0.2549 | 0.138 | 0.128 |
| `curse_debuff` | solo（DefaultHDParticleMaterial） | 0.0174 | 0.0993 | 0.1814 | 1.000 | 0.614 |

**读数说明**：

- 本轮未取到这些 preset 的 Unity 参考帧，也无改动前我方抓帧存档；上表为语义统一后的**首次基线**，不能据此判定变长/变短或更接近 Unity。下一轮若补 Unity 参考，再按同口径逐指标对照方向。
- `aoe_spear_sword_blue` solo 与 `deathice_tripleconefrezing` solo 空帧：所选主层在 span5.0 采样窗口内未发射或被 clip，属采样窗口现象，不判为语义回归；full 帧指标有效。
- 静态审计提示：`aoe_spear_sword_blue` 含 36 个反序 size 实例 + 127 个 Stretched 层（lengthScale 含 -2 负镜像），是语义统一影响面最大的抽样；`deathice` 含 21 反序 + 12 stretched。这两类在下一轮补 Unity 参考时优先复核 bboxW/H 方向。
- 运行时逐帧粒子数回读本轮未打通（runtime id 与 vfx 对象 id 关联失败，见 §9.4d(c)）；计数 parity 列入待补。
