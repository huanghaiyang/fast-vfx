# 任务一：10 个无 api dump 的 preset 补导出（Unity rich schema）

> 本轮只做 Unity 侧只读探针：未改 `src/`、未改 `effects/*.vfx.json` / `unity-api/*.json` 数值、未 commit、未起 web dev server（未占 5275/5276/5277）。
> 导出落点：`.vfx/tmp/`（**未**写入 `public/unity-presets/unity-api/`，待格式核对后再入）。
> 探针入口：`VFXBatchRenderer.DumpSystems`（`D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs`，GUID 模式 `-vfxGuids`）。
> 原始数据：`.vfx/tmp/<slug>.json`（slug 命名副本）与 `.vfx/tmp/<prefabSlug>__<guid8>.json`（GUID 原名）；映射表 `.vfx/tmp/slug-prefab-map.json`；差分汇总 `.vfx/tmp/api-dump-10-report.json`；日志 `docs/unity-probe/logs/dump10.log`。

## 1. 一句话结论

**10 个 slug 全部在 Unity 工程内定位到 prefab 并成功导出 rich dump；无缺失 prefab、无缺 key。** 管线「解析不到 api、返回 null」的根因不是资产缺失，而是 **slug ↔ dump 文件名/索引对不上**：既有 dump 按 prefab basename 生成 slug（带 `N)` 前缀或同名覆盖），而 manifest slug 带 `_467` 这类编号后缀；按 GUID 映射后 10 份 dump 的系统数与 manifest objects 数 1:1、系统名集合与既有 public dump 完全一致。

## 2. 映射与导出结果

| slug | manifest 名 / 包 | objects | prefab 路径（Assets 下） | GUID | 系统数 | 体积 | 既有 public dump |
|---|---|---:|---|---|---:|---:|---|
| melee_hit_467 | Melee hit / Mana theme pack | 12 | `ARPG Realistic Mana theme pack/Simple/1) Melee hit.prefab` | `6bda183d…31bc4` | 12 | 235.2 KB | `1_melee_hit__6bda183d.json` |
| slash_468 | Slash / Mana theme pack | 12 | `ARPG Realistic Mana theme pack/Simple/1) Slash.prefab` | `411a16b0…ee97c` | 12 | 237.4 KB | `1_slash__411a16b0.json` |
| aura_472 | Aura / Mana theme pack | 11 | `ARPG Realistic Mana theme pack/Simple/4) Aura.prefab` | `c406ddc9…faf6e` | 11 | 212.9 KB | `4_aura.json` |
| aura_506 | Aura / Necromancy Pack | 12 | `ARPG Realistic Necromancy Pack/Simple/Aura.prefab` | `0cdc1fb8…945a79dc` | 12 | 233.1 KB | `aura.json` |
| curse_508 | Curse / Necromancy Pack | 17 | `ARPG Realistic Necromancy Pack/Simple/Curse.prefab` | `21acfee4…1bfc0` | 17 | 328.9 KB | `curse.json` |
| curse_debuff_509 | Curse_Debuff / Necromancy Pack | 5 | `ARPG Realistic Necromancy Pack/Simple/Curse_Debuff.prefab` | `d6bcf3cc…23d2` | 5 | 94.2 KB | `curse_debuff.json` |
| slash_513 | Slash / Necromancy Pack | 10 | `ARPG Realistic Necromancy Pack/Simple/Slash.prefab` | `14006d15…314e7` | 10 | 196.1 KB | `slash.json` |
| character_body_fx_662 | Character Body FX / Wind Starter Pack | 7 | `ARPG Realistic Wind Starter Pack/Simple/3) Character Body FX.prefab` | `1b41988b…0b5ca` | 7 | 132.8 KB | `3_character_body_fx.json` |
| curse_666 | Curse / Wind Starter Pack | 15 | `ARPG Realistic Wind Starter Pack/Simple/7) Curse.prefab` | `49b867e8…39756` | 15 | 288.6 KB | `7_curse.json` |
| curse_debuff_667 | Curse debuff / Wind Starter Pack | 6 | `ARPG Realistic Wind Starter Pack/Simple/7) Curse debuff.prefab` | `efaeb2f1…798c8` | 6 | 112.2 KB | `7_curse_debuff.json` |

## 3. Schema 字段差分

