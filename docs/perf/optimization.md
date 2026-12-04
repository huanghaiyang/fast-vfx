# FastVFX 加载性能优化记录（optimization）

> 配套基准与瓶颈证据见 `baseline.md`。本文记录：逐项改动（file:line）、before/after 实测数字、未采纳方案及原因、验收门禁实测、达标结论。
>
> **口径**：同一机器、同一 dev server `http://127.0.0.1:5275`（`--strictPort`，本任务独占）、seed=1234；每场景 5 次独立 headless Chrome 运行（独立 profile），报告取中位数，5 个原始值列出。before 取自 `*-baseline.json`，after 取自安静窗口 `*-after-quiet.json`（首批 after 批次受并行抓帧扰动，已按要求在安静窗口 CPU ~12%、空闲内存 >16GB 重跑复核）。测量脚本在 `tools/perf/`（`measure.mjs` / `summarize.mjs` / `phase.mjs` / `reuse.mjs` 等）。
>
> **缓存温度说明（诚实口径）**：before 批次先于 after 批次执行，after 批次 OS 文件缓存与 vite 依赖缓存更热，JSON/资源传输耗时前后差异部分来自缓存温度而非代码；代码侧的确定性收益为：并发 Promise 去重、内存文档缓存、贴图离线程解码、过期请求 abort、面板空闲延迟。传输层数字不作为纯代码收益解读。
>
> **所有权边界**：本次改动仅落在加载/资源/面板范围；未触碰 `src/core/quarksBridge.ts`、`src/core/curves.ts`、`src/vendor/**`、`src/**/*.glsl.ts`、`src/core/engine.ts` 的粒子推进（update/seek）逻辑；未改 `effects/*.vfx.json`、`unity-api/*.json` 任何数值，未改 shader 算术。

## 1. 改动清单（按逻辑分组）

### 组 1 — 请求层：文档缓存 + 并发 Promise 去重

**文件**：`src/core/unityLibrary.ts`

| 位置 | 改动 |
|---|---|
| L1 | `import { normalizeDoc, cloneDoc } from './doc'`（`cloneDoc` 为既有导出，L231，未新增） |
| L35 | 新增模块级 `docCache: Map<string, EffectDoc>`：已解析文档内存缓存 |
| L37 | 新增 `inflight: Map<string, Promise<EffectDoc \| null>>`：同 URL 进行中请求共享同一 Promise |
| L48–70 | `fetchUnityEffect(file)`：缓存命中返回 `cloneDoc(cached)` 深拷贝（避免编辑污染缓存原件）；并发命中复用 `inflight`；落库后 `docCache.set`，`finally` 清理 inflight |

**对应瓶颈**：baseline §5 第 3 条——切回 preset 原先每次走 `no-store` 网络 + `JSON.parse`；载入内虽无重复 URL，但并发同 URL 无 Promise 共享。

**实测（同页二次载入中件，`reuse.mjs`）**：第一次 3063ms；第二次 **123.2ms**，新增网络请求仅 1 个迟到的懒加载 meshBin（`cylinder_811957.bin`），JSON 与贴图全部走内存缓存。before 基线中件二次载入为 187.5ms 且同样无贴图/JSON 新请求；缓存命中后文档不再重复 fetch/parse。

### 组 2 — 贴图：createImageBitmap 离线程解码 + 解码 Promise 去重

**文件**：`src/core/textures.ts`

| 位置 | 改动 |
|---|---|
| L900 | `imgCache` 值类型由 `HTMLImageElement` 放宽为 `HTMLImageElement \| ImageBitmap` |
| L902 | 新增 `imgLoading: Map<string, Promise<void>>`：同 URL 并发解码共享，避免重复下载/解码 |
| L909 | `preloadImage(url, signal?)` 新增可选 `AbortSignal` 透传 |
| L916–921 | 优先 `fetch` → `blob()` → `createImageBitmap(blob, { colorSpaceConversion: 'none', imageOrientation: 'none' })`，解码离开主线程，色彩/方向口径与 three 直读一致 |
| L923–935 | 不可用/解码失败回退传统 `<img>` 路径；`signal.aborted` 时直接返回 |
| L937–938 | 任务结束从 `imgLoading` 清理 |

