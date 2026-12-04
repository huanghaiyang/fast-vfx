# ③b 回归 preset · Unity solo cam46 参考帧与逐层指标

> 本轮范围：**只做 Unity 侧参考帧渲染 + 指标聚合 + 文档**。未改 `src/`、未改 effects/unity-api 数值、未 commit；未起 web dev server（未占用 5275/5276/5277）。
> 上一轮只渲了 auto/cam46 全幅，本轮补齐 solo 逐层帧，使 solo 偏差可逐层层级计算。
> 数据文件：`docs/unity-probe/regression-solo.json`；渲染台账：`docs/unity-probe/regression-solo-runs.json`；证据帧在 `docs/unity-ref/<slug>_solo_cam46/`（gitignore，不入库）。

## 1. 口径与环境

### 1.1 渲染口径
- 入口：`D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs`（`VFXBatchRenderer.RenderAll`）。
- solo 机制：`-vfxSolo <GameObject 名>` 精确匹配 `ps.gameObject.name`；非目标层关闭渲染器并 `Stop(StopEmittingAndClear)` + `Clear(true)`，不参与取景/模拟。含空格层名（`Flecks_Clipped_Alpha 1`、`10) Mini Shock Nova Buff`）整串单引号传参。
- 机位：cam46 固定（`-vfxCam/-vfxTarget/-vfxFov 46`），8 帧 1024²（`-vfxFrames 8 -vfxRes 1024`），seed 1234。
- 帧落盘：`<vfxOut>/<sanitizedLayer>/<sanitizedLayer>/<san>_00..07.png`（双层嵌套，取第二层目录）。

### 1.2 指标口径（复用 `tools/qa-perframe.py` 同口径）
- 背景 BG=(0.02, 0.02, 0.03)，容差 12；亮度阈值 60。
- `cover`=非背景像素占比；`maskMean`=掩膜内亮度均值（归一化）；`peak`=最亮像素归一化；`meanLum`=整帧亮度均值；`bright60`=亮度>60 像素占比；`bboxW/bboxH`=非背景外接框占画幅宽/高。
- 聚合：meanLum / bright60 / cover / maskMean / peak 取 8 帧均值；bboxW / bboxH 取 8 帧最大包络。

### 1.3 环境核验
- 每批渲染前确认无 `D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile`；跑完 120s 双条件轮询释放锁。
- 结束复核：锁文件不存在；无批处理残留 `Tuanjie.exe`；仅余 Hub 启动器 PID 48592（常驻，不持锁）与 Licensing Client。
- 28 次运行 exitCode：27 次成功、1 次 `skip`（帧已存在，非失败）；**无静默跳过的失败 preset**。

## 2. 渲染台账

| preset | prefab | 系统数 | 选层数 | 总帧数 | 命中 0 层 | 备注 |
|---|---|---|---|---|---|---|
| embers | `Embers` | 2 | 2 | 16 | `Embers`（根节点） | 根 GameObject 实例名带 `(Clone)` 后缀，solo 匹配 0；子层正常 |
| deathice_tripleconefrezing | `DeathIce_TripleConeFrezing` | 91 | 6 | 48 | — | 3 层近空（视锥外/晚发） |
| aoe_spear_sword_blue | `4) AoE Spear_sword Blue` | 276 | 11 | 88 | — | 6 层 cam46 帧内为空（延迟超采样窗/视锥外，见 §6） |
| mini_shock_nova_buff | `10) Mini Shock Nova Buff` | 8 | 5 | 40 | `10) Mini Shock Nova Buff`（根节点） | 同 Clone 后缀 |
| curse_debuff | `5) Curse Debuff` | 5 | 4 | 32 | — | 全幅偏暗，逐层 cover 均低 |
| **合计** | — | — | **28** | **224** | 2 | — |

选层原则：按 `rate × life × 尺寸` 代理打分取前 3–5 层；**必含**该 preset 的 Stretched 层、Mesh 层与体积最大层。solo 按名匹配会保留所有同名实例（命中数见各表 hit 列）。

## 3. preset × 层 × 7 指标（Unity solo cam46）

字段：hit=命中实例数；mode=渲染模式；ls=lengthScale；vs=velocityScale；ml=meanLum；b60=bright60；cov=cover；mM=maskMean；pk=peak；bW/bboxH。

### 3.1 embers（2 层 / 16 帧）