参照基准：`public/unity-presets/unity-api/embers.json`（系统 0，57 个顶层键）+ holy 全量 dump 的 mats 条目（36 键）。

- 系统顶层键：10 份 dump × 全部系统，**missingSysKeys = 空**（`modules / moduleEnabled / startColor / colorOL / sizeOL / rotOL / velocityOL / forceOL / limitVelocityOL / trails / textureSheetAnimation / noise / bursts / shape / render / mats` 全部存在）。
- mats 条目键：**missingMatKeys = 空**。
- 系统数核对：10 份 dump 的系统数与 manifest `objects` 数全部一致（12/12/11/12/17/5/10/7/15/6）。
- 与既有 public dump 交叉核对：10 份新 dump 的系统名集合（排序后 join）与对应既有 dump **全部 `namesMatch=true`**，确认 GUID 映射到的就是正确 prefab，未串到同名其他包。

## 4. 映射判定要点（供管线复现）

1. 编号后缀（`_467/_468/…`）只在 manifest slug 上，**prefab 文件名不带后缀**；prefab 名可能带 `N)` 序号前缀（`1) Melee hit`、`4) Aura`、`7) Curse`）。
2. 同名 prefab 跨包重复（`Aura.prefab` / `Curse.prefab` / `Slash.prefab` / `Curse Debuff.prefab` 在多个包各有一份），**必须按 manifest group 目录 + GUID 定位**，不能只按 basename 猜。
3. `DumpSystems` GUID 模式输出文件名 = `<prefabSlug>__<guid8>.json`，JSON 内带 `guid` 字段；本次另存了一份 `<slug>.json` 副本便于核对。

## 5. 缺失原因与 unavailable 建议清单

- **逐个原因**：10 个全部成功导出，无 `prefab 不存在 / 不在工程 / 无 meta` 的情形。
- **建议 manifest 标记（仅建议，未改文件）**：本轮 10 个 **不需要** 打 `unavailable`；建议管线按 GUID 索引这 10 条即可解析。当前 null 的修法是补 slug↔GUID↔prefab 索引，而不是补 dump。
- 备注：既有 public dump 实际已覆盖这 10 个 prefab（见 §2 末列），本轮 `.vfx/tmp/` 副本为当前代码 schema 复核产物；是否覆盖入 `unity-api/` 待格式核对后由上游决定。

## 6. 复跑命令与证据路径

### 6.1 复跑

```powershell
# 前置：确认无 D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile、无残留批处理 Tuanjie.exe（Hub 启动器 / Licensing Client 不算残留）
$unity='D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj='D:\unity-editor\projects\VFXRef'
$guids='6bda183dab27be3428cf66386e931bc4,411a16b0205749d46bd777276f1ee97c,c406ddc9c56896646997ea6e790faf6e,0cdc1fb88facf8f4ab4bc5bd945a79dc,21acfee4777061a45a7140cf23f1bfc0,d6bcf3cca5a905c4cbf11bf51e3123d2,14006d15ff53aac458854a74808314e7,1b41988b19d2a514fb1286ebae00b5ca,49b867e8c69e2d04fae4d27779b39756,efaeb2f1296ef9a4582b0af8cba798c8'
& $unity -batchmode -quit -projectPath $proj -executeMethod VFXBatchRenderer.DumpSystems `
  -vfxDump 'D:\sgames\fast-vfx\.vfx\tmp' -vfxGuids $guids `
  -logFile 'D:\sgames\fast-vfx\docs\unity-probe\logs\dump10.log'
```

差分核对脚本：`node .vfx/tmp/check-dump10.cjs`（产出 `.vfx/tmp/api-dump-10-report.json`）。

### 6.2 证据

- dump 副本：`.vfx/tmp/<slug>.json`（10 份）；GUID 原名：`.vfx/tmp/<prefabSlug>__<guid8>.json`
- 映射表：`.vfx/tmp/slug-prefab-map.json`
- 差分汇总：`.vfx/tmp/api-dump-10-report.json`
- 运行日志：`docs/unity-probe/logs/dump10.log`（`[VFXRef] dump 候选 10 个 prefab` / `dump 完成 10 个`）
- 探针源码：`D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs`（`DumpSystems()`）

## 7. 入库与映射（第二十九轮，2026-11-27）