**对应瓶颈**：baseline §5 第 8 条——主线程存在 >16ms 长任务（大件最大 3085ms）；原 `<img>` 解码在主线程完成，4096² 大图解码占用主线程。`createImageBitmap` 把位图解码移出主线程，`colorSpaceConversion:'none'` / `imageOrientation:'none'` 不做额外色彩/方向转换，避免与 three 直读口径不一致。

### 组 3 — 载入竞态：AbortController 取消过期请求/解码

**文件**：`src/core/store.ts`

| 位置 | 改动 |
|---|---|
| L44–45 | 模块级 `loadAbort: AbortController \| null` |
| L193–195 | `loadUnityPreset` 发起时 `loadAbort?.abort()` 上一次未完成载入，再新建控制器 |
| L199 / L206 | JSON 返回后、贴图预载后各检查 `ctrl.signal.aborted`，过期则直接返回，不回写新文档 |
| L205 | `preloadImage(u, ctrl.signal)` 透传 signal，aborted 即中断贴图 fetch/解码 |

**对应瓶颈**：快速连续切 preset 时，上一次载入的过期请求/解码可能晚到并回写新文档；原先 `if (S.busy) return` 早返回会丢弃第二次点击，且不取消在途请求。本次移除该早返回，改为 abort 在途任务。

### 组 4 — 首屏：非关键面板数据推迟到空闲窗口

**文件**：`src/components/AssetPanel.vue`

| 位置 | 改动 |
|---|---|
| L540–543 | 新增 `whenIdle(cb, timeout=1200)`：`requestIdleCallback`，不支持时回退 `setTimeout(…, 200)` |
| L545–555 | 挂载时不再立即并发拉 `/api/unity/list`、`/api/unity/uploads`、`/api/models/list` 与 `initUnityLibrary()`；两组均推迟到空闲窗口 |

**对应瓶颈**：baseline §5 第 10 条——面板非首屏数据原先与首屏 JS 编译、首帧渲染抢主线程与带宽。

### 组 5 — 验收钩子（非语义改动）

**文件**：`src/main.ts`

| 位置 | 改动 |
|---|---|
| L9–10 | 导入 `preloadImage`、`loadUnityManifest` |
| L17 | `__fastvfx_store` 钩子追加这两个引用，供 QA/性能脚本调用；与既有 `__fastvfx_engine` 同类，不改变正常交互 |

## 2. before / after 实测对比

### 2.1 五项指标总表（中位数，5 次）

| 档位 | 指标 | before 中位数 | after 中位数（安静窗口） | 比值 |
|---|---|---|---|---|
| 小 `curse_de_buff_blue` | 总加载 loadedMs | 1135.1 ms | **179.9 ms** | **6.31×** |
| 小 | 首帧 firstFrameMs | 1214.8 ms | **244.4 ms** | **4.97×** |
| 小 | 贴图字节 / 解码耗时(durSum) | 1.87 MB / 273.2 ms | 1.87 MB / 201.7 ms | 字节不变；解码时长 −26.2% |
| 小 | 网格解析 | 0 bin / 0 ms | 0 bin / 0 ms | — |
| 小 | 峰值堆内存 | 28.7 MB | 26.0 MB | −9.4% |
| 中 `arpg_arcane_projectile_orb_small` | 总加载 loadedMs | 1811.0 ms | **422.0 ms** | **4.29×** |
| 中 | 首帧 firstFrameMs | 1966.4 ms | **524.0 ms** | **3.75×** |
| 中 | 贴图字节 / 解码耗时(durSum) | 2.04 MB / 624.7 ms | 2.04 MB / 586.0 ms | 字节不变；解码时长 −6.2% |
| 中 | 网格解析 | 0.09 MB / 39.9 ms | 0.09 MB / 11.7 ms | −70.7% |
| 中 | 峰值堆内存 | 31.1 MB | 31.5 MB | +1.3% |
| 大 `holy_buff_crystals_aoe` | 总加载 loadedMs | 5039.4 ms | **3496.3 ms** | **1.44×** |
| 大 | 首帧 firstFrameMs | 5796.6 ms | **3925.5 ms** | **1.48×** |
| 大 | 贴图字节 / 解码耗时(durSum) | 14.87 MB / 24973.5 ms | 14.87 MB / 19031.2 ms | 字节不变；解码时长 −23.8% |
| 大 | 网格解析 | 0.17 MB / 78.4 ms | 0.17 MB / 26.2 ms | −66.6% |
| 大 | 峰值堆内存 | 209.3 MB | 212.7 MB | +1.6% |
| 整页首屏（默认内置 preset） | 首帧 firstFrameMs | 5163.0 ms | 4936.9 ms | 1.05× |
| 整页 | engineReadyMs | 4748.1 ms | 4421.7 ms | 1.07× |

