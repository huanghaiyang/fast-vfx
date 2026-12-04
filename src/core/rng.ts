/**
 * 可复现随机源（按系统分流的专属 PRNG）。
 *
 * 旧方案是全局猴子补丁 Math.random：three.js 自身的 UUID/内部逻辑也会消耗同一序列，
 * 且异步网格/贴图加载会改变系统 build 顺序，导致同 seed 序列错位、跨进程不可复现。
 *
 * 新方案：
 *  - `?seed=<n>` 安装全局种子；不传 seed 时 `rnd()` 回落原生 Math.random，分布不变。
 *  - 每个粒子系统在构建入口调用 `setStream(key)`（key = doc.name / goPath 的 hash），
 *    拿到自己独立的 mulberry32 流；系统构建顺序、异步资源到达顺序都不影响各自序列。
 *  - 粒子语义相关的随机点（emitter / 初速 / 初旋 / 颜色槽 / burst 概率 / 区间槽）
 *    全部调 `rnd()`；three.js 自身的随机（UUID 等）不经过这里。
 */

const nativeRandom: () => number = Math.random.bind(Math)

let activeSeed: number | null = null
const streams = new Map<string, () => number>()
let currentKey: string | null = null

/** mulberry32：32 位确定性 PRNG，输出 [0, 1)，与 Math.random 同值域。 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** FNV-1a 32 位字符串 hash。 */
export function hashString(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * 安装/卸载全局种子。
 * @param seed 有限数字 → 安装 seeded PRNG；null/undefined/NaN → 恢复原生随机。
 * @returns 当前生效的 seed（未安装时为 null）。
 */
export function installSeededRandom(seed: number | null | undefined): number | null {
  streams.clear()
  currentKey = null
  if (seed == null || !Number.isFinite(seed)) {
    activeSeed = null
    return null
  }
  activeSeed = Math.floor(seed) >>> 0
  return activeSeed
}

/** 当前生效的 seed（原生随机时为 null）。 */
export function currentSeed(): number | null {
  return activeSeed
}

/**
 * 安装/复位指定系统的独立流到【初始位置】。只在两处调用：
 *  1) 系统构建入口：初始化该系统的流（构建期间消费随机）；
 *  2) 语义等价于重建的场景。
 * 每次调用都会把流重置回序列开头，因此 **不能** 在逐帧模拟里调用，
 * 否则每帧的 spawn 都会从同一批随机数取起，逐粒子区间值退化成少数几个
 * 固定值（r45 缺口 27：startLife 只剩 1.70/1.98，均值 1.825 而非 1.5）。
 * 逐帧切换请用 `switchStream`。
 */
export function setStream(key: string): void {
  currentKey = key
  if (activeSeed == null) return
  streams.set(key, mulberry32((activeSeed ^ hashString(key)) >>> 0))
}

/**
 * 逐帧切换当前系统流【但不重置】：只把 currentKey 指向该系统的流，
 * 让随机序列跨帧连续推进。流不存在时按 seed 初始化一次（等效首次构建）。
 * 这是 `stepQuarks` 每帧循环该用的入口；重放起点由 `restart` 的
 * `resetStream(streamKey)` 统一复位，保证同 seed / 同时间轴逐帧一致。
 */
export function switchStream(key: string): void {
  currentKey = key
  if (activeSeed == null) return
  if (!streams.has(key)) {
    streams.set(key, mulberry32((activeSeed ^ hashString(key)) >>> 0))
  }
}

/** 把指定系统的流重置回初始位置（restart/seek 重放时序列自洽）。 */
export function resetStream(key: string): void {
  if (activeSeed == null) return
  streams.set(key, mulberry32((activeSeed ^ hashString(key)) >>> 0))
}

/** 取当前系统流的下一个随机数；未装种子时回落原生 Math.random。 */
export function rnd(): number {
  if (activeSeed != null && currentKey) {
    const stream = streams.get(currentKey)
    if (stream) return stream()
  }
  return nativeRandom()
}

/**
 * 把全局种子与系统 key 合成一个 32 位初值，供不走流机制的自建 RNG（如自研后端
 * 的 xorshift）使用；未装种子时返回 null（调用方保持原生随机）。
 */
export function combinedSeed(key: string): number | null {
  if (activeSeed == null) return null
  return (activeSeed ^ hashString(key)) >>> 0
}
