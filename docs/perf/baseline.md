# FastVFX 前端加载性能基准（baseline）

> 口径：所有数字来自 CDP + Performance API 实测；每个场景 5 次独立 headless Chrome 运行（独立 profile，避免页内缓存跨 run 污染），报告取 **中位数**，原始 5 值一并列出。测量脚本在 `tools/perf/`（`measure.mjs` 采集、`summarize.mjs`/`report.mjs` 汇总、`phase.mjs` 分阶段归因、`reuse.mjs` 缓存复用、`tex-dims.mjs` 离线贴图尺寸）。

## 1. 环境与测量窗口

| 项 | 值 |
|---|---|
| 主机 | Windows 本机，40.4GB 内存（测量时空闲 ~16–17GB） |
| 测量用 dev server | `http://127.0.0.1:5275`（本任务独占，`--strictPort`）；另一 vite 实例在 5273，未占用 5275 |
| 测量时刻 | 2026-11-27 10:11–10:40（CST）；基准与优化后同一时段、同一机器 |
| 并发负载 | 测量期间常驻 17–18 个 node、15–16 个 chrome 进程；整机 CPU ~12–15%。另一渲染语义线可能并行跑浏览器抓帧，无法完全隔离；本文件记录该并发背景。优化后首批 after 批次受并行抓帧扰动偏大，按要求在"安静窗口"（CPU ~12%、空闲内存 >16GB）重跑 5 次取中位数作为最终对比口径，见 `optimization.md` §2；大件 5 次原始值离散度见 §4 |
| 测量上下文 | **vite dev**（未开 gzip，模块源码逐文件传输）；生产 `vite build` 产物 gzip JS 395.4KB / 1428.6KB（220 modules）。dev 下的传输耗时高于生产，结论方向不变 |
| 浏览器 | headless=new，`--enable-unsafe-swiftshader`，1280×900（抓帧口径 1024²），seed=1234 |

### 1.1 选定的三个代表 preset

| 档位 | manifest id | 对象 | 粒子/模型 | 贴图 URL | 贴图磁盘字节 | 网格引用 | JSON 字节 |
|---|---|---|---|---|---|---|---|
| 大 | `holy_buff_crystals_aoe` | 281 | — | 39 | 14.86 MB | 90 | 9.22 MB（8,904 KB） |
| 中 | `arpg_arcane_projectile_orb_small` | 10 | — | 10 | 2.04 MB | 4 | 313 KB |
| 小 | `curse_de_buff_blue` | 5 | — | 3 | 1.87 MB | 1 | 31 KB |

验收另用：`character_speed_buff_loop`（双进程 seed-state）。

## 2. 整页首屏（进入编辑器默认内置 preset）

从 `navigationStart`（`performance.timeOrigin`）到首帧可见；资源时间线取 `performance.getEntriesByType('resource')`。

| 指标 | 5 次原始值 (ms) | 中位数 |
|---|---|---|
| 首帧 firstFrameMs | 5351.8 / 5599.9 / 5163.0 / 5070.0 / 5097.8 | **5163.0** |
| 引擎就绪 engineReadyMs | 4861.0 / 5065.1 / 4748.1 / 4600.2 / 4629.3 | 4748.1 |

- 首屏 JS 模块：186 个请求，dev 未压缩传输 6.27MB（`agg.js`）；其余为面板 `/api/*` 与 manifest。
- 长任务（>16ms）：16 个，最大 769.0ms，≥100ms 14 个。
- 说明：整页堆内存采样在该上下文 `performance.memory` 未返回有效值（记 0），preset 级堆内存见 §4。

## 3. Preset 载入分解（基准 before）

每个 preset：`loadedMs` = 发起载入到文档应用完成（fetch JSON → 预载贴图 → 同步系统）；`firstFrameMs` = 载入完成后显式 `renderFrame(0)` 并等两帧 rAF。

### 3.1 大件 `holy_buff_crystals_aoe`（281 系统）

| 指标 | 5 次原始值 | 中位数 |
|---|---|---|
| loadedMs | 5303.3 / 5149.0 / 4954.0 / 5039.4 / 5003.4 | **5039.4 ms** |
| firstFrameMs | 6137.3 / 5907.1 / 5755.4 / 5796.6 / 5784.5 | **5796.6 ms** |

资源聚合（中位数）：

