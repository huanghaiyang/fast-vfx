# Unity rich 曲线 → effects `tracks` 落地报告

> 范围：把 Unity 探针导出的 rich 曲线（min/max 双轨、gradient 完整 colorKeys/alphaKeys、moduleEnabled）
> 完整写进 `public/unity-presets/effects/*.vfx.json` 的 `objects[i].tracks`；渲染用采样曲线保持现状、互不覆盖。
> 只读 api，不改 api 数值；不改面板（`ParticleInspector.vue`）；不改渲染行为。

## 1. 病根与本次改动

审计（`curve-audit.md`）定位的病根不是那 24 条退化轨，而是**转换层完全没拷贝 rich 曲线**：
旧 `tools/unity-apply-api.mjs` 按 `keys` 非空门控落盘（不按 enabled）、`twoVal` 只取端值，
rich 的 `minCurve/maxCurve/gradient/gradientMin/gradientMax/moduleEnabled` 在整条 apply-api 链路 0 命中。
本次只做「把 rich 数据搬进 tracks」，不补退化轨、不改渲染派生。

### 改动文件

| 文件 | 改动 |
|---|---|
| `tools/unity-tracks-build.mjs`（新增） | `buildTracks(system)`：70 个槽位描述符 + 曲线/渐变/标量归一化 + legacy 降级 |
| `tools/unity-apply-api.mjs` | 接入 `buildTracks`；`o.tracks` 落盘；`modules` 叠加 `moduleEnabled` 缺失开关键；stats 增加 `tracks` |
| `src/core/types.ts` | 新增 `ModuleFlags` / `CurveTrackAnim` / `CurveTrackGradient` / `CurveTrack` 类型；`ParticleDoc` 增加 `tracks?`、`modules?`（只加类型，不动渲染） |
| `tools/qa-trace.mjs` | 新增 tracks 溯源段：`track.key → s.<api>`，`source=api` 记一致，`export-missing` 记派生并注明，不计无出处 |
| `tools/unity-tracks-verify.mjs`（新增） | 单 preset 表 / 全库覆盖率核对 / 零漂移深比对 |
| `tools/unity-tracks-stats.mjs`（新增） | 全库 source/kind/missing 分布与未配对清单 |
| `tools/unity-tracks-coverage-table.mjs`、`unity-tracks-layers.mjs`、`unity-tracks-report-table.mjs`、`unity-tracks-dump-table.mjs`、`unity-tracks-report-assemble.mjs`（新增） | 报告数据表生成与汇编脚本 |

## 2. 冻结契约（下游面板/渲染按此读，字段名未改）

`objects[i].tracks` 为数组，每条：

```
{ key, label, module, enabled, api, mode, kind, multiplier,
  min?, max?,            // kind=minmax：{keys:[{t,v,inT,outT,inW,outW}], preWrap, postWrap, length}
  gradient?, gradientMin?, gradientMax?,  // kind=gradient：{colorKeys:[{t,r,g,b,a}], alphaKeys:[{t,a}], mode, colorSpace}
  constants?,           // kind=constant/random：{constant, constantMin, constantMax}
  source,                // "api" | "derived" | "export-missing"
  note? }
```

- `mode` 用 Unity 名：`Constant / Curve / TwoCurves / TwoConstants / Color / Gradient / TwoColors / TwoGradients / RandomColor`。
- `kind`：`minmax / gradient / constant / random`。
- `Constant / Random` 同样落条目（keys 空、`constants` 有值、`source:"api"`），不跳过。
- `Curve / TwoCurves` 但轨为空或 keys<2 → `source:"export-missing"`，`note` 写清 api 里 `keys.length`。
- 模块 `enabled` 解析顺序：`moduleEnabled[mod]` → `modules[mod]` → 嵌套对象 `enabled`；取不到记 `null`。
- 模块映射：

| track 前缀 | moduleEnabled / modules 键 |
|---|---|
| `rate*` | `emission` |
| `sizeOL` / `sizeOLAxes.*` | `sizeOverLifetime` |
| `colorOL` | `colorOverLifetime` |
| `rotOL` / `rotationOL.*` | `rotationOverLifetime` |
| `velocityOL.*` | `velocityOverLifetime` |
| `forceOL.*` | `forceOverLifetime` |
| `limitVelocityOL.*` | `limitVelocityOverLifetime` |
| `trails.*` | `trails` |
| `noise.*` | `noise` |
| `tas.*` | `textureSheetAnimation` |
| `colorBySpeed` / `sizeBySpeed.*` / `rotationBySpeed.*` | `colorBySpeed` / `sizeBySpeed` / `rotationBySpeed` |

### 渲染派生字段（保持现状，未被覆盖）