> 贴图 `durSum` 是各资源条目的单条时长之和（并行重叠），不等于墙钟；墙钟预载阶段见 §2.3。贴图磁盘字节前后一致（同一批资产，未做转码）。

### 2.2 三档 5 次原始值

**小件 `curse_de_buff_blue`**

| 指标 | before 5 值 (ms) | after 5 值 (ms) |
|---|---|---|
| loadedMs | 1135.1 / 1072.7 / 1244.4 / 1391.9 / 1024.0 | 203.8 / 177.3 / 179.9 / 204.9 / 121.6 |
| firstFrameMs | 1214.8 / 1146.2 / 1319.9 / 1487.1 / 1111.5 | 257.4 / 240.7 / 244.4 / 265.4 / 190.0 |

**中件 `arpg_arcane_projectile_orb_small`**

| 指标 | before 5 值 (ms) | after 5 值 (ms) |
|---|---|---|
| loadedMs | 1811.0 / 1948.7 / 1745.6 / 1931.3 / 1688.1 | 451.4 / 422.0 / 455.1 / 387.5 / 397.9 |
| firstFrameMs | 1966.4 / 2139.3 / 1904.0 / 2081.5 / 1837.2 | 547.4 / 524.0 / 551.1 / 486.1 / 502.4 |

**大件 `holy_buff_crystals_aoe`**

| 指标 | before 5 值 (ms) | after 5 值 (ms) |
|---|---|---|
| loadedMs | 5303.3 / 5149.0 / 4954.0 / 5039.4 / 5003.4 | 3593.2 / 3486.6 / 3496.3 / 3522.5 / 3355.0 |
| firstFrameMs | 6137.3 / 5907.1 / 5755.4 / 5796.6 / 5784.5 | 4027.9 / 3894.3 / 3925.5 / 3950.8 / 3746.4 |

### 2.3 大件分阶段归因（`phase.mjs`，单次观测，热缓存）

| 阶段 | before (ms) | after (ms) | 说明 |
|---|---|---|---|
| fetch JSON（arrayBuffer + parse） | 2181.1 | 543.7 | 9.22MB；离线 Node 纯 parse 63.7ms、stringify 60.6ms |
| 预载贴图 preload | 2071.6 | 1289.5 | 39 张并行；bitmap 解码离主线程 |
| 引擎同步 sync（建 quarks 系统/批次） | 1013.8 | 695.7 | 281 个系统逐个 buildQuarksSystem + 入批 |
| 首帧 frame（renderFrame + 两帧 rAF） | 2592.3 | 1837.9 | 首渲染 shader 编译 + 贴图/缓冲 GPU 上传 + 批次首帧 |

## 3. 未采纳 / 未做的优化及原因

