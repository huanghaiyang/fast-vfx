# 任务二-2：holy `Holy_AOE_Cbuff_rune_*` / `Geometric_Shield_*` 存活、尺寸与 meshBounds 真值

> 本轮只做 Unity 侧只读探针：未改 `src/`、未改 effects/unity-api 数值、未 commit、未起 web dev server（未占 5275/5276/5277）。
> 探针入口：`RuntimeAliveProbe.HolyRune`（`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeAliveProbe.cs`）。
> 原始数据：`docs/unity-probe/holy-rune-mesh.json`；日志：`docs/unity-probe/logs/holy-rune-mesh.log`；静态对照：`public/unity-presets/unity-api/holy_buff_crystals_aoe.json`。

## 1. 一句话结论

**共命中 46 个目标实例：40 个 `Geometric_Shield_*`（Mesh 渲染、Local 对齐、mesh `DiamonCube_Edge/Fill`，meshBounds 尺寸 [2.828, 4.806, 3.266]，粒子尺寸轴 X=1/0.7、Y=1.7、Z=1）+ 6 个 rune（Billboard、mesh `UV_Distorted_PolarCords`，startSize X=21.32 / Y=20 / Z=1，lenScale=3）。** 每个实例峰值存活均为 1 粒；Border 层 solo 实测屏幕包络 bboxW=0.433 / bboxH=0.098；rune 无本轮 solo 帧，按相机投影估上界约 W 0.483 × H 0.453（含透明衰减，实测占比应显著更小）。

## 2. 探针口径

- prefab：`Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Demon VS Angels/Medium/Holy_Buff_Crystals_AoE.prefab`
- 命中正则：`^(Holy_AOE_(?:CBuff|Cbuff)_rune|Holy_AOE_Strike_Cbuff|Geometric_Shield_)`，命中 46 / 全量 281。
- 帧步进：span=5.0，8 帧 t = 0.625 / 1.25 / 1.875 / 2.5 / 3.125 / 3.75 / 4.375 / 5.0；每帧 `Stop` → `Clear` → `Simulate`，读 `particleCount`；峰值帧重步进，抽样 `Particle.startSize`（最多 10 粒，本批每实例峰值=1，样本 n=1，mean=max=该粒值）。
- 相机：cam46，pos [15.4109, 5.9866, 48.8013]，target [0, -3.26, 0]，fov 46，aspect 1；运行时建同名相机做世界坐标 → 视口投影。
- 静态字段（renderMode / alignment / lengthScale / velocityScale / scalingMode / mesh / meshBounds / sizeX/Y/Z）取自全量 dump，与运行时回读一致。

## 3. 分组静态真值

### 3.1 `Geometric_Shield_*`（Mesh，Local 对齐，lenScale=-1，velScale=0，scalingMode=0）

| 层名 | 实例数 | mesh | meshBounds size | meshBounds center | 粒子尺寸 X / Y / Z | 抽样 startSize（mean / max） |
|---|---:|---|---|---|---|---|
| `Geometric_Shield_Border_Add_soft` | 16 | `DiamonCube_Edge` | [2.828427, 4.806101, 3.265978] | [0, -0.671, 0] | 1 / 1.7 / 1（其中 8 实例 X=0.7） | 1 / 1；0.7 / 0.7 |
| `Geometric_Shield_Inverted_Add_soft` | 8 | `DiamonCube_Fill` | [2.828427, 4.806101, 3.265978] | [0, -0.671, 0] | 1 / 1.7 / 1 | 1 / 1 |
| `Geometric_Shield_Crystal_in_Add_soft` | 8 | `DiamonCube_Fill` | [2.828427, 4.806101, 3.265978] | [0, -0.671, 0] | 1 / 1.7 / 1 | 1 / 1 |
| `Geometric_Shield_DS_Add_soft` | 8 | `DiamonCube_Fill` | [2.828427, 4.806101, 3.265978] | [0, -0.671, 0] | 1 / 1.7 / 1 | 1 / 1 |

- meshBounds min/max：min [-1.414214, -3.07405, -1.632989]，max [1.414214, 1.732051, 1.632989]；实例级 worldCenter 约 [5.93, 2.739, -5.93]（dump 原值，随实例位置平移）。
- 注意 Y 轴粒子尺寸 1.7：mesh 竖直方向被拉长 1.7 倍；`lengthScale=-1`（Mesh 渲染下该字段不参与拉伸），`velocityScale=0`。

### 3.2 rune（Billboard，Local 对齐，lenScale=3，velScale=0，scalingMode=0）