| 层 | hit | mode | ls | vs | ml | b60 | cov | mM | pk | bboxW | bboxH |
|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Embers | n/a | Billboard | 2 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| Flecks_Shiny_Additive | 1 | Stretch | 2 | 0 | 0.0218 | 0.0022 | 0.0043 | 0.3331 | 0.9151 | **0.993** | 0.600 |

注：根层 `Embers` hit=0（Clone 后缀）；唯一可见子层 `Flecks_Shiny_Additive` 单层 solo 即横跨近全宽（0.993）——ember 类高发射细粒层在 cam46 下可单层铺满画幅，这是 embers 全幅 bboxW 0.861 的来源。

### 3.2 deathice_tripleconefrezing（6 层 / 48 帧）

| 层 | hit | mode | ls | vs | ml | b60 | cov | mM | pk | bboxW | bboxH |
|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Fire_cone_Decal_dark_Alpha | 3 | Billboard | 2 | 0 | 0.0204 | 0 | 0 | 0 | 0 | 0 | 0 |
| Fire_cone_Decal_bright_Add | 3 | Billboard | 2 | 0 | 0.0208 | 0.0004 | 0.0018 | 0.1473 | 0.6748 | 0.275 | 0.059 |
| Lightning_Strike_Shockwave_thin_add_1 | 3 | Mesh | 3 | 0 | 0.0205 | 0 | 0.0002 | 0.0175 | 0.0188 | 0.057 | 0.056 |
| Flecks_Clipped_Alpha 1 | 6 | Stretch | 3 | 0 | 0.0205 | 0 | 0 | 0.0912 | 0.1042 | 0.045 | 0.018 |
| Fire_Flames_Green_add_soft | 6 | Stretch | 2 | 0 | 0.0205 | 0 | 0 | 0.0311 | 0.1114 | 0.021 | 0.045 |
| trail_SHINY_1 | 3 | None | 2 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |

最大可见层为 bright 贴花（0.275×0.059）；两个 Stretch 层 solo 均窄（≤0.045 宽）；dark 贴花与 trail 在 cam46 帧内为空。

### 3.3 aoe_spear_sword_blue（11 层 / 88 帧，优先）

| 层 | hit | mode | ls | vs | ml | b60 | cov | mM | pk | bboxW | bboxH |
|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Flare_simple_add_soft | 1 | Billboard | 2 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| Simple_StarDust_Noise_Desaturated_Add | 18 | Billboard | 1/2 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hit_Holy2_Shockwave_add_soft | 1 | Mesh | 3 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lightning_big_shockwave_mom2_add | 1 | Mesh | 3 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hex_Aura_Lines_add_soft | 2 | Mesh | 3 | 0 | 0.0207 | 0.0004 | 0.0006 | 0.3805 | 0.7916 | 0.053 | 0.020 |
| Flecks_Clipped_Alpha 1 | 1 | Stretch | 3 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| Flecks_Shiny_Additive | 54 | Stretch | 2/3 | 0 | 0.0205 | 0 | 0 | 0.1548 | 0.2389 | 0.062 | 0.080 |
| Beam_Fire_Bg_Add | 34 | Stretch | 1 | 0 | 0.0208 | 0.0005 | 0.0010 | 0.3445 | 0.7993 | **0.072** | 0.077 |
| Trail_Flame_blue_soft_alpha | 17 | Stretch | 1 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| Horizontal_Lightning_Pan_yellow_add_Soft | 22 | Stretch | −2 | 0 | 0.0205 | 0 | 0.0002 | 0.0185 | 0.125 | 0.058 | **0.145** |
| Lightning_Sword_thingy_dark_fres_alpha | 17 | Mesh | 1.5 | 0 | 0.0205 | 0 | 0.0001 | 0.1884 | 0.594 | 0.054 | 0.027 |

cam46 可见的 5 层 solo 宽度全部 ≤0.072，高度最大 0.145（Pan 负镜像层）。

### 3.4 mini_shock_nova_buff（5 层 / 40 帧）