| 候选方案 | 结论 | 实测依据 / 边界原因 |
|---|---|---|
| mesh 解析迁 Worker | **不迁** | 实测 mesh 输入仅大件 0.17MB / 5 个 bin、中件 0.09MB / 2 个；`parseMeshBuffer` 未造成 >16ms 主线程阻塞（baseline §5 第 5 条已是按层懒加载）。按既定标准"仅当主线程阻塞 >16ms 才迁"，不满足条件；迁 Worker 需序列化几何数据回传，复杂度与收益不匹配 |
| 缩略图先载后替换（大图先小图） | **不做** | 需要额外生成/托管一套缩略图资产与替换管线；`public/unity-presets/textures/` 1883 张共 ~1.87GB 属资产侧，本任务无权转码或新增资源；且三档 hidden 对象均为 0（baseline §5 第 4 条相关统计），无隐藏层可跳过 |
| WebP / KTX2 转码 | **不做** | 同上：依赖资产转码管线与解码回退评估，超出加载代码范围；且不能改 `public/` 既有资源 |
| 隐藏层贴图懒加载 | **不做** | 离线统计三档 preset 的 hidden 对象数均为 0，无实测收益对象 |
| Shader 预热（`compileAsync` / 预编译）、首帧前批量 texture upload vs 逐张 | **二阶段已在授权范围内实现，见 §6** | 一阶段归属跨线；二阶段经授权仅改 `engine.ts` 初始化/预热小节与 `store.ts` 载入调用，未碰 `quarksBridge.ts` / `curves.ts` / glsl / 粒子推进。实测见 §6.2–6.3 |
| 清理刷屏 `console.log` | **不做** | 非 vendor 源码路径下未发现调试 `console.log`；vendor 内 2 处属禁用目录 `src/vendor/**` |
| 默认 preset 分层 / 空闲预取其余层 | **部分已做，未扩到预设** | 内置默认 preset 无网络资源；面板列表/清单/模型库已改 idle 延迟（组 4）。编辑器未提供"非当前可见层"概念可切分，剩余层预取收益无法实测 |
| 进度条 / 骨架屏 | **未做** | 属 UX 反馈层，不缩短任何加载耗时；实测首屏延迟主因是 dev JS 模块编译/传输与渲染侧首帧（§5.2），加进度条不改变五项指标，故未在本性能任务内引入 |
| 重复 `mergeTextures` / 重复 GPU 上传排查 | **确认无重复** | baseline §5 第 7 条：`texCache` 按 URL 缓存 `THREE.Texture`，命中即复用；`mergeTextures` 每次载入一次，重复上传只发生在材质首次渲染。无需改动 |

### 观察到但未改动的后续项（避免影响渲染语义）

- `Viewport` 深 watch `S.doc` + watch `S.version` 两次触发引擎同步，存在潜在重复 sync；改动会触碰渲染触发链路，本次未动，列为后续跨线评估项。
- 大件堆内存 ~210MB 的主因是 2 张 4096² + 13 张 ≥2048 贴图的解码裸位图（baseline §3.1）；要压堆必须走资产侧降采样/压缩，不在本任务边界内。

## 4. 验收门禁实测输出（改动后同一工作区）

| 门禁 | 命令 | 实测结果 | 判定 |
|---|---|---|---|
| 类型检查 | `npx vue-tsc --noEmit` | exit 0，无报错 | ✅ |
| 生产构建 | `npm run build` | **220 modules**（基线 220）；`dist/assets/index-*.js` 1429.39 KB / gzip 395.72 KB（基线 1428.61 KB / 395.42 KB） | ✅ |
| 链路出处追踪 | `node tools/qa-trace.mjs` | `rows=1845`，counts 一致 1712 / 派生 100 / **无出处 33**，`diffs=0` | ✅（无出处维持 33、差异 0） |
| 种子状态双 preset | `node tools/qa-seed-state.mjs 1234 http://127.0.0.1:5275 character_speed_buff_loop` | **TOTAL system-frame diffs=0** | ✅ |
| 种子状态大件 | `node tools/qa-seed-state.mjs 1234 http://127.0.0.1:5275 holy_buff_crystals_aoe` | **TOTAL system-frame diffs=0** | ✅ |
| 同进程幂等抓帧 | `node tools/qa-render-idempotent.mjs …`（两 preset × 5 轮 × 3 时刻，1024²） | 两 preset 全部 `diffPx(>2)=0 maxCh=0`，hash 恒定 | ✅ |

### 4.1 跨进程逐像素 diff 归因（排除本次引入）

