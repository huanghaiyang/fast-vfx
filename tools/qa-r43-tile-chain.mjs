// 缺口 23 取证探针（纯静态 / 只读 / 不启动浏览器、不连 CDP、不抓帧）。
// 目的：模拟 three.js WebGLProgram 的 #include 展开 + define 条件编译，
// dump 最终 vertex / fragment shader 里 tile 变换 -> 主体贴图采样 UV 的完整链，
// 判断 UV_TILE / tileCount / uvTile 齐备时 tileTransform 是否真的作用到 texture2D(map, ...)。
//
// 用法：node tools/qa-r43-tile-chain.mjs
import fs from 'node:fs';

const ROOT = 'd:/sgames/fast-vfx';
const CHUNKS = ROOT + '/src/vendor/quarks/three/shaders/chunks';
const SHADERS = ROOT + '/src/vendor/quarks/three/shaders';
const THREE_CHUNKS = ROOT + '/node_modules/three/src/renderers/shaders/ShaderChunk';

// 提取 `export default /* glsl */ \`...\`` 里的模板字符串内容
function glsl(file) {
  const s = fs.readFileSync(file, 'utf8');
  const a = s.indexOf('`');
  const b = s.lastIndexOf('`');
  if (a < 0 || b <= a) return '';
  return s.slice(a + 1, b);
}

// ---- 自定义 chunk（按 register-shader-chunks.ts 注册名） ----
const custom = [
  'soft_fragment', 'soft_pars_fragment', 'soft_pars_vertex', 'soft_vertex',
  'uberfx_pars_fragment',
  'tile_fragment', 'tile_pars_fragment', 'tile_pars_vertex', 'tile_vertex',
];
// ---- three r187 标准 chunk（particle_vert/frag 里 include 到的） ----
const three = [
  'common', 'color_pars_vertex', 'color_pars_fragment', 'map_pars_fragment',
  'logdepthbuf_pars_vertex', 'logdepthbuf_vertex', 'logdepthbuf_pars_fragment', 'logdepthbuf_fragment',
  'clipping_planes_pars_vertex', 'clipping_planes_vertex',
  'clipping_planes_pars_fragment', 'clipping_planes_fragment',
  'alphatest_pars_fragment', 'alphatest_fragment', 'tonemapping_fragment',
  'uv_pars_vertex', 'uv_pars_fragment', 'uv_vertex', 'map_fragment',
];

const chunk = {};
const missing = [];
for (const n of custom) {
  const f = `${CHUNKS}/${n}.glsl.ts`;
  if (fs.existsSync(f)) chunk[n] = glsl(f); else missing.push(f);
}
for (const n of three) {
  const f = `${THREE_CHUNKS}/${n}.glsl.js`;
  if (fs.existsSync(f)) chunk[n] = glsl(f); else missing.push(f);
}
if (missing.length) console.log('[WARN] 缺失 chunk:', missing.join(', '));

function expand(src, seen = new Set()) {
  return src.replace(/^[ \t]*#include\s*<([^>]+)>[ \t]*$/gm, (_all, name) => {
    if (!(name in chunk)) return `/* !! MISSING CHUNK <${name}> !! */`;
    if (seen.has(name)) return `/* !! CYCLE <${name}> !! */`;
    const origin = `/* >>> begin ${name} */\n`;
    const end = `\n/* <<< end ${name} */`;
    return origin + expand(chunk[name], new Set([...seen, name])) + end;
  });
}

// 简易 GLSL 条件编译求值（只处理 defined()/&&/||/!）
function evalCond(expr, defs) {
  let e = expr.replace(/defined\s*\(\s*(\w+)\s*\)/g, (_a, x) => (defs.has(x) ? '1' : '0'));
  e = e.replace(/defined\s+(\w+)/g, (_a, x) => (defs.has(x) ? '1' : '0'));
  e = e.replace(/\b([A-Za-z_]\w*)\b/g, (m) => (/^(?:0|1)$/.test(m) ? m : (defs.has(m) ? '1' : '0')));
  e = e.replace(/&&/g, '&').replace(/\|\|/g, '|').replace(/!/g, '!');
  try { return !!Function(`"use strict";return (${e})`)(); } catch { return false; }
}