| 层 | hit | mode | ls | vs | ml | b60 | cov | mM | pk | bboxW | bboxH |
|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| 10) Mini Shock Nova Buff | 0 | Billboard | 2 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| FuzzAdd_Soft | 1 | Billboard | 2 | 0 | 0.0644 | 0.0803 | 0.2010 | 0.2325 | 0.6073 | **0.694** | 0.386 |
| FuzzAlpha | 1 | HorizontalBillboard | 2 | 0 | 0.0202 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lightning_sword_Shockwave_add | 1 | Mesh | 2 | 0 | 0.0214 | 0 | 0.0086 | 0.0782 | 0.1906 | 0.461 | 0.083 |
| Horizontal_Lightning_Pan_yellow_add_Soft | 1 | Mesh | 2 | 0 | 0.0208 | 0.0001 | 0.0016 | 0.1122 | 0.3270 | 0.454 | 0.128 |

nova 主体是 `FuzzAdd_Soft`（cover 0.201，单层 0.694 宽）；两个 Mesh 环/扭环层 solo 宽 0.45–0.46、高 0.08–0.13。

### 3.5 curse_debuff（4 层 / 32 帧）

| 层 | hit | mode | ls | vs | ml | b60 | cov | mM | pk | bboxW | bboxH |
|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| DefaultHDParticleMaterial | 1 | Billboard | 2 | 0 | 0.0205 | 0 | 0 | 0 | 0 | 0 | 0 |
| FuzzAlpha_Soft | 1 | Billboard | 1 | 0 | 0.0212 | 0 | 0.0127 | 0.0787 | 0.2006 | 0.130 | 0.135 |
| Smoke_loop_flipbook_thingy_alpha_soft | 1 | Billboard | 1.5 | 0 | 0.0207 | 0 | 0.0054 | 0.0423 | 0.0699 | 0.118 | 0.132 |
| Mana_rune_curse_symbol_add_soft | 1 | Billboard | 2 | 0 | 0.0209 | 0.0007 | 0.0010 | 0.4526 | 0.7916 | 0.067 | 0.060 |

curse 逐层可见但 cover 均低；我方上一轮全幅 solo 指标全 0（见 §5），与 Unity 逐层低覆盖是否同一根因（渲染过暗 vs 贴图 alpha vs 阈值）本轮**未定性**。

## 4. spear Stretched 层专项核对（127 实例 / 6 组）

### 4.1 全量 Stretch 分组（fresh dump，ls/vs/size/life 为去重集合；vs 全 0）

| 组名 | 实例数 | lengthScale | velocityScale | sizeMax | lifeMax | 备注 |
|---|---:|---|---|---|---|---|
| Flecks_Shiny_Additive | 52 | 2, 3 | 0 | 0.01 / 0.02 / 0.05 | 1 / 2 / 2.5 | 细粒窄层，solo 已渲 |

> 注：§3.3 表中 `Flecks_Shiny_Additive` solo 命中 54，其中 52 为 Stretch 实例，另 2 个同名实例属其他渲染模式；表内实例数按 Stretch 分组计。
| Beam_Fire_Bg_Add | 34 | 1 | 0 | 0.57 / 0.70 / 0.96 / 2 | 1 / 3 | 光束层，solo 已渲；ls=1 无轴向拉伸 |
| Horizontal_Lightning_Pan_yellow_add_Soft | 22 | **−2**（负镜像） | 0 | 0.70 / 1 / 3.02 | 0.2 | solo 已渲；长轴竖直 |
| Trail_Flame_blue_soft_alpha | 17 | 1 | 0 | 3 | 0.25 / 0.3 / 0.5 | Stretch 中基础尺寸最大；cam46 solo 空，未测 bbox |
| Lightning_flecks_dis_add_Soft | 1 | 2 | 0 | 1 | 4 | 未渲 |
| Flecks_Clipped_Alpha 1 | 1 | 3 | 0 | 0.025 | 1 | solo 已渲，cam46 帧内空 |

### 4.2 已渲 Stretch 层实测 bbox 对照

| 组名 | 实例 | ls | vs | sizeMax | bboxW | bboxH | 宽高比 |
|---|---:|---|---|---|---:|---:|---:|
| Beam_Fire_Bg_Add | 34 | 1 | 0 | 2 | 0.072 | 0.077 | 0.94（近方） |
| Flecks_Shiny_Additive | 52 | 2/3 | 0 | 0.05 | 0.062 | 0.080 | 0.78 |
| Horizontal_Lightning_Pan_yellow_add_Soft | 22 | −2 | 0 | 3.02 | 0.058 | 0.145 | 0.40（竖长） |
| Flecks_Clipped_Alpha 1 | 1 | 3 | 0 | 0.025 | 0 | 0 | 空 |
| Trail_Flame_blue_soft_alpha | 17 | 1 | 0 | 3 | 0 | 0 | 空（未测） |

