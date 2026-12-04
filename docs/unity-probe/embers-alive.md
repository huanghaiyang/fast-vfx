# 任务二-1：`embers` 逐帧存活与模块实值

> 本轮只做 Unity 侧只读探针：未改 `src/`、未改 effects/unity-api 数值、未 commit、未起 web dev server（未占 5275/5276/5277）。
> 探针入口：`RuntimeAliveProbe.Embers`（`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeAliveProbe.cs`）。
> 原始数据：`docs/unity-probe/embers-alive.json`；日志：`docs/unity-probe/logs/embers-alive.log`。

## 1. 一句话结论

**`Embers` 主层 emission 模块关闭（`modules.emission=false`），8 帧存活恒为 0，rateOverTime=10 是未启用的存根值；`Flecks_Shiny_Additive` emission 开启，rate 35、寿命 [1.5,1]，存活 21→41→46→44→44→42→44→40（峰值 46），与我方 r28 存档峰值 46 吻合。**

## 2. 探针口径

- prefab：`Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Essentials Fire/Prefabs/Environment/red/Embers.prefab`
- 帧步进：与批渲同口径，span=5.0（`clamp(max(duration=5, lifeMax*0.5=2.5), 0.3, 6)`），8 帧 t = 0.625 / 1.25 / 1.875 / 2.5 / 3.125 / 3.75 / 4.375 / 5.0；每帧 `Stop(StopEmittingAndClear)` → `Clear(true)` → `Simulate(t, true, true)`，读 `particleCount`。
- 读取字段：`duration / loop / startDelay / maxParticles / simulationSpace / scalingMode / startLifetime / rateOverTime / rateOverDistance / GetBursts()`。emission 启用位取自全量 dump `embers.json` 的 `modules.emission`。

## 3. 模块实值（运行时 + dump 对照）

| 字段 | `Embers` | `Flecks_Shiny_Additive` |
|---|---|---|
| emission 模块启用 | **false** | true |
| duration | 5.0 s | 5.0 s |
| loop | true | true |
| startDelay | 0 | 0 |
| maxParticles | 1000 | 1000 |
| simulationSpace | 0（Local） | 0（Local） |
| scalingMode | 0 | 0 |
| startLifetime | [0, 5] | [1.5, 1]（TwoConstants） |
| rateOverTime.constant | 10（存根，模块关闭） | 35 |
| rateOverDistance.constant | 0 | 0 |
| bursts | 无 | 1 个：time=0，countMin=0 / countMax=0 / countConstant=0，countMode=Constant，probability=1，cycleCount=1，repeatInterval=1.5 |
| renderMode / lengthScale / velocityScale | Billboard / 2 / 0 | Stretch / 2 / 0 |

## 4. 8 帧存活计数（particleCount）

| 帧 | t (s) | Embers | Flecks_Shiny_Additive | frameTotal |
|---:|---:|---:|---:|---:|
| 0 | 0.625 | 0 | 21 | 21 |
| 1 | 1.250 | 0 | 41 | 41 |
| 2 | 1.875 | 0 | 46 | 46 |
| 3 | 2.500 | 0 | 44 | 44 |
| 4 | 3.125 | 0 | 44 | 44 |
| 5 | 3.750 | 0 | 42 | 42 |
| 6 | 4.375 | 0 | 44 | 44 |
| 7 | 5.000 | 0 | 40 | 40 |

- `Embers`：8 帧全 0；根因是 emission 模块 `false`，不是发射参数求值问题。
- `Flecks`：稳态存活 ≈ rate 35 × 平均寿命 ≈ 40–46，与实测 40–46 区间吻合；burst countConstant=0，不发粒，存活全部来自 rateOverTime。
- 与我方 r28 存档对照：我方 `Embers` alive 0、`Flecks` 峰值 46，峰值一致；我方需复核的是 emission 关闭层不应按 rate 预生成存活粒子。

## 5. 复跑命令与证据路径

### 5.1 复跑

```powershell
# 前置：确认无 Temp/TuanjieLockfile、无残留批处理 Tuanjie.exe
$unity='D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj='D:\unity-editor\projects\VFXRef'
& $unity -batchmode -quit -projectPath $proj -executeMethod RuntimeAliveProbe.Embers `
  -probeOut 'D:\sgames\fast-vfx\docs\unity-probe\embers-alive.json' `
  -logFile  'D:\sgames\fast-vfx\docs\unity-probe\logs\embers-alive.log'
```

### 5.2 证据

- 原始 JSON：`docs/unity-probe/embers-alive.json`（2 系统 × 模块实值 + 8 帧 particleCount + frameTotal）
- 运行日志：`docs/unity-probe/logs/embers-alive.log`
- 静态对照：`public/unity-presets/unity-api/embers.json`（`modules.emission` 启用位、render 字段）
- 探针源码：`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeAliveProbe.cs`（`Embers()`）