`tools/qa-square.mjs` 双进程 1024² 8 帧比对曾出现 20 万–55 万级 `diffPx`。为归因，将本次 `src/` 改动 `git stash` 暂存后在**原始代码**上双进程抓帧对照：原始代码同样复现 219,964–557,450 级 `diffPx`（`maxCh` 133–186），与改动后量级一致。结论：该跨进程像素偏差是本机既有环境现象（headless SwiftShader / 两套 GL 上下文渲染差异），**非本次加载改动引入**；同进程重复渲染 `diffPx=0`、跨进程粒子状态哈希一致（seed-state TOTAL 0）。stash 改动已 `git stash pop` 恢复，`git status` 核对 5 个 src 文件完整还原。

### 4.2 跨进程像素确定性复核（独立定案，2026-11-27）

> 本节为语义线复核追加；§4.1 原文保留，其中「SwiftShader/GL 上下文既有偏差」的归因经本轮对照需以下面结论为准。

**复核结论**：§4.1 观测到的十万级 `diffPx` **不是 GL/SwiftShader 环境随机偏差，也不是本次加载改动引入**；根因是比对 harness 的 URL 未带 `?seed=` 查询参数，RNG 回落原生 `Math.random()`，两个独立进程各走一条原生随机流。

- **机制**：`src/App.vue:72-75` 仅在 URL 显式传 `seed` 时调用 `installSeededRandom`；未装种子时 `src/core/rng.ts:81-87` 的 `rnd()` 回落 `nativeRandom()`（安装逻辑 `:48-57`）。不带 seed 时粒子位置/尺寸/颜色槽随机点在两进程间互不相同，表现为大面 diffPx；带 seed 后各系统走独立 mulberry32 流，跨进程可复现。
- **对照实测（当前 HEAD，dev 5276，1024²，8 帧）**：
  - 带 `?seed=1234`：holy 3 轮 + 探针轮 + `--use-gl=angle` 组合、csb 3 轮，页内读回与截图两口径 **8/8 `diffPx=0 maxCh=0`**，PNG 字节两进程等大。
  - 不带 seed（同后端同进程）：holy 页内读回 7.4 万–32.3 万 diffPx/maxCh 127–246；截图两轮 6.7 万–32.8 万，量级与 §4.1 记录一致。
- **排除项**：两进程 GL renderer/vendor/version、DPR、画布尺寸、holder rect 全一致；无并发 preset 干扰；同进程重复渲染 5 轮哈希恒定、`diffPx=0`；seed-state 双 preset 状态哈希 TOTAL 0。
- **稳定判定口径（后续跨进程像素/截图验收必须遵守）**：跨进程比对 URL 必须带 `?seed=1234`；二阶段起 `tools/qa-square.mjs`、`tools/qa-frames.mjs` 默认自动追加该 seed（`--seed <n>` 可覆盖，见 §6.1），不再依赖调用方手工拼接。该口径下 `getImageData` 读回与 `captureScreenshot` 截图 diffPx 恒 0；Chrome flags 维持 `--enable-unsafe-swiftshader`，`--use-gl=angle` 对照不改变结论。
- **对 §4.1 stash 对照的修正说明**：stash 前后两次比对都在无 seed 口径下进行，原始代码同样缺 seed，随机变量未隔离；「复现同量级」只能排除加载改动，**不能**据此归因到 GL 环境。「非本次加载改动引入」的方向成立，环境归因不成立。本轮未改 `src/`，无需回退。

## 5. 达标结论

### 5.1 量化目标

| 目标 | 结果 |
|---|---|
| 至少 2× 提升（总加载 / 首帧） | **部分达标**：小件 loaded 6.31× / 首帧 4.97×；中件 loaded 4.29× / 首帧 3.75×；大件 loaded 1.44× / 首帧 1.48×（未达 2×）；整页 1.05× |
| 首帧 <1.5s | **部分达标**：小件 244.4ms ✅、中件 524.0ms ✅；大件 3925.5ms ❌、整页 4936.9ms ❌ |

### 5.2 未达标项的瓶颈落点（如实报告）