// 条件编译：不生效的行用 // 注释掉（保留行号，方便对照）
function preprocess(src, defs) {
  const out = [];
  const stack = [];
  let active = true;
  for (const line of src.split('\n')) {
    const t = line.trim();
    let m;
    if ((m = t.match(/^#ifdef\s+(\w+)/))) {
      const c = active && defs.has(m[1]);
      stack.push({ parent: active, taken: c }); active = c; out.push(`// [cond ${c ? 'ON ' : 'OFF'}] ${line}`); continue;
    }
    if ((m = t.match(/^#ifndef\s+(\w+)/))) {
      const c = active && !defs.has(m[1]);
      stack.push({ parent: active, taken: c }); active = c; out.push(`// [cond ${c ? 'ON ' : 'OFF'}] ${line}`); continue;
    }
    if ((m = t.match(/^#if\s+(.+)$/))) {
      const c = active && evalCond(m[1], defs);
      stack.push({ parent: active, taken: c }); active = c; out.push(`// [cond ${c ? 'ON ' : 'OFF'}] ${line}`); continue;
    }
    if ((m = t.match(/^#elif\s+(.+)$/))) {
      const top = stack[stack.length - 1];
      const c = top.parent && !top.taken && evalCond(m[1], defs);
      top.taken = top.taken || c; active = c; out.push(`// [cond ${c ? 'ON ' : 'OFF'}] ${line}`); continue;
    }
    if (t === '#else') {
      const top = stack[stack.length - 1];
      const c = top.parent && !top.taken;
      top.taken = true; active = c; out.push(`// [cond ${c ? 'ON ' : 'OFF'}] ${line}`); continue;
    }
    if (t === '#endif') {
      const top = stack.pop(); active = top.parent; out.push(`// [endif]      ${line}`); continue;
    }
    out.push((active ? '' : '// ') + line);
  }
  return out.join('\n');
}

// rpw idx8 flipbook 层的 define 集合（来自 tmp-r42/tile-probe.txt k=8）
const BASE = [
  'USE_UV', 'USE_MAP', 'MAP_UV', 'UBERFX', 'UBERFX_CHANNEL',
  'UBERFX_NO_FEATHER', 'UBERFX_DISTORT', 'UBERFX_DISSOLVE', 'USE_COLOR_ALPHA', 'USE_COLOR',
];
// 四个必须同时成立的场景：
//   A 默认新修复，UV_TILE 生效（rpw 3×3 图集）
//   B UV_TILE 未进编译后的 program —— r42 根因复现，修复后仍必须裁切（本探针的核心断言）
//   C ?legacyTileAtlas=1 命中 —— 必须退回整张图集（单位阵）
//   D 普通非图集层 / Trail —— 无 UV_TILE / 无 USE_MAP，chain 仍自洽且逐像素不变
const SCENARIOS = [
  { tag: 'A 新修复 / UV_TILE 生效（rpw idx8 3×3 图集，默认）', defs: new Set([...BASE, 'UV_TILE']), hasMap: true },
  { tag: 'B 新修复 / UV_TILE 未进 program（r42 根因，仍应裁切）', defs: new Set(BASE), hasMap: true },
  { tag: 'C legacy ?legacyTileAtlas=1（应恢复整张图集 = 单位阵）', defs: new Set([...BASE, 'UV_TILE', 'LEGACY_TILE_ATLAS']), hasMap: true, legacy: true },
  { tag: 'D 普通非图集层 / Trail（无 UV_TILE / 无 USE_MAP，逐像素不变）', defs: new Set(['USE_UV', 'USE_COLOR_ALPHA']), hasMap: false },
];

const vertRaw = glsl(`${SHADERS}/particle_vert.glsl.ts`);
const fragRaw = glsl(`${SHADERS}/particle_frag.glsl.ts`);

// 取「预处理后仍生效」的行（被条件编译注释掉的以 // 开头，一律过滤）
function activeLines(raw, defs) {
  return preprocess(expand(raw), defs).split('\n')
    .filter((l) => !/^(\/\/|\/\*|\s*$)/.test(l))
    .map((l) => l.trim());
}
const has = (lines, re) => lines.some((l) => re.test(l));

function report(s) {
  const vert = activeLines(vertRaw, s.defs);
  const frag = activeLines(fragRaw, s.defs);
  console.log(`\n================ ${s.tag} ================`);
  const checks = [
    ['vertex: tileTransform 恒 = makeTileTransform(floor(uvTile))，不再受 UV_TILE 门控',
      has(vert, /mat3 tileTransform = makeTileTransform\(floor\(uvTile\)\)/)],
    ['vertex: 旧 #else fallback makeTileTransform(0.0) 已彻底消失',
      !has(vert, /makeTileTransform\(0\.0\)/)],
    ['vertex: vUv = tileTransform * uv 生效（主体采样所依赖的 varying）',
      has(vert, /vUv = \(tileTransform \*\s*vec3\( uv, 1 \)\)/)],
  ];
  if (s.legacy) {
    checks.push(['legacy: makeTileTransform 直接返回单位阵，裁切公式被 #else 摘除',
      has(vert, /return mat3\(1\.0, 0\.0, 0\.0, 0\.0, 1\.0, 0\.0, 0\.0, 0\.0, 1\.0\)/) &&
      !has(vert, /col \/ tc\.x, row \/ tc\.y, 1\.0\)/)]);
  } else {
    checks.push(['vertex: uniform 驱动的裁切公式 1/tc.x、1/tc.y + col/row 生效',
      has(vert, /col \/ tc\.x, row \/ tc\.y, 1\.0\)/)]);
  }
  if (s.hasMap) {
    checks.push(['fragment: 主体 mapUv = vUv（裁切后的唯一采样 UV）',
      has(frag, /vec2 mapUv = vUv/)]);
    checks.push(['fragment: 主体 texture2D(map, mapUv) 生效',
      has(frag, /texelColor = texture2D\( map, mapUv \)/)]);
    checks.push(['fragment: feather 改用 vRawUv，不再读 tileCount（避免与 particle_frag 门控声明冲突）',
      !has(frag, /fract\( vUv \* vec2\( tileCount/) && !has(frag, /cellUv/)]);
  }
  let pass = true;
  for (const [name, ok] of checks) {
    console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`);
    if (!ok) pass = false;
  }
  console.log('  -- 生效的 tile / UV / 采样行 --');
  for (const [stage, lines] of [['V', vert], ['F', frag]]) {
    lines.filter((l) => /vUv|vMapUv|vRawUv|tileTransform|makeTileTransform|uvTile|tileCount|texture2D\s*\(\s*map|mapUv|MAP_UV|return mat3/.test(l))
      .forEach((l) => console.log(`    ${stage} | ${l}`));
  }
  return pass;
}

let allPass = true;
for (const s of SCENARIOS) if (!report(s)) allPass = false;

// 数值模拟：把 shader 里的 makeTileTransform 用 JS 复刻，证明 (1,1)/(3,3)/(4,1)/(1,1 legacy)
// 下 vUv 的落点，尤其验证「单轴图集不被误判为单位阵」的 && 修正。
console.log('\n================ makeTileTransform 数值模拟（uv 取四角验证） =================');
function simTile(tc, idx, legacy) {
  if (legacy) return { kind: 'identity(legacy)', m: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  const x = Math.max(1, tc[0]), y = Math.max(1, tc[1]);   // max(tileCount, vec2(1.0))
  if (x <= 1 && y <= 1) return { kind: 'identity(tc<=1)', m: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  const col = idx % x;
  const row = y - Math.floor(idx / x) - 1;
  return { kind: 'cropped', sx: 1 / x, sy: 1 / y, ox: col / x, oy: row / y };
}
const simCases = [
  ['非图集 embers/vortex/blood_cross_explosions: tc=(1,1)', [1, 1], 0, false, 'identity'],
  ['Trail 未装配 uniform: tc=(0,0)', [0, 0], 0, false, 'identity'],
  ['rpw 3×3 第 8 帧: tc=(3,3), idx=8', [3, 3], 8, false, 'cropped'],
  ['单轴图集 4×1 第 2 帧: tc=(4,1), idx=2', [4, 1], 2, false, 'cropped'],
  ['单轴图集 1×4 第 3 帧: tc=(1,4), idx=3', [1, 4], 3, false, 'cropped'],
  ['legacy 命中: tc=(1,1), 强制单位阵', [1, 1], 8, true, 'identity'],
];
for (const [name, tc, idx, legacy, want] of simCases) {
  const r = simTile(tc, idx, legacy);
  const ok = r.kind.startsWith(want);
  const detail = r.kind === 'cropped'
    ? `vUv = (uv.x+${r.ox.toFixed(3)}·${tc[0]})/${tc[0]} → 单格 [${r.ox.toFixed(3)}..${(r.ox + r.sx).toFixed(3)}] × [${r.oy.toFixed(3)}..${(r.oy + r.sy).toFixed(3)}]`
    : 'vUv = uv（整张贴图 / 整张图集，逐像素不变）';
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name} → ${r.kind}；${detail}`);
  if (!ok) allPass = false;
}

console.log(`\n================ 断言汇总：${allPass ? 'ALL PASS' : 'HAS FAIL'} ================`);
process.exitCode = allPass ? 0 : 1;