| 层名 | 实例数 | mesh | meshBounds size | startSize X / Y / Z | 抽样 startSize（mean / max） |
|---|---:|---|---|---|---|
| `Holy_AOE_Cbuff_rune_bright_Add` | 2 | `UV_Distorted_PolarCords` | [2, 2, 0] | 21.32 / 20 / 1 | 21.32 / 21.32 |
| `Holy_AOE_CBuff_rune_blue_Add` | 3 | `UV_Distorted_PolarCords` | [2, 2, 0] | 21.32 / 20 / 1 | 21.32 / 21.32 |
| `Holy_AOE_Strike_Cbuff_dark_Alpha` | 1 | `UV_Distorted_PolarCords` | [2, 2, 0] | 21.32 / 20 / 1 | 21.32 / 21.32 |

## 4. 8 帧逐实例存活（particleCount；0/1 序列，每实例峰值=1）

| 层名 | 实例数 | 帧存活序列（实例分组） |
|---|---:|---|
| `Geometric_Shield_Border_Add_soft` | 16 | `00111111` ×8；`11100000` ×8 |
| `Geometric_Shield_Inverted_Add_soft` | 8 | `00111111` ×8 |
| `Geometric_Shield_Crystal_in_Add_soft` | 8 | `00111111` ×8 |
| `Geometric_Shield_DS_Add_soft` | 8 | `00111111` ×8 |
| `Holy_AOE_Cbuff_rune_bright_Add` | 2 | `11000000` ×1；`00111111` ×1 |
| `Holy_AOE_CBuff_rune_blue_Add` | 3 | `11000000` ×1；`00111111` ×2 |
| `Holy_AOE_Strike_Cbuff_dark_Alpha` | 1 | `11111111` ×1 |

聚合峰值存活：shield 40（Border 16 + Inverted 8 + Crystal 8 + DS 8），rune 6（bright 2 + blue 3 + Strike 1）。

## 5. 屏幕占比

### 5.1 实测（Border solo，8 帧最大包络，qa-bbox 口径 BG=(0.02,0.02,0.03) 容差 12）

| 层 | bboxW | bboxH | cover | maskMean | peak | meanLum | bright60 |
|---|---:|---:|---:|---:|---:|---:|---:|
| `Geometric_Shield_Border_Add_soft` | **0.433** | **0.098** | 0.0017 | 0.3103 | 0.8570 | 0.0210 | 0.0014 |

- 40 个 shield 实例在 cam46 视口内的中心投影散布：x ∈ [0.354, 0.639]，y ∈ [0.641, 0.660]，呈水平环带排列；Border solo 包络宽 0.433 / 高 0.098 即该环带的实测屏幕占比。
- Inverted / Crystal_in / DS 与 Border 同 mesh 同族、实例位置同环带，屏幕占比量级与 Border 一致（未单独渲 solo，属同族推断）。

### 5.2 rune（投影上界，非 solo 实测）

- 相机距离 52.01，fov46 / aspect1 → 可见视高 ≈ 44.15 世界单位；rune billboard 四边形 21.32 × 20，投影上界 ≈ **W 0.483 × H 0.453**。
- 该上界假设四边形不透明且尺寸=startSize；`UV_Distorted_PolarCords` 贴图带径向透明衰减，全幅 cam46 实测整包 cover=0.0679、bboxH=0.207（含全部层），rune 实际可见占比明显小于投影上界。rune 层本轮未渲 solo 帧，需要精确 bbox 时按既有 solo 流程补渲 `Holy_AOE_Cbuff_rune_bright_Add` / `Holy_AOE_CBuff_rune_blue_Add` / `Holy_AOE_Strike_Cbuff_dark_Alpha`。

## 6. 复跑命令与证据路径

### 6.1 复跑

```powershell
# 前置：确认无 Temp/TuanjieLockfile、无残留批处理 Tuanjie.exe
$unity='D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj='D:\unity-editor\projects\VFXRef'
& $unity -batchmode -quit -projectPath $proj -executeMethod RuntimeAliveProbe.HolyRune `
  -probeOut 'D:\sgames\fast-vfx\docs\unity-probe\holy-rune-mesh.json' `
  -logFile  'D:\sgames\fast-vfx\docs\unity-probe\logs\holy-rune-mesh.log'
```

### 6.2 证据

- 原始 JSON：`docs/unity-probe/holy-rune-mesh.json`（46 实例 × 静态字段 + 8 帧计数 + 峰值帧 startSize 抽样 + 世界 bbox + 屏幕投影 rect）
- 运行日志：`docs/unity-probe/logs/holy-rune-mesh.log`
- 静态对照：`public/unity-presets/unity-api/holy_buff_crystals_aoe.json`（281 系统全量 dump）
- Border solo 帧：`docs/unity-ref/holy_buff_crystals_aoe_solo_cam46/Geometric_Shield_Border_Add_soft/Geometric_Shield_Border_Add_soft/*.png`（8 帧）
- 全幅 cam46：`docs/unity-ref/holy_buff_crystals_aoe_cam46/*.png`；既有汇总 `docs/unity-probe/holy-unity-metrics.json`
- 探针源码：`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeAliveProbe.cs`（`HolyRune()`）