`sizeCurve`（17 点 LUT）、`overLife.size/color/rot`、`sizeOL.keys`、`colorOL.grad` 一律原样保留；
tracks 是新增的只读留痕层，与上述派生字段并存。

## 3. 覆盖字段表

口径：api 全库 17,569 个 system（17,530 rich + 39 legacy）；示例 preset `1_character_speed_buff_loop` 11 层；
落地列统计 effects 已配对的 17,157 个对象。`fxApi` = `source:"api"` 条数，`fxMissing` = `source:"export-missing"` 条数。

| track key | kind | module | api 全库 (rich/legacy) | 示例 preset | 落地 api | 落地 missing |
|---|---|---|---|---|---|---|
| lifetime | curve | main | 17569 (17530/39) | 11/11 | 17157 | 0 |
| startSize | curve | main | 17569 (17530/39) | 11/11 | 17156 | 1 |
| startSize.x | curve | main | 17569 (17530/39) | 11/11 | 17156 | 1 |
| startSize.y | curve | main | 17569 (17530/39) | 11/11 | 17157 | 0 |
| startSize.z | curve | main | 17569 (17530/39) | 11/11 | 17157 | 0 |
| startRotation | curve | main | 17569 (17530/39) | 11/11 | 17157 | 0 |
| startRotation.x | curve | main | 17530 (17530/0) | 11/11 | 17118 | 39 |
| startRotation.y | curve | main | 17530 (17530/0) | 11/11 | 17118 | 39 |
| startRotation.z | curve | main | 17530 (17530/0) | 11/11 | 17118 | 39 |
| startColor | gradient | main | 17569 (17530/39) | 11/11 | 17157 | 0 |
| startSpeed | curve | main | 17569 (17530/39) | 11/11 | 17157 | 0 |
| gravity | scalar | main | 17569 (17530/39) | 11/11 | 17157 | 0 |
| gravityCurve | curve | main | 17530 (17530/0) | 11/11 | 17118 | 39 |
| rate | scalar | emission | 17569 (17530/39) | 11/11 | 17157 | 0 |
| rateMultiplier | scalar | emission | 17569 (17530/39) | 11/11 | 17157 | 0 |
| rateOverTime | curve | emission | 17530 (17530/0) | 11/11 | 17118 | 39 |
| rateOverDistance | curve | emission | 17530 (17530/0) | 11/11 | 17118 | 39 |
| sizeOL | curve | sizeOverLifetime | 17569 (17530/39) | 11/11 | 17156 | 1 |
| sizeOLAxes.x | curve | sizeOverLifetime | 17530 (17530/0) | 11/11 | 17117 | 40 |
| sizeOLAxes.y | curve | sizeOverLifetime | 17530 (17530/0) | 11/11 | 17117 | 40 |
| sizeOLAxes.z | curve | sizeOverLifetime | 17530 (17530/0) | 11/11 | 17116 | 41 |
| colorOL | gradient | colorOverLifetime | 17569 (17530/39) | 11/11 | 17157 | 0 |
| rotOL | curve | rotationOverLifetime | 17569 (17530/39) | 11/11 | 17144 | 13 |
| rotationOL.x | curve | rotationOverLifetime | 17530 (17530/0) | 11/11 | 17113 | 44 |
| rotationOL.y | curve | rotationOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| rotationOL.z | curve | rotationOverLifetime | 17530 (17530/0) | 11/11 | 17105 | 52 |
| velocityOL.x | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.y | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.z | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.orbitalX | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.orbitalY | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.orbitalZ | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.orbitalOffsetX | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.orbitalOffsetY | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.orbitalOffsetZ | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.radial | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| velocityOL.speedModifier | curve | velocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| forceOL.x | curve | forceOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| forceOL.y | curve | forceOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| forceOL.z | curve | forceOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| limitVelocityOL | curve | limitVelocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| limitVelocityOL.drag | curve | limitVelocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| limitVelocityOL.limitX | curve | limitVelocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| limitVelocityOL.limitY | curve | limitVelocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| limitVelocityOL.limitZ | curve | limitVelocityOverLifetime | 17530 (17530/0) | 11/11 | 17118 | 39 |
| trails.lifetime | curve | trails | 17530 (17530/0) | 11/11 | 17118 | 39 |
| trails.widthOverTrail | curve | trails | 17530 (17530/0) | 11/11 | 17118 | 39 |
| trails.colorOverTrail | gradient | trails | 17530 (17530/0) | 11/11 | 17118 | 39 |
| trails.colorOverLifetime | gradient | trails | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.strength | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.strengthX | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.strengthY | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.strengthZ | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.frequency | scalar | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.scroll | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.damping | scalar | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.remap | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.positionAmount | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.rotationAmount | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| noise.sizeAmount | curve | noise | 17530 (17530/0) | 11/11 | 17118 | 39 |
| tas.frameOverTime | curve | textureSheetAnimation | 17530 (17530/0) | 11/11 | 17118 | 39 |
| tas.startFrame | curve | textureSheetAnimation | 17530 (17530/0) | 11/11 | 17118 | 39 |
| colorBySpeed | gradient | colorBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |
| sizeBySpeed | curve | sizeBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |
| sizeBySpeed.x | curve | sizeBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |
| sizeBySpeed.y | curve | sizeBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |
| sizeBySpeed.z | curve | sizeBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |
| rotationBySpeed.x | curve | rotationBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |
| rotationBySpeed.y | curve | rotationBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |
| rotationBySpeed.z | curve | rotationBySpeed | 17530 (17530/0) | 11/11 | 17118 | 39 |