- **大件首帧 3925ms / 首帧阶段 1837.9ms**：卡在渲染侧——281 个系统首渲染的 shader 编译、贴图与缓冲 GPU 上传、批次首帧。该区间位于 `quarksBridge.ts` / `engine.ts` 渲染链路（另一线所有权），本任务边界内未触碰；要继续压大件首帧，需跨线做 shader 预热与贴图/缓冲批量上传评估。
- **整页首帧 4937ms**：dev 模式下 186 个未压缩 JS 模块传输/编译 + engine 初始化（engineReady 4421.7ms）主导，与 preset 资源加载无关；生产 gzip JS 仅 395.72KB，生产环境首帧预计显著低于 dev。
- **大件堆内存 212.7MB**：受 4096²/2048² 贴图解码裸位图决定，需资产侧降采样或压缩才能下降。

### 5.3 改动文件汇总

| 文件 | 改动性质 |
|---|---|
| `src/core/unityLibrary.ts` | 文档内存缓存 + inflight Promise 去重（组 1） |
| `src/core/textures.ts` | `createImageBitmap` 离线程解码 + 解码 Promise 去重 + abort 透传（组 2） |
| `src/core/store.ts` | AbortController 取消过期载入（组 3） |
| `src/components/AssetPanel.vue` | 面板非关键数据 idle 延迟（组 4） |
| `src/main.ts` | QA/性能钩子追加引用（组 5，非语义） |
| `src/core/engine.ts`（二阶段） | `warmupAsync()` 预热：批量 `initTexture` + `compileAsync`（L896–929，仅初始化/预热小节） |
| `src/core/store.ts`（二阶段） | 载入后 await 预热（L221–223） |
| `tools/qa-square.mjs`、`tools/qa-frames.mjs`（二阶段） | 默认追加 `?seed=1234`，支持 `--seed <n>` 覆盖 |
| `tools/perf/`（新增，未跟踪） | 测量 harness 与结果 JSON：`measure.mjs` / `cdp.mjs` / `summarize.mjs` / `report.mjs` / `phase.mjs` / `reuse.mjs` / `tex-dims.mjs` 及 `results/*.json` |

未修改：`src/core/quarksBridge.ts`、`src/core/curves.ts`、`src/vendor/**`、`src/**/*.glsl.ts`、`src/core/engine.ts` 推进逻辑、`effects/*.vfx.json`、`unity-api/*.json`。

## 6. 第二阶段：shader 预热 / 贴图批量上传 / harness 默认 seed（2026-11-27）

### 6.1 改动清单（file:line）

| 文件 | 位置 | 改动 |
|---|---|---|
| `src/core/engine.ts` | L896–929 | 新增 `warmupAsync()`：① 从纹理缓存收集全部贴图一次性 `renderer.initTexture` 上传 GPU；② `renderer.compileAsync(scene, camera)` 预编译 program；异常降级 `console.warn` 不阻断载入；`?nowarmup=1` 可跳过预热做对照。仅初始化/预热小节，不触碰粒子 update/seek |
| `src/core/store.ts` | L221–223 | `sync()` 后 `await engineRef?.warmupAsync()`，预热完成前保持 busy 加载态；abort 检查沿用既有控制器 |
| `tools/qa-square.mjs` | L7–12 | 默认 URL 追加 `?seed=1234`；支持 `--seed <n>` 覆盖；已带 seed 的 URL 不重复追加 |
| `tools/qa-frames.mjs` | L7–12 | 同上 |
| `tools/perf/measure.mjs` | L102、L127 | 支持 `PERF_EXTRA_QUERY` 追加对照查询（如 `&nowarmup=1`） |
| `tools/perf/phase.mjs` | L14–19、L41–46 | 补清单就绪轮询；预热阶段拆分 `uploadMs` / `compileMs` / `textures` 归因 |

### 6.2 大件 before/after 实测（`holy_buff_crystals_aoe`，同窗口背靠背 5 次中位数）

同机 5275、seed 1234；基线用 `?nowarmup=1`（同一套代码跳过预热），after 开预热，两轮背靠背跑以抵消机器漂移。

| 指标 | before 中位数 | after 中位数 | 比值 |
|---|---|---|---|
| loadedMs | 7998.5 ms | 7557.5 ms | 1.05×（−5.5%） |
| firstFrameMs | 8460.5 ms | 8065.8 ms | 1.05×（−4.7%） |