| 类别 | 请求数 | 唯一 URL | 字节 | 耗时合计 durSum | 单条最大 |
|---|---|---|---|---|---|
| vfxJson | 1 | 1 | 8.79 MB | 1172.9 ms | 1172.9 ms |
| texture | 39 | 39 | 14.87 MB | 24973.5 ms（并行重叠） | 1656.3 ms |
| meshBin | 5 | 5 | 0.17 MB | 78.4 ms | 41.4 ms |
| manifest | 1 | 1 | 0.13 MB | 70.1 ms | 70.1 ms |

堆内存：载入后中位 227.5MB，峰值中位 209.3MB。长任务 20 个，最大 **3085.0ms**，≥100ms 14 个。

大件贴图 top（离线 IHDR 读取）：

| 磁盘 | 尺寸 | 文件 |
|---|---|---|
| 3595.1 KB | 4096×4096 | Smoke_loop_thingy_alpha2025-05-30.png |
| 1543.6 KB | 4096×4096 | AoE_Holy_Circle_Buff_Crystal_Fill2.png |
| 1328.5 KB | 1024×1024 | PearlyRainbowNoise.png |
| 1041.9 KB | 1024×1024 | CausticNoise.png |
| 1032.7 KB | 1024×1024 | RainbowMirrorNoise_HighRes.png |
| 1032.6 KB | 2048×2048 | Gradient_maker_Nova_fire_spiral.png |

≥2048 边长共 **13 张**，其中 2 张 4096²。单张 4096² RGBA 解码后裸位图 ≈ 64MB 内存，是大件堆内存 ~227MB 的主要来源。

### 3.2 中件 `arpg_arcane_projectile_orb_small`（10 系统）

| 指标 | 5 次原始值 | 中位数 |
|---|---|---|
| loadedMs | 1811.0 / 1948.7 / 1745.6 / 1931.3 / 1688.1 | **1811.0 ms** |
| firstFrameMs | 1966.4 / 2139.3 / 1904.0 / 2081.5 / 1837.2 | **1966.4 ms** |

资源：vfxJson 0.31MB / 1421.1ms；texture 10 张 2.04MB / 624.7ms；meshBin 2 个 0.09MB / 39.9ms。堆：峰值中位 31.1MB，载入后 31.2MB。长任务 20 个，最大 808.0ms。

### 3.3 小件 `curse_de_buff_blue`（5 系统）

| 指标 | 5 次原始值 | 中位数 |
|---|---|---|
| loadedMs | 1135.1 / 1072.7 / 1244.4 / 1391.9 / 1024.0 | **1135.1 ms** |
| firstFrameMs | 1214.8 / 1146.2 / 1319.9 / 1487.1 / 1111.5 | **1214.8 ms** |

资源：vfxJson 0.03MB / 881.2ms；texture 3 张 1.87MB / 273.2ms。堆：峰值中位 28.7MB，载入后 22.1MB。长任务 20 个，最大 885.0ms。

## 4. 大件分阶段归因（`phase.mjs`，单次观测）

复刻 `loadUnityPreset` 各阶段分别计时：

| 阶段 | before（ms） | 说明 |
|---|---|---|
| fetch JSON（arrayBuffer + JSON.parse） | 2181.1 | 9.22MB，dev 未压缩；离线 Node 同文件 parse 63.7ms、stringify 60.6ms |
| 预载贴图 preload | 2071.6 | 39 张并行 `new Image()` 加载 |
| 引擎同步 sync（建 quarks 系统/批次） | 1013.8 | 281 个系统逐个 buildQuarksSystem + 入批 |
| 首帧 frame（renderFrame + 两帧 rAF） | 2592.3 | 首渲染 shader 编译 + 贴图/缓冲 GPU 上传 + 批次首帧 |

大件 5.04s 载入 + 0.76s 首帧，瓶颈分布：首帧阶段最大（2.3–2.6s），其次 JSON 传输与贴图预载；主线程 3085ms 长任务落在"同步建系统 + 首渲染上传/编译"区间。

## 5. 瓶颈逐条核查（是/否 + 实测证据）