> 口径：10 份 dump 以 `<slug>.json` 新增进 `public/unity-presets/unity-api/`；**既有 673 个 api json 字节零改动**（git 仅见 10 个 `??` 新文件 + manifest 修改）。api manifest 补 10 条 slug→canonical（file/guid/prefab/systemCount/nonParticle）显式映射，新管线按 GUID 索引即可命中，不再依赖 `^\d+_` 前缀猜测。

### 7.1 入库清单与运行时加载结果（seed 1234，5277）

| slug | 入库文件 | GUID | 系统/objects | 运行时 rts | 首帧存活 | 8 帧 meanLum | cover | peak |
|---|---|---|---:|---:|---:|---:|---:|---:|
| melee_hit_467 | `melee_hit_467.json` | `6bda183d…31bc4` | 12 | 12 | 72 | 0.0362 | 0.0000 | 0.1069 |
| slash_468 | `slash_468.json` | `411a16b0…ee97c` | 12 | 12 | 154 | 0.0363 | 0.0015 | 0.0633 |
| aura_472 | `aura_472.json` | `c406ddc9…faf6e` | 11 | 11 | 23 | 0.0374 | 0.0318 | 0.2275 |
| aura_506 | `aura_506.json` | `0cdc1fb8…79dc` | 12 | 12 | 56 | 0.0453 | 0.1206 | 0.3837 |
| curse_508 | `curse_508.json` | `21acfee4…1bfc0` | 17 | 17 | 183 | 0.0394 | 0.0611 | 0.2827 |
| curse_debuff_509 | `curse_debuff_509.json` | `d6bcf3cc…23d2` | 5 | 5 | 4 | 0.0356 | 0.0107 | 0.2033 |
| slash_513 | `slash_513.json` | `14006d15…314e7` | 10 | 10 | 117 | 0.0369 | 0.0053 | 0.1058 |
| character_body_fx_662 | `character_body_fx_662.json` | `1b41988b…0b5ca` | 7 | 7 | 14 | 0.0553 | 0.3124 | 0.8651 |
| curse_666 | `curse_666.json` | `49b867e8…39756` | 15 | 15 | 150 | 0.0375 | 0.0154 | 0.2938 |
| curse_debuff_667 | `curse_debuff_667.json` | `efaeb2f1…798c8` | 6 | 6 | 5 | 0.0369 | 0.0040 | 0.4461 |

- 加载探针：`.vfx/tmp/r29-load-probe.mjs`（结果 `.vfx/tmp/r29-load.json`）；10 个 slug 经 `loadUnityPreset` 均不再返回 null，objects = 系统数，runtime 数与 objects 1:1，`busy` 回落、无 JS 异常。
- 指标口径：1024² 全幅 8 帧均值，BG=(5.1,5.1,7.65)，cover=每通道与 BG 差 >12 占比，peak=亮度峰值归一化；帧图 `.vfx/tmp/r29-reg/<slug>/`，聚合 `.vfx/tmp/r29-reg/metrics.json`（脚本 `.vfx/tmp/r29-metrics.py`）。
- **方向判定挂账**：这 10 个 preset 与 `simple_flames`、`vortex` 一样**缺 Unity 参考帧**，上表仅为当前管线基线快照，不做「往 Unity 靠近 / 偏满偏暗」方向判定；本轮未为凑结论改渲染、未抬 rate、未降 alpha。
- 离线转换器校验：`.vfx/tmp/conv.mjs`（esbuild bundle `unityDocFromApi.ts`）跑 10 份 dump 全部无异常，`doc.objects` 与系统数 1:1。

### 7.2 manifest diff（只增不改）

- `public/unity-presets/unity-api/manifest.json`：entries **669 → 679**；与 HEAD 深比对，既有 **669 条目 0 mutate / 0 missing**，新增恰为本轮 10 个 slug；`count` 字段同步 669→679。
- api dump 文件：673 → 683（10 份新增，文件名即 slug）；10 份入库文件哈希与 `.vfx/tmp/<slug>.json` 逐一匹配。
- effects manifest（`public/unity-presets/manifest.json`）669 条未改动；10 个 slug 的 `objects`/`duration` 与 api 系统数一致（5.01/5.01/10.01/10.01/8.01/10.01/5.01/5.01/8.01/10.01）。
- 可比对 preset 口径：§11.2 跳过的 10 个已全部解析成功，**可比对 659 → 669**（effects manifest 669 条全覆盖）。
