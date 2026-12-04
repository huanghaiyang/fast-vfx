# ① glow burst 计数真值：`Add_Glow 1` 24 粒是怎么发出来的

> 本轮只做 Unity 侧只读探针：未改 `src/`、未改 effects/unity-api 数值、未 commit、未起 web dev server（未占 5275/5276/5277）。
> 探针工程：`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeBurstProbe.cs`（`RuntimeBurstProbe.Glow` 入口）。
> 原始数据：`docs/unity-probe/glow-burst-probe.json`；日志：`docs/unity-probe/logs/glow-burst-probe.log`。

## 1. 一句话结论

**Unity 的 24 = 24 个同名实例 × 每实例 1 次 burst 发 1 粒；burst 区间 `[0,1]` 在本层是常量模式（countConstant=1），按常量 1 发粒，不是在 [0,1] 里整数随机抽 0/1，不存在 50% 丢发。** 我方之前按「`[0,1]` 整数抽取约一半取 0」求值，导致存活 13 ≈ 24×0.542，取值方向错误。

## 2. 探针口径

- 预fab：`Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Demon VS Angels/Medium/Holy_Buff_Crystals_AoE.prefab`
- 目标层：`Add_Glow 1`（同名实例 24 个）。
- 步进：复刻批渲帧步进，8 帧 t = 0.625 / 1.25 / 1.875 / 2.5 / 3.125 / 3.75 / 4.375 / 5.0，逐帧 `Stop(StopEmittingAndClear)` → `Clear(true)` → `Simulate(t, true, true)`，读 `particleCount`。
- 读取字段：`main.duration / loop / startDelay / maxParticles / simulationSpace / startLifetime / startSize`；`emission.enabled / rateOverTime / rateOverDistance / GetBursts()`（time、countMin、countMax、countConstant、countMode、probability、cycleCount、repeatInterval）。

## 3. 运行时真值（24 实例聚合）

### 3.1 系统主模块（24 实例一致）

| 字段 | 实值 |
|---|---|
| duration | 5.0 s |
| loop | false |
| startDelay | 0 |
| maxParticles | 1000 |
| simulationSpace | 0（Local） |
| startLifetime | [0, 5.5] |
| rateOverTime.constant | 0 |
| rateOverTime.constantMax | 0 |
| rateOverDistance.constant | 0 |

### 3.2 burst 列表（每实例 1 个 burst）

| burst.time | countMin | countMax | countConstant | countMode | probability | cycleCount | repeatInterval |
|---:|---:|---:|---:|---|---:|---:|---:|
| 0 | 0 | 1 | **1** | 0（Constant） | 1 | 1 | 0.01 |

- `rateOverTime=0`：**没有持续速率累积**，24 不可能来自 rate 发射。
- `cycleCount=1`：只触发一个周期，**不是 24 次 burst 各 1 粒**；每个实例只有 1 次 burst。
- 单次 burst 实发粒数：见 §3.3，每实例 1 粒。

### 3.3 8 帧存活计数（particleCount 聚合）

| 帧 | t (s) | 存活总数 | 存活实例数 | 空实例数 |
|---:|---:|---:|---:|---:|
| 0 | 0.625 | 24 | 24 | 0 |
| 1 | 1.250 | 24 | 24 | 0 |
| 2 | 1.875 | 24 | 24 | 0 |
| 3 | 2.500 | 24 | 24 | 0 |
| 4 | 3.125 | 24 | 24 | 0 |
| 5 | 3.750 | 24 | 24 | 0 |
| 6 | 4.375 | 24 | 24 | 0 |
| 7 | 5.000 | 24 | 24 | 0 |

逐实例首帧计数分布：`{1: 24}`——**24/24 实例各存活 1 粒**，无 0 粒实例。寿命 5.5 > 采样窗 5.0，窗内无粒子死亡，存活数即累计发粒数。

### 3.4 三个尺寸变体（各 8 实例，burst 字段完全相同）

| 变体 | 实例索引 | startSizeMax | startLifetime |
|---|---|---:|---|
| 大 | 0,3,6,9,12,15,18,21 | 6.28 | [0, 5.5] |
| 中 | 1,4,7,10,13,16,19,22 | 3.00 | [0, 5.5] |
| 小 | 2,5,8,11,14,17,20,23 | 0.35 | [0, 5.5] |

## 4. 24 的来源拆解（三种候选逐项排除）

| 候选解释 | 实测判定 | 依据 |
|---|---|---|
| 1 次 burst 发 24 粒 | **否** | 24 是 24 个同名实例；每实例 burst count=[0,1]/constant=1，逐实例存活 1 粒，单实例不可能发 24。 |
| 24 次 burst 各 1 粒 | **否** | 每实例 `cycleCount=1`，只触发 1 个周期；burst 列表长度 1。 |
| rate 累积 24 | **否** | `rateOverTime=0`、`rateOverDistance=0`，无持续发射。 |
| **24 实例 × 1 次 burst × 1 粒** | **是** | §3.3：24/24 实例各 1 粒，8 帧恒定 24。 |

## 5. 我方 burst 取值语义应怎么改

1. **常量模式（countMode=Constant）的 burst count 取 `constant`（缺失回退 `constantMax`）**：本层 countConstant=1，即每实例发 1 粒；不要把 `[constantMin, constantMax]=[0,1]` 当成区间做整数随机抽取。
2. **只有曲线/双常数模式（MinMaxCurve 非 Constant）** 才在 `[min,max]` 区间按 Unity 规则采样；常量模式下 min 仅作存根，不参与取值。
3. 复核点：我方当前对 `[0,1]` 做整数抽取、约一半取 0，实测存活 13（24×0.542）与 50% 丢发吻合；改为常量取 constant 后，该层存活应回到 24 量级（3 变体各 8 实例）。

## 6. 限制与后续项

- 本轮为单种子、单遍 8 帧观测；24/24 全活 + countConstant=1 已足以排除「50% 丢发」。若需统计层面坐实常量取值规则，可多 seed 重启复测 burst 实际发粒分布（探针已支持，见复跑命令）。
- 探针未回读 burst 内部随机数序列；本结论基于「存活数 + burst 字段 + 寿命覆盖采样窗」的间接但闭合的证据链。

## 7. 复跑命令与证据路径

### 7.1 复跑

```powershell
# 前置：确认无 D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile、无残留批处理 Tuanjie.exe
$unity='D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj='D:\unity-editor\projects\VFXRef'
& $unity -batchmode -quit -projectPath $proj -executeMethod RuntimeBurstProbe.Glow `
  -probeOut 'D:\sgames\fast-vfx\docs\unity-probe\glow-burst-probe.json' `
  -logFile  'D:\sgames\fast-vfx\docs\unity-probe\logs\glow-burst-probe.log'
```

### 7.2 证据

- 原始 JSON：`docs/unity-probe/glow-burst-probe.json`（24 实例逐实例 main/emission/8 帧 particleCount）
- 运行日志：`docs/unity-probe/logs/glow-burst-probe.log`
- 探针源码：`D:\unity-editor\projects\VFXRef\Assets\Editor\RuntimeBurstProbe.cs`（`Glow()`）
- 上层背景：`docs/replica-progress.md` §7.8.2 / §7.9.2（gow/glow 顶点段已对齐，缺口定位下游）；`docs/unity-probe/holy_buff_crystals_aoe-r0.md` §11