| # | 核查项 | 结论 | 证据 / 数字 |
|---|---|---|---|
| 1 | 贴图是否串行 `await` 逐张 | **否（已是并行）** | `store.ts` 原实现 `Promise.all(urls.slice(0,64).map(preloadImage))`；网络层 39 请求并行重叠（durSum 24.97s 为单条时长之和，非墙钟） |
| 2 | 是否重复请求同一贴图（同 URL 多次 vs 唯一） | **否（载入内无重复）** | 三档 texture `count == unique`：大 39/39、中 10/10、小 3/3；资源时间线无同 URL 二次条目 |
| 3 | 切回 preset 是否重复 fetch/decode | **部分：网络层复用，JSON 每次重新 fetch/parse** | 同页二次载入中件实测 187.5ms，无贴图/JSON 新请求（仅 1 个迟到的懒加载 meshBin）；但 `fetchUnityEffect` 原先无内存文档缓存，切回仍走一次 `no-store` 网络 + `JSON.parse` |
| 4 | 贴图是否 4096² 全尺寸解码 | **是** | 大件 2 张 4096²、13 张 ≥2048；4096² RGBA 解码裸位图 ≈64MB/张；堆载入后 227.5MB 与之吻合 |
| 5 | mesh 是否全量预加载 | **否（已是按层懒加载）** | meshBin 实际请求：大 5 / 中 2 / 小 0，远少于网格引用数 90 / 4 / 1；`getMesh` 后台拉取，`onMeshReady` 再重建 |
| 6 | JSON 是否整包解析且多次解析 | **单次 parse；另有一次深序列化** | `fetchUnityEffect` 仅 `r.json()` 一次；`restoreAutosave`/监听链路在文档替换后有一次 `JSON.stringify(plain)`（大件离线测 60.6ms）。未发现第二次 `JSON.parse` |
| 7 | 是否重复 `mergeTextures` / 重复 GPU 上传 | **否（纹理对象按 URL 缓存）** | `texCache` 按 key 缓存 `THREE.Texture`；`getTexture` 命中即复用；`mergeTextures` 每次载入调用一次。重复上传只发生在材质首次渲染时 |
| 8 | 主线程是否有 >16ms 长任务 | **是，且大件有秒级阻塞** | 大件长任务 20 个、最大 3085.0ms；中件最大 808.0ms；小件最大 885.0ms；整页最大 769.0ms。归因见 §4 |
| 9 | `unity-api/*.json` 运行时是否被请求 | **否（0 请求）** | 三档 preset 资源聚合 `unityApi` 类别均无条目；该目录为构建/参考数据，不参与运行时加载 |
| 10 | 面板非首屏数据是否阻塞首屏 | **是（基准现状）** | `AssetPanel.vue` 挂载即并发拉 `/api/unity/list`、`/api/unity/uploads`、`/api/models/list` 并 `initUnityLibrary()`，与首屏编译/首帧抢主线程与带宽 |

## 6. 基准侧遗留限制

- dev server 不压缩，JSON/贴图传输耗时高于生产；生产 gzip JS 395.4KB。
- 大件堆内存以 `performance.memory.usedJSHeapSize` 为准，浏览器标签页上限内有效；整页该采样在测试上下文未返回有效值。
- 跨进程逐像素 diff 的根因是 harness URL 未带 seed、RNG 回落原生随机（详见 `optimization.md` §4.2），非 GL 环境偏差、非加载改动引入；带 seed 后同进程重复渲染 diffPx=0、跨进程粒子状态哈希一致（seed-state TOTAL 0）。

## 7. 二阶段基准（shader 预热 / 贴图批量上传，`holy_buff_crystals_aoe`）

二阶段在一阶段交付代码之上继续。测量口径：同机 5275、seed 1234；基线与 after 背靠背各 5 次独立 headless 运行，基线通过 `?nowarmup=1` 跳过预热（同一套代码），以抵消机器漂移。

| 指标 | before（nowarmup）中位数 | after（预热开启）中位数 |
|---|---|---|
| loadedMs | 7998.5 ms | 7557.5 ms |
| firstFrameMs | 8460.5 ms | 8065.8 ms |

原始值：

- before loaded：7165.9 / 6279.3 / 8698.6 / 9266.6 / 7998.5；firstFrame：7710.1 / 6827.4 / 9259.3 / 10058.9 / 8460.5
- after loaded：7557.5 / 7292.3 / 7677.4 / 9435.9 / 6355.5；firstFrame：8065.8 / 7944.8 / 8296.2 / 10033.6 / 6422.9

分阶段归因（`phase.mjs` 单次观测，热缓存）：贴图集中上传 197.7ms / 35 张；shader 预编译 1923.3ms；首帧 frame 438.8ms（一阶段基准 frame 2592.3ms）。

> 本测量窗口整机负载偏高（21 node / 16 chrome），两轮绝对值均被抬高；比值以同窗口背靠背对照为准。改动明细与未采纳项见 `optimization.md` §6。