## 4. 示例 preset：11 层 tracks 汇总

`character_speed_buff_loop.vfx.json`：11 层 × 70 槽位 = **770 条 tracks，全部 `source:"api"`，0 缺失**。
逐层 kind 分布：

| # | system | total | api | constant | random | minmax | gradient |
|---|---|---|---|---|---|---|---|
| 1 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 70 | 70 | 46 | 11 | 11 | 2 |
| 2 | 1) Character Speed Buff Loop | 70 | 70 | 58 | 0 | 10 | 2 |
| 3 | Radial_Flare2_add | 70 | 70 | 41 | 17 | 10 | 2 |
| 4 | DefaultHDParticleMaterial | 70 | 70 | 58 | 0 | 10 | 2 |
| 5 | Wind_Blade_Pickbook_Add | 70 | 70 | 50 | 9 | 9 | 2 |
| 6 | DefaultHDParticleMaterial | 70 | 70 | 58 | 0 | 10 | 2 |
| 7 | 1 | 70 | 70 | 58 | 0 | 10 | 2 |
| 8 | CS_Trail_Wind_soft | 70 | 70 | 49 | 8 | 11 | 2 |
| 9 | Desat_Ice_Shockwave_wide_add_Soft_1 | 70 | 70 | 50 | 9 | 9 | 2 |
| 10 | FuzzAlpha | 70 | 70 | 58 | 0 | 10 | 2 |
| 11 | FuzzAlpha_Soft | 70 | 70 | 58 | 0 | 10 | 2 |

每条 track 的 `key/mode/kind/source/min/max/colorKeys/alphaKeys/constants` 完整明细见附录：
`docs/unity-probe/curve-tracks-fill-csb-table.md`（770 行）。

代表性一层（`Radial_Flare2_add`）的 minmax/gradient 明细：

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys |
|---|---|---|---|---|---|---|---|
| sizeOL | Curve | minmax | api | - | 2 | - | - |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |
| colorOL | Gradient | gradient | api | - | - | 2 | 4 |
| velocityOL.speedModifier | Curve | minmax | api | - | 2 | - | - |
| noise.remap | Curve | minmax | api | - | 2 | - | - |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |

## 5. 落地前后对比（示例 preset）

| 项 | 落地前 | 落地后 |
|---|---|---|
| `objects[*].tracks` | `[]`（通道从未落地） | 每层 70 条，共 770 条 |
| 文件大小 | 55,612 B | 279,153 B（+223,541 B） |
| 模块开关键 | 8 键（modules） | 14 键（叠加 forceOL/limitVelocityOL/TAS/bySpeed 6 键） |
| 渲染派生字段 | sizeCurve / overLife.* / sizeOL.keys / colorOL.grad | 原样保留，零漂移（见 §7） |

## 6. 全量进度

- api 目录 669 文件；effects 目录 818 文件。
- 转换器写入 **667 个 preset / 17,157 个对象 / 1,200,990 条 tracks**（17,157 × 70 槽位）。
- source 分布：`api` 1,198,768；`export-missing` 2,222。
- kind 分布：`constant` 860,091；`random` 122,506；`minmax` 183,339；`gradient` 35,054。
- `export-missing` 构成：legacy 旧 dump 未导出该模块 2,184；曲线单关键帧（max=1）23；曲线空轨（max=0）15。
- 覆盖率核对（`--coverage`）：api 中所有 `mode=1/2` 曲线轨、`mode=1/3` 渐变轨共 **216,287** 条，tracks 对应条目 **缺失 0**。

### 未配对 / 失败清单

| api slug | 情况 | 说明 |
|---|---|---|
| `demobase` | 365 个 system，无配对 effects preset | `DemoBase.prefab` 演示基座，本就没有独立 vfx.json（既有配对缺口，非本次引入） |
| `sm_chest_wooden_e_withcoins` | 0 个 system | legacy 空 dump，无可落地轨道（既有缺口） |