要点：
- **velocityScale 全部为 0**，spear 的拉伸只来自 lengthScale 轴向倍率，不存在速度拉伸。
- ls=1 的两组（Beam、Trail）长轴倍率=1，不产生轴向拉长；Beam solo 近方形 0.072×0.077。
- ls=−2 的 Pan 是负镜像，实测 bboxH 0.145 ≈ 全幅 H 0.148，长轴落在**竖直方向**，不贡献宽度。
- ls=2/3 的细粒层（Shiny/Clipped）基础尺寸 0.01–0.05，solo 宽 ≤0.062。

## 5. 与我方基线对照（cam46 全幅 / 我方 solo 复合帧，上一轮口径）

| preset | U 全幅 bboxW×bboxH（cover） | 我方全幅 bboxW×bboxH（cover） | 我方 solo bboxW×bboxH（cover/peak） |
|---|---|---|---|
| embers | 0.861 × 0.477（0.0072） | 0.106 × 0.382（0.0002） | 0.106 × 0.382（0.0002 / 0.351） |
| deathice | 0.275 × 0.083（0.0018） | 0.244 × 0.091（0.0024） | 0 × 0（0 / 0） |
| aoe_spear_sword_blue | **0.086 × 0.148**（0.0021） | **1.000 × 1.000**（0.4925） | 0.226 × 0.168（0.0003 / 0.016） |
| mini_shock_nova_buff | 0.693 × 0.428（0.2058） | 1.000 × 0.718（0.1920） | 0.319 × 0.320（0.0664 / 0.853） |
| curse_debuff | 0.132 × 0.146（0.0127） | 0 × 0（0） | 0 × 0（0 / 0） |

## 6. 「spear 8 倍宽」归因判断

### 6.1 数字依据

- Unity cam46 全幅：bboxW **0.0859**、bboxH **0.1484**，cover 0.0021——中心小簇。
- Unity 已渲可见 solo 层宽度：Hex 0.053 / Shiny 0.062 / Beam **0.072** / Pan 0.058 / thingy 0.054；高度：Pan **0.145** 最大。全幅 W 0.086 ≈ 各窄层聚类并集（最大单层 0.072 + 实例间散布 0.014）；全幅 H 0.148 ≈ Pan 单层 H 0.145。
- 我方 spear 全幅：bboxW **1.000**、bboxH 1.000，cover 0.4925；我方 solo（17 件 thingy 复合）：bboxW **0.2256**、bboxH **0.1680**。
- 对照 Unity thingy solo：0.054 × 0.027。**单层级**我方 thingy 宽 4.18×（0.2256/0.054）、高 6.22×（0.1680/0.027）。
- 全层级宽差：1.000/0.0859 = **11.6×**；高差 1.000/0.1484 = 6.74×。

### 6.2 结论：8 倍宽最可能落在哪一项

1. **不是单层拉伸轴（lengthScale）造成**。证据：cam46 下所有可见 Stretch 层 solo bboxW ≤0.072；ls=1 的 Beam/Trail 长轴倍率=1；Pan ls=−2 只把长轴拉向竖直（bboxH 0.145，bboxW 0.058）；vs 全 0，无速度拉伸；细粒层 ls=2/3 但基础尺寸 ≤0.05。Unity 侧不存在任何被拉伸成宽幅的单层。
2. **单层级放大落在 Mesh `Lightning_Sword_thingy_dark_fres_alpha`（SM_KingSwordMagic_ColorA，17 实例，ls=1.5，size 0.5–1.4）**：我方 solo 复合已达 0.226×0.168，对 Unity 同层 0.054×0.027 为 4.2×W / 6.2×H。这部分是 mesh bounds / startSize 尺寸链的单层级放大，与世界散布无关，应优先核查该 mesh 的几何包围盒与我方 size 求值。
3. **全幅超出单层偏差的部分（solo 0.226 → 全幅 1.0，约 4.4×W）来自多实例世界摆位散布 + 上一轮已定位的相机距离钳位**（`OrbitControls.maxDistance=60` 把 110.73 的编写机位钳到 60）。Unity 全幅仅是中心 0.086 小簇；我方 17 实例铺开 + 机位被钳近，共同撑满画幅。此层与相机钳位结论同源，**不应单独归罪 size 反序或 Stretch 接线**。

### 6.3 未排除项 / 限制