原始值：

- before loaded：7165.9 / 6279.3 / 8698.6 / 9266.6 / 7998.5；firstFrame：7710.1 / 6827.4 / 9259.3 / 10058.9 / 8460.5
- after loaded：7557.5 / 7292.3 / 7677.4 / 9435.9 / 6355.5；firstFrame：8065.8 / 7944.8 / 8296.2 / 10033.6 / 6422.9

分阶段归因（`phase.mjs` 单次观测，热缓存）：

| 阶段 | before（一阶段基准） | after（二阶段） |
|---|---|---|
| 贴图集中上传 upload | 散落在首帧逐张上传 | 197.7 ms / 35 张（另一观测 272.8 ms） |
| shader 预编译 compile | 首帧内懒编译 | 1923.3 ms（另一观测 1984.6 ms） |
| 首帧 frame（renderFrame + 两帧 rAF） | 2592.3 ms | 438.8 ms（另一观测 466.5 ms） |

### 6.3 各自收益与瓶颈落点

- **④b 贴图批量上传**：35 张缓存贴图集中 `initTexture`，上传阶段约 198–273ms；首帧不再逐张触发上传。批量上传未再叠加 `needsUpdate=true` 重复标记，避免二次上传。
- **④a shader 预编译**：`compileAsync` 把 program 编译从首帧交互路径前移；首帧阶段 frameMs 2592→439ms。但编译/驱动成本总量未减少，约 1.9s 前移到就绪路径。
- **为何总加载/首帧中位数仅约 −5%**：大件 281 系统 + 39 张大图的首帧瓶颈仍在渲染侧（shader 编译、GPU 上传、批次首帧）；预热只重排时机，不削减 GPU/驱动总工作量。测量窗口整机负载偏高（21 node / 16 chrome），两轮绝对值都被抬高，比值以同窗口背靠背对照为准。

### 6.4 未采纳 / 未做项

| 候选 | 结论 | 原因 |
|---|---|---|
| 贴图降采样派生资源 `textures-lite/` | 本轮仅验证思路，未落地 | 需生成独立派生资源并区分交互预览 / 抓图 QA 口径；按要求不改 `public/` 原图、不影响 QA 出图，留待资产侧管线 |
| mesh 解析迁 Worker | 不做 | 一阶段结论不变：mesh 输入 0.17MB / 5 bin，无 >16ms 主线程阻塞 |
| 预热改后台、不阻塞就绪态 | 未采用 | 要求"预热完成前不把首帧当已就绪"；后台并发编译会与首帧渲染争用 GPU，实测无净收益 |
| 离屏 1×1 预热帧 | 未采用 | `compileAsync(scene, camera)` 已覆盖场景 program；离屏帧额外触发一次渲染，收益不明确 |

### 6.5 二阶段验收门禁实测

| 门禁 | 结果 |
|---|---|
| `npx vue-tsc --noEmit` | exit 0 |
| `npm run build` | 220 modules；JS 1429.89 KB / gzip 395.89 KB |
| `node tools/qa-trace.mjs` | 一致 1712 / 派生 100 / **无出处 33**，`diffs=0` |
| `qa-seed-state` `character_speed_buff_loop` | **TOTAL system-frame diffs=0** |
| `qa-seed-state` `holy_buff_crystals_aoe` | **TOTAL system-frame diffs=0** |
| 跨进程 1024² 8 帧（默认 seed，不显式传参） | csb 8/8 `diffPx=0`；holy 8/8 `diffPx=0` |
| 跨进程 1024² 8 帧（显式 `--seed 1234`） | csb 8/8 `diffPx=0` |

### 6.6 达标判定

- **2× 提升**：未达标。大件 loaded / 首帧同窗口对照仅 1.05×。
- **首帧 <1.5s**：未达标。大件首帧 8065.8ms（高负载窗口）；安静窗口一阶段为 3925.5ms，仍 >1.5s。
- 预热确定收益：首帧交互阶段的 shader 编译与贴图上传被前移，frame 阶段 2592→439ms；总就绪时间未显著缩短。