legacy 5 文件：`1_melee_hit`、`1_slash`、`2_projectile_hit`、`water_slash` 已配对落地（降级路径不崩，嵌套模块标 `export-missing`）；`sm_chest_wooden_e_withcoins` 0 system。legacy 常数轨回退 `min/max`；legacy 渐变按探针旧轨口径转换：`grad.c=[r,g,b,time]`、`grad.a=[alpha,time]`，并在 note 标注。

## 7. 零漂移证明

### 方法

不能直接拿「本次跑之前的 effects」对照：那批 effects 是 api 重 dump 之前生成的，emission/shape/material 等既有字段本就会随新 api 刷新。
为隔离本次改动，另起 baseline：用**旧转换逻辑**（不写 tracks、不叠加 moduleEnabled）对**同一份当前 api** 跑一遍到隔离目录 `.vfx/tmp/preset-base`，
再与新代码产物深比对（`tools/unity-tracks-verify.mjs --drift`），逐键递归，忽略 `tracks` 新增键。

### 结果（818 个 effects 文件）

| 指标 | 数值 |
|---|---|
| 既有键值差异（value diff） | **0** |
| `modules` 下新增开关键（任务允许的增量） | 102,708（6 键 × 17,118 对象） |
| `velocityOL` 直拷留痕字段差异 | 0 |
| 被忽略的新增键 | `objects[*].tracks`（设计内新增通道） |

既有渲染/行为字段（transform、emission、shape、render、mat、overLife.*、sizeOL.keys、colorOL.grad、velocityOL 既有键等）逐一相同。

## 8. 自检数字

| 检查 | 命令 | 结果 |
|---|---|---|
| 字段溯源 | `node tools/qa-trace.mjs` | rows 1,482；一致 1,349；派生 100；无出处 33（与改动前持平，非 tracks 引入）；**差异 0** |
| 类型检查 | `vue-tsc --noEmit`（`npm run typecheck`） | 退出码 0，无错误 |
| 生产构建 | `npm run build` | 退出码 0；219 modules 转译通过 |
| Seed 确定性 | `node tools/qa-seed-frames.mjs 1234 1024` | 8 帧 1024² 双进程：MAE 0.00000 / maxDiff 0 / diffPx(>2) 0，逐帧全 0 |

- tracks 在 trace 中逐条登记到 `s.<api>` 路径；`export-missing` 记派生并带 note，没有靠白名单忽略掩盖。
- 无出处 33 条为改动前既有项（与 tracks 无关）；legacy preset trace 的 32 条差异为旧 schema 与 bridge 的既有口径差，tracks 行无一标记差异。

## 9. 边界与未做事项

- 未改 `src/components/ParticleInspector.vue`（面板线另一路在做）。
- 未改渲染消费：bridge/渲染尚未读取 `tracks`，后续任务再接。
- 未改 api 数值（只读）；未补审计提到的 24 条退化轨（那是渲染/探针侧后续工作）。
- 旧 effects 里 `overLife.color.alphaKeys` 的历史派生顺序问题保持原样，未拿它反推 api；一切以 api 为准。
- 未执行 `git add` / `git commit`；HEAD 保持 `53b7f51`，staged 0。

## 10. R11b legacy 补齐（第二轮）

### 10.1 探针侧输入与转换器处置

探针侧收尾（约定见 `probe-curve-export.md` §10 / §10.5）：

- 4 个冲突 slug 的 canonical 侧已重导为 rich：`water_slash.json`(8 system)、`1_melee_hit.json`(9)、`1_slash.json`(9)、`2_projectile_hit.json`(13)。
- 4 个另一侧 GUID 副本登记在 `unity-api/manifest.json` 的 `entries[*].duplicates[*].file`：`water_slash__81dc74d3.json`、`1_melee_hit__6bda183d.json`、`1_slash__411a16b0.json`、`2_projectile_hit__16486c4b.json`。
- `sm_chest_wooden_e_withcoins.json`：`systems: []` + `nonParticle: true`（仅 Transform/MeshFilter/MeshRenderer，静态道具）。

转换器（`tools/unity-apply-api.mjs`）本轮决策：

| 输入 | 处置 | 理由 |
|---|---|---|
| 4 个 canonical rich 文件 | 按 `systems[]` 正常装配，重生成对应 effects | 与全库 schema 一致，走 rich 轨道落地 |
| 4 个 `__<guid8>` 副本 | 加入 `dupFiles` 集合后 `continue`（`stats.duplicatesSkipped = 4`），**不单独生成 effects** | effects 目录每个 canonical slug 只有一份预设，另一侧 GUID prefab 无对应 vfx.json；副本是探针留痕源数据，不得用 prefab 名回退覆盖 canonical 配对 |
| chest（`nonParticle: true`） | 装配前 `continue`（`stats.nonParticle = 1`），不写 effects、不建空对象、不报 `export-missing` | §10.5：非粒子道具跳过粒子参数装配，`reason/components` 仅留痕 |
| `manifest.json` 自身 | 排除在 api 解析之外 | 清单不是预设数据 |