- 6 个 spear solo 在 cam46 帧内为空：`Flare_simple_add_soft`（delay 6.2, life 0.25, size 85.18）、`Simple_StarDust...`（delay 6.15, life 2, size 2, 18 实例）、`Hit_Holy2...`（delay 6.2）、`Lightning_big_shockwave...`（delay 6.2）、`Flecks_Clipped_Alpha 1`（delay 6.2）、`Trail_Flame...`（delay 3.4, life 0.25, size 3, 17 实例）。前 5 个 delay 6.15–6.2 超出 solo 采样窗（span 上限 6s），未在采样窗口内发射；Trail_Flame 窗口内但帧内为空（视锥外/透明）。这些层的宽幅未实测，若需彻底排除其单层宽幅贡献，应补 **auto 取景 solo** 复测。
- spear 未渲的其余 Stretch/Mesh 层（如 `Lightning_flecks_dis_add_Soft`、`Sword_Thingy_Vertical_wallThing_Add_Soft`、`Sword_thingy_aura_afterchock_add` 等）bbox 未测，报告中仅给 API 字段。
- curse 我方全 0 根因（过暗 vs 贴图 alpha vs 阈值）本轮未定性；nova 为 flipbook 顶替 TAS 项，结论不外推 TAS。
- 无改动前我方抓帧存档，「语义统一前后 L1 是否缩小」仍不可计算（沿用上一轮限制）。

## 7. 复跑命令与证据路径

### 7.1 复跑（在 `D:\sgames\fast-vfx` 下）

```powershell
# 1) 刷新 DumpSystems 语义清单（5 prefab → docs/unity-probe/solo-dump/）
pwsh docs/unity-probe/run-solo-dump.ps1

# 2) solo 逐层批渲（28 层 × 8 帧；已有 8 帧自动 skip；含锁/残留进程轮询）
pwsh docs/unity-probe/run-solo-render.ps1

# 3) 指标聚合 → docs/unity-probe/regression-solo.json
python docs/unity-probe/regression-solo-metrics.py
```

单次 batchmode 调用范式（脚本内已封装）：

```
Tuanjie.exe -batchmode -quit -projectPath <VFXRef工程> \
  -executeMethod VFXBatchRenderer.RenderAll \
  -vfxOut <docs/unity-ref/<slug>_solo_cam46/<san>> \
  -vfxOnly <prefab文件名> -vfxSolo "<层名>" \
  -vfxFrames 8 -vfxRes 1024 \
  -vfxCam <pos> -vfxTarget <target> -vfxFov 46 -logFile <log>
```

### 7.2 机位真值（cam46，来自 vfx.json doc.camera）

| slug | pos | target | fov |
|---|---|---|---|
| embers | 0.6106, 0.3664, 1.9337 | 0, 0, 0 | 46 |
| deathice_tripleconefrezing | 16.1653, 10.4272, 52.5202 | 0, 0.728, 1.33 | 46 |
| aoe_spear_sword_blue | 32.8141, 19.6885, 103.9113 | 0, 0, 0 | 46 |
| mini_shock_nova_buff | 6.8713, 4.1228, 21.7591 | 0, 0, 0 | 46 |
| curse_debuff | 5.3354, 4.8913, 16.8956 | 0, 1.69, 0 | 46 |

### 7.3 证据与产物路径

- 证据帧（gitignored）：`docs/unity-ref/<slug>_solo_cam46/<san>/<san>/<san>_00..07.png`
- 指标 JSON：`docs/unity-probe/regression-solo.json`
- 渲染台账：`docs/unity-probe/regression-solo-runs.json`
- fresh dump：`docs/unity-probe/solo-dump/*.json`
- 脚本：`run-solo-dump.ps1`、`run-solo-render.ps1`、`regression-solo-metrics.py`、`solo-select.cjs`、`solo-dump-diff.cjs`、`solo-pick-check.cjs`、`solo-spear-stretch.cjs`（均在 `docs/unity-probe/`）
- 上一轮全幅基线：`docs/unity-probe/regression-baseline.md` / `regression-baseline.json`

---

## 8. holy 三层 rune 补帧与我方对照（2026-11-27）

> 补齐 §1–§3 未覆盖的三层。口径不变：cam46 固定机位、8 帧 1024²、seed 1234、BG 容差 12；
> 我方帧由 `regression-capture.mjs` 按同名包含匹配抓取，solo 命中数与 Unity 日志一致（2/3/1）。
> 本轮**只做取证与判定，未改 src / effects / unity-api 数值**。