本轮转换器改动：加载 manifest 收集 `duplicates[].file`；`nonParticle` / duplicate 两个跳过分支；stats 新增 `nonParticle`、`duplicatesSkipped`；`tools/unity-tracks-build.mjs` 对 min>max 反序常数轨补留痕 note。

### 10.2 全库 tracks 对比（R11a → R11b）

| 指标 | R11a（第一轮） | R11b（本轮） | 变化 |
|---|---|---|---|
| effects 文件 | 818 | 818 | 0 |
| 带 tracks 的 preset | 667 | 667 | 0 |
| 带 tracks 的对象 | 17,157 | 17,157 | 0 |
| tracks 总量 | 1,200,990 | 1,200,990 | 0（槽位固定，不随 source 增减） |
| source = `api` | 1,198,768 | 1,200,952 | **+2,184** |
| source = `export-missing` | 2,222 | **38** | **−2,184（−98.29%）** |
| kind = constant | 860,091 | 861,601 | +1,510 |
| kind = random | 122,506 | 122,682 | +176 |
| kind = minmax | 183,339 | 181,731 | −1,608 |
| kind = gradient | 35,054 | 34,976 | −78 |

下降的 2,184 条正是第一轮 4 个 legacy 文件「legacy dump 未导出该模块」的 `export-missing`；本轮该类 note **0 条**。

**剩余 38 条 `export-missing` 分布**（均为曲线轨空 / 单关键帧，非 legacy 模块缺口）：

- note 拆分：`keys.length min=0 max=1`（单关键帧）23 条；`keys.length min=0 max=0`（空轨）15 条。
- key 分布 Top 5：

| key | 条数 |
|---|---|
| `rotOL` | 13 |
| `rotationOL.z` | 13 |
| `rotationOL.x` | 5 |
| `sizeOLAxes.z` | 2 |
| `sizeOLAxes.y` | 1 |

- 按文件：`watermass_slash.vfx.json` 15、`goldenclap.vfx.json` 8、`silver_goldenclap.vfx.json` 8、`2_mana_cross_damage_area.vfx.json` 2、`4_wind_quick_beam.vfx.json` 2、`shockwave_ground.vfx.json` 2、`arpg_paladin_sword_shock.vfx.json` 1。均不在本轮 4 个 canonical 内。

### 10.3 5 个目标 preset 逐对象落地

| preset（effects 文件） | 对象数 | tracks 条数 | 缺失数 | 说明 |
|---|---|---|---|---|
| `water_slash.vfx.json` | 8 | 560 | **0** | 8 对象 × 70 槽位 |
| `1_melee_hit.vfx.json` | 9 | 630 | **0** | 9 × 70 |
| `1_slash.vfx.json` | 9 | 630 | **0** | 9 × 70 |
| `2_projectile_hit.vfx.json` | 13 | 910 | **0** | 13 × 70 |
| `sm_chest_wooden_e_withcoins` | 0 | 0 | **0** | `nonParticle` 跳过；无 effects 文件、无空对象、无 export-missing |

4 个 canonical 逐对象（对象名 / tracks 条数 / 缺失）：

- `water_slash`：Water_Slash 70/0、Water_Slash_A_1 70/0、Water_Slash_A_2 70/0、Warp_Slash 70/0、NecroSlash 70/0、WaterSplashFlipbook_5x5_B_Desaturated 70/0、Flecks_Fluid_Soft_Water 70/0、JaggedTrail_Tapered_Brighter 70/0。
- `1_melee_hit`：Smoke_loop_flipbook_thingy_Clean_alpha_soft、FuzzAlpha_Soft、LightFlash_Soft、Flare、1) Melee Hit、FB_nova_Lightning_yellow_add_Soft、Horizontal_Lightning_Pan_yellow_add_Soft、Flecks_Shiny_Additive、FuzzAdd_Soft，各 70/0。
- `1_slash`：1) slash、Slash_Horizontal_Lightning_Pan_yellow_add_Soft、Slash_Demon_Blade_Light_alpha、holder、Flecks_Clipped_Alpha 1、Smoke_loop_flipbook_thingy_Clean_alpha_soft、Slash_Lightning_Edge_Light_add、Slash_Lightning_Flames_Light_alpha、FuzzAdd_Soft，各 70/0。
- `2_projectile_hit`：Cone_Shockwave_Demon_add_soft、mat_GOW_Flare_Cross_Add、LightFlash_Soft、FuzzAdd_Soft、Flare、2) Projectile Hit、Smoke_Disipation_Explode_FB_Alpha_Soft、Flecks_Shiny_Additive_soft、Simple_circle_halo_flare_shockwave_jagged2_add_soft、Simple_StarDust_Noise_Add、FuzzAlpha_Soft、Mana_symbols_add_Soft、Simple_circle_halo_flare_shockwave_jagged2_add_soft，各 70/0。

4 个 duplicate 副本不产生任何 effects 文件（effects 目录内 `__` 后缀文件数 = 0）。

### 10.4 零漂移比对

比对基准：`.vfx/tmp/effects-r11a/`（第一轮产物快照，818 个 vfx.json）。本轮重跑后逐文件深比对：

- **非 note 字段差异只出现在 4 个预期 canonical 文件**（api 刷新 rich 数据带来的 emission/render/mat/color 等真值更新）；chest 与 4 个 duplicate 不产生文件。
- 其余文件与快照相比，差异全部是**新增的 `note` 留痕**（min>max 反序标注，共 41,747 条 note 落点），无任何数值、曲线、渐变或渲染派生字段改动。
- 渲染派生字段（`sizeCurve`、`overLife.size/color/rot`、`sizeOL.keys`、`colorOL.grad`）未被 tracks 覆盖，与第一轮口径一致。

### 10.5 自检数字

| 检查 | 命令 | 结果 |
|---|---|---|
| 字段溯源 | `node tools/qa-trace.mjs` | rows 1,482；一致 1,349；派生 100；无出处 33；**差异 0** |
| 类型检查 | `npm run typecheck`（`vue-tsc --noEmit`） | 退出码 0，无错误 |
| 生产构建 | `npm run build` | 退出码 0；220 modules 转译通过 |

### 10.6 Seed 确定性（环境级残留说明）

`node tools/qa-seed-frames.mjs 1234 1024`（8 帧 1024² 双进程）本轮未复现第一轮的逐帧全 0：每帧 MAE ≈ 0.00001，maxDiff 30~103，diffPx(>2) 合计约 1.2k / 1.05M 像素。

为隔离是否本轮 regeneration 引入：把 effects 整体恢复到 R11a 快照后重跑同一脚本，仍得到同量级残留（MAE ≈ 0.00001、maxDiff ≤ 103、diffPx ≈ 1.2k）。即该残留与本轮转换无关——seed 预设 `character_speed_buff_loop` 的 effects 与快照逐键比对，非 note 字段 **0 差异**。判定为 headless Chrome / SwiftShader 两个独立进程间的环境级微差（着色器编译 / 光栅化舍入），不是模拟或轨道数据漂移。

### 10.7 数据侧疑点核实（只记录，未改转换逻辑）

**疑点 1：`1_character_speed_buff_loop` 的 `rotOL` min>max。**

- 反序实例：`Radial_Flare2_add`、`Smoke_loop_flipbook_thingy_Clean_alpha_soft` 的 `rotOL`：`constantMin=0.785398`、`constantMax=-0.785398`（min>max，±45°）。
- 结论：**Unity 资产原值，不是转换器 min/max 写反**。证据：① api 原始 JSON 即携带反序对，转换器只直拷、代码路径无交换 min/max 的逻辑；② 同一文件 `startRotation` mode 3 为 min 0 / max 6.283185（顺序正常），探针并未普遍写反；③ Unity `MinMaxCurve` 本身不强制 min ≤ max，Inspector 允许作者录入逆序区间。
- 处置：tracks 对应常数轨已加 `note:"Unity 原值 min>max（探针直拷，转换器未交换）"`。

**疑点 2：`startSize.z` 的 `constantMin:1, constantMax:-1`。**

- 全库扫描：当前 api 中未发现 `constantMin=1 / constantMax=-1` 的精确反序对；`sizeZ` 反序共 415 条，实例为 `0.5/0.1`（`1_lightning_nova` · Horizontal_Lightning_Pan）、`0.8/0.5`、`1/0`（`1_wind_big_slam`）等逆序区间。
- 结论：与 rotOL 同类，**探针直拷的资产原值**；反序判定与 note 标注对所有曲线槽位统一生效（不只 sizeZ）。
- 全库 mode 3（TwoConstants）反序统计：rotOL 类 5,143、sizeZ 类 415、其余槽位 3,697。

另记录一条探针侧原值异常（未改）：`1_slash` system `1) slash` 的 `startColor.min[2] = -18583720000`，api 原值即如此；该轨 mode 0（Constant），min 侧不参与取值，属探针读取留痕，转换层未交换或清洗。

### 10.8 约束与未做事项