### 8.1 逐层指标（Unity solo cam46 → 我方 solo）

| 层 | hit | U bboxW×H | O bboxW×H | U peak | O peak | U cover | O cover | L1 |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `Holy_AOE_Cbuff_rune_bright_Add` | 2 | 0.448 × 0.052 | 0.449 × **0.450** | 0.4334 | 0.1848 | 0.0030 | 0.0068 | 0.7227 |
| `Holy_AOE_CBuff_rune_blue_Add` | 3 | 0.483 × 0.055 | 0.450 × **0.452** | 0.5563 | 0.1902 | 0.0094 | 0.0304 | 0.9095 |
| `Holy_AOE_Strike_Cbuff_dark_Alpha` | 1 | 0 × 0 | 0 × 0 | 0 | 0 | 0 | 0 | 0.0157 |

### 8.2 判定

- **尺寸链方向明确：横向对齐、纵向约 8 倍过大。** bright 高度比 0.450/0.052≈8.7×，
  blue 0.452/0.055≈8.2×；宽度分别 0.449/0.448、0.450/0.483，均在 7% 内。
  目视 Unity 是压扁的六边形线阵（水平带），我方是完整八边形环；不是整体缩放问题。
- **峰值不足**：bright 0.185 vs 0.433（43%）、blue 0.190 vs 0.556（34%）；我方 meanLum 反高
  （0.037/0.038 vs 0.021/0.022）来自四边形面积过大，不能据此判亮度方向。
- `Holy_AOE_Strike_Cbuff_dark_Alpha` 双侧均空帧，L1 0.0157 只是背景底噪，不判可见性。
- api 真值：`render.align=2 (Local)`、`localRot=[0,180,180]`、`lengthScale=3`、mesh `UV_Distorted_PolarCords`；
  本轮未改实现，登记为待定位的对齐/尺寸链缺口（HANDOFF §8 缺口 10 候选）。

### 8.3 证据路径

- Unity 帧：`docs/unity-ref/holy_buff_crystals_aoe_solo_cam46/<san>/<san>/<san>_00..07.png`（3 层 × 8）
- 我方帧：`docs/unity-probe/regression-ours/holy_buff_crystals_aoe-solo{,-rune-blue,-rune-dark}/`（各 8）
- 指标：`docs/unity-probe/regression-solo.json` → `presets.holy_buff_crystals_aoe.layers[].ours`
- 台账：`docs/unity-probe/regression-solo-runs.json`（31 runs：28 skip + 3 新渲，命中数从日志回读）

## 9. r31 代码修复后的复测（2026-11-27）

- 本轮改 `src/core/quarksBridge.ts` / `engine.ts`，修的是 §8.2 的对齐/尺寸链根因：
  Local/World 对齐层不再走 quarks 的 BillBoard（顶点着色器强制朝相机），改走 Mesh 并装配真实网格；
  网格按原生薄轴（XZ）而非 api `meshBounds`（XY）置换；Billboard 层不套 `lengthScale`；
  粒子 size 按 `meshBounds` 最大轴的半宽取。engine 的网格就绪门控与桥接层同源。
- holy rune 三层 solo cam46 8 帧聚合实测（1024² / seed 1234）：

  | 层 | 口径 | bboxW | bboxH | peak | L1 |
  | --- | --- | --- | --- | --- | --- |
  | bright | Unity | 0.4480 | 0.0520 | 0.4334 | — |
  | bright | r30（修复前） | 0.4490 | **0.4500** | 0.1850 | 0.7227 |
  | bright | r31（修复后） | **0.4690** | **0.0460** | 0.1776 | **0.3546** |
  | blue | Unity | 0.4830 | 0.0550 | 0.5563 | — |
  | blue | r30（修复前） | 0.4500 | **0.4520** | 0.1900 | 0.9095 |
  | blue | r31（修复后） | **0.4770** | **0.0530** | 0.1765 | **0.4847** |

- 判定：几何两个轴都进入 Unity 同档（bright W +4.7% / H −11.5%，blue W −1.2% / H −3.6%），
  8× 高度病态消除，L1 分别 −51% / −47%；峰值仍明显偏低（约 Unity 的 40% / 32%），
  颜色幅度消费链仍需按 `pipeline-cutover.md` §14.7 定位，本轮未抬亮度。dark 层仍双侧空帧。