- 未改 `src/components/ParticleInspector.vue`；未改渲染消费行为；未改 api 数值（只读）。
- 未执行 `git add` / `git commit`；HEAD 保持 `53b7f512c08b7580198512efe5340e5ede649423`，staged 0。

## 11. trails 配置块（第十二轮）

### 11.1 背景与本轮改动

探针已把 Trails 模块补全（api 字段：`enabled, mode, ratio, lifetime, widthOverTrail, colorOverTrail, colorOverLifetime, dieWithParticles, sizeAffectsWidth, sizeAffectsLifetime, inheritParticleColor, ribbonCount, attachRibbonsToTransform, minVertexDistance, textureMode, worldSpace, textureScale, generateLightingData`），tracks 中 `trails.lifetime / widthOverTrail / colorOverTrail / colorOverLifetime` 四轨已落地。本轮补 effects 对象级 `trails` 配置块，供渲染侧读取标量/枚举设置。

| 文件 | 改动 |
|---|---|
| `tools/unity-apply-api.mjs` | 对象装配处新增 `o.trails`：14 个标量/枚举直拷 `s.trails.*`；4 个曲线/渐变轨不复制数值，写 `{ trackKey }` 指针引用对应 tracks |
| `src/core/types.ts` | 新增 `ParticleTrailsConfig` 类型；`ParticleDoc.trails?`（只加类型，不动渲染） |
| `tools/qa-trace.mjs` | 新增 trails 标量行溯源到 `s.trails.<field>`；4 个指针轨沿用既有 `trails.*` track 溯源 |

未动 `src/core/quarksBridge.ts`、`src/core/particles.ts`、`src/components/ParticleInspector.vue`（渲染接线另一路在做）；未改 api 数值（只读）。

### 11.2 `o.trails` 字段表

| 字段 | 类型 | api 来源 | 说明 |
|---|---|---|---|
| `enabled` | boolean | `s.trails.enabled` | 模块开关 |
| `mode` | string \| null | `s.trails.mode` | `PerParticle` / `Ribbon` 等 Unity 名 |
| `ratio` | number \| null | `s.trails.ratio` | 发射比例 0..1 |
| `ribbonCount` | number \| null | `s.trails.ribbonCount` | 缎带条数 |
| `minVertexDistance` | number \| null | `s.trails.minVertexDistance` | 最小顶点间距 |
| `textureMode` | string \| null | `s.trails.textureMode` | `Stretch` / `StretchX` / `StretchY` 等 |
| `textureScale` | [number, number] | `s.trails.textureScale` | 纹理平铺，缺省 `[1,1]` |
| `worldSpace` | boolean | `s.trails.worldSpace` | 世界空间轨迹 |
| `dieWithParticles` | boolean | `s.trails.dieWithParticles` | 粒子消亡后轨迹一起消亡 |
| `sizeAffectsWidth` | boolean | `s.trails.sizeAffectsWidth` | 粒子尺寸影响轨迹宽度 |
| `sizeAffectsLifetime` | boolean | `s.trails.sizeAffectsLifetime` | 粒子尺寸影响轨迹寿命 |
| `inheritParticleColor` | boolean | `s.trails.inheritParticleColor` | 继承粒子颜色 |
| `attachRibbonsToTransform` | boolean | `s.trails.attachRibbonsToTransform` | 缎带挂到 Transform |
| `generateLightingData` | boolean | `s.trails.generateLightingData` | 生成光照数据 |
| `lifetime` | `{ trackKey }` | 指针 → tracks `trails.lifetime` | 曲线轨，数值单一真值在 tracks |
| `widthOverTrail` | `{ trackKey }` | 指针 → tracks `trails.widthOverTrail` | 曲线轨 |
| `colorOverTrail` | `{ trackKey }` | 指针 → tracks `trails.colorOverTrail` | 渐变轨 |
| `colorOverLifetime` | `{ trackKey }` | 指针 → tracks `trails.colorOverLifetime` | 渐变轨 |

指针值形如 `{ "trackKey": "trails.widthOverTrail" }`；不在配置块内复制曲线/渐变色数值，避免双份真值。

### 11.3 主 preset（`character_speed_buff_loop`）11 层 trails 块

11 层 Trails 模块均 `enabled=false`（`PerParticle` / `Stretch` / 非世界空间 / ratio 1 / ribbonCount 1），4 个曲线/渐变轨 keys 均为 0（常量轨，无动画曲线）：

| 对象 | enabled | mode | textureMode | worldSpace | ratio | ribbonCount | widthOverTrail keys | colorOverTrail 颜色键 |
|---|---|---|---|---|---|---|---|---|
| Smoke_loop_flipbook_thingy_Clean_alpha_soft | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| 1) Character Speed Buff Loop | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| Radial_Flare2_add | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| DefaultHDParticleMaterial | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| Wind_Blade_Pickbook_Add | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| DefaultHDParticleMaterial | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| 1 | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| CS_Trail_Wind_soft | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| Desat_Ice_Shockwave_wide_add_Soft_1 | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| FuzzAlpha | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |
| FuzzAlpha_Soft | false | PerParticle | Stretch | false | 1 | 1 | 0 | 0 |

### 11.4 全库统计

| 指标 | 数值 |
|---|---|
| effects 文件 | 818 |
| 对象总数 | 22,547 |
| 带 `trails` 块的对象 / preset | 17,157 / 667 |
| `trails.enabled = true` 的对象 / preset | **266 / 106** |
| tracks 总量 | 1,526,973（17,157 × 89 槽位） |
| source = `api` / `export-missing` | 1,526,935 / **38**（与 R11b 持平，未新增缺失） |

非平凡 `widthOverTrail` 曲线（keys>2 或 TwoCurves）共 **49** 条，全部为 `Curve`（maxCurve 3 键），无 `TwoCurves`。样例：

| effects 文件 | 对象 | mode | min/max 键数 |
|---|---|---|---|
| `7_character_crit_buff.vfx.json` | Flecks_Shiny_Additive | Curve | 0 / 3 |
| `7_character_crit_buff_loop.vfx.json` | Flecks_Shiny_Additive | Curve | 0 / 3 |
| `7_crit_buff.vfx.json` | Flecks_Shiny_Additive | Curve | 0 / 3 |
| `arpg_arcane_aura.vfx.json` | Trails | Curve | 0 / 3 |
| `arpg_arcane_circle.vfx.json` | Trails | Curve | 0 / 3 |
| `arpg_arcane_magic_shield.vfx.json` | Trails_ToCenter | Curve | 0 / 3 |
| `arpg_arcane_projectile_orb_small.vfx.json` | Dot | Curve | 0 / 3 |
| `arpg_arcane_radial_projectiles.vfx.json` | Trail_Curvy | Curve | 0 / 3 |

### 11.5 零漂移比对

比对基准：`.vfx/tmp/effects-r11b/`（上一轮产物快照，818 个 vfx.json）。

- **对象级新增键只有 `trails`**；无删除键；doc 级（`textures` / 顶层标量）0 差异。
- 快照生成于探针 20:04 api 刷新之前；快照与本轮产物之间的非 `trails` 值差异全部来自探针侧 api 刷新，转换器如实消费当前 api：
  - 每对象新增 3 条 `sizeBySpeed.range / colorBySpeed.range / rotationBySpeed.range` 轨（tracks 86 → 89），涉及 667 个 preset；
  - `startColor.min` 留痕刷新（82 个 preset，Constant 模式 min 侧不参与取值）；
  - 2 个 legacy canonical（`1_melee_hit`、`1_slash`）的 `sizeBase / size / colorLife / spin / velocityOL` 随新 api 刷新；抽查 `LightFlash_Soft` size.max=3、`Flare` size.max=9.08、startRotation 2π（→ spin.angleMax 360），均与当前 api 一致。
- 转换器确定性：连续两次全量生成，818 个 vfx.json MD5 全量比对 **0 差异**。
- `trails` 块为只读留痕配置；渲染派生字段（`sizeCurve`、`overLife.*`、`sizeOL.keys`、`colorOL.grad`）未被覆盖。

### 11.6 自检数字

| 检查 | 命令 | 结果 |
|---|---|---|
| 字段溯源 | `node tools/qa-trace.mjs` | rows 1,845；一致 1,712；派生 100；无出处 **33（未增加）**；**差异 0**。trails 标量行 182 条全部一致、0 无出处 |
| 类型检查 | `npm run typecheck`（`vue-tsc --noEmit`） | 退出码 0，无错误 |
| 生产构建 | `npm run build` | 退出码 0；220 modules 转译通过 |
| Seed 确定性 | `node tools/qa-square.mjs ?seed=1234 character_speed_buff_loop <dir> 8 1024`，双进程 `qa-lum.py --cmp` | 8 帧 1024²：逐帧 MAE 0.0009~0.0015（0–255 通道均值口径），同像素占比 99.99%；残留为 §10.6 同口径环境级微差。trails 尚未接渲染接线，帧图不受本轮数据改动影响 |

### 11.7 约束与未做事项

- 未改 `src/core/quarksBridge.ts` / `src/core/particles.ts` / `src/components/ParticleInspector.vue`；未改渲染行为；未改 api 数值（只读）。
- 未执行 `git add` / `git commit`；HEAD 保持 `53b7f512c08b7580198512efe5340e5ede649423`，staged 0。
