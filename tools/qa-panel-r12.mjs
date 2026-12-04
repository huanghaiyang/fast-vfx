// R11 面板关键帧表验收：载入 Unity 预设，浏览器内按契约把 api rich 字段构造成临时 tracks fixture
// （不落 effects 文件），逐层展开分组，统计轨道表 / 缺失红字 / 关闭灰显 / 异常数并截图。
// 用法: node tools/qa-panel-r11.mjs [url]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const URL = process.argv[2] || 'http://127.0.0.1:5275/'
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 浏览器内构造 tracks fixture（契约见 docs/unity-probe/panel-curves.md）
const BUILDER = `
function anim(c) {
  if (!c) return null
  const keys = (c.keys || []).map((k) => ({ t: k.t, v: k.v, inT: k.inT, outT: k.outT, inW: k.inW, outW: k.outW }))
  return { length: c.length ?? keys.length, preWrap: c.preWrap ?? 0, postWrap: c.postWrap ?? 0, keys }
}
function grad(g) {
  if (!g) return null
  return { colorKeys: g.colorKeys || [], alphaKeys: g.alphaKeys || [], mode: g.mode || '', colorSpace: g.colorSpace || '' }
}
function consts(c) {
  if (!c) return null
  if (c.constant != null || c.constantMin != null || c.constantMax != null) {
    return { constant: c.constant ?? null, constantMin: c.constantMin ?? null, constantMax: c.constantMax ?? null }
  }
  return null
}
function mk(o) { return Object.assign({ source: 'api' }, o) }
// MinMaxCurve 通道 → minmax/constant/random 轨道
function minmaxEntry(key, label, module, apiName, ch, enabled) {
  if (!ch) return null
  const hasCurve = !!(ch.maxCurve || ch.minCurve || (ch.keys && ch.keys.length))
  const kind = hasCurve ? 'minmax' : (ch.modeName === 'RandomTwoConstants' || ch.modeName === 'TwoConstants' ? 'random' : 'constant')
  return mk({
    key, label, module, enabled: enabled !== false, api: apiName,
    mode: ch.modeName || 'Constant', kind, multiplier: ch.curveMultiplier ?? ch.mult ?? 1,
    min: anim(ch.minCurve), max: anim(ch.maxCurve), constants: consts(ch)
  })
}
// MinMaxGradient 通道 → gradient 轨道
function gradEntry(key, label, module, apiName, ch, enabled) {
  if (!ch) return null
  const kind = (ch.gradient || ch.gradientMin || ch.gradientMax) ? 'gradient' : 'constant'
  return mk({
    key, label, module, enabled: enabled !== false, api: apiName,
    mode: ch.modeName || 'Gradient', kind, multiplier: 1,
    gradient: grad(ch.gradient), gradientMin: grad(ch.gradientMin), gradientMax: grad(ch.gradientMax),
    constants: consts(ch)
  })
}
function buildTracks(sys) {
  const me = sys.moduleEnabled || {}
  const out = []
  const push = (e) => { if (e) out.push(e) }
  // Size
  push(minmaxEntry('sizeOL', 'Size over Lifetime', 'Size Over Lifetime', 'size.sizeOL', sys.sizeOL, me.sizeOverLifetime))
  push(minmaxEntry('startSize', 'Start Size', 'Start', 'startSize', sys.size, true))
  if (sys.sizeX) push(minmaxEntry('startSize.x', 'Start Size X', 'Start', 'startSize.x', sys.sizeX, true))
  if (sys.sizeY) push(minmaxEntry('startSize.y', 'Start Size Y', 'Start', 'startSize.y', sys.sizeY, true))
  if (sys.sizeZ) push(minmaxEntry('startSize.z', 'Start Size Z', 'Start', 'startSize.z', sys.sizeZ, true))
  // Color
  push(gradEntry('colorOL', 'Color over Lifetime', 'Color Over Lifetime', 'color.gradient', sys.colorOL, me.colorOverLifetime))
  push(gradEntry('startColor', 'Start Color', 'Start', 'startColor', sys.startColor, true))
  // Rotation
  push(minmaxEntry('rotOL', 'Rotation over Lifetime', 'Rotation Over Lifetime', 'rotation.z', sys.rotOL, me.rotationOverLifetime))
  const ro = sys.rotationOL || {}
  for (const ax of ['x', 'y', 'z']) {
    if (ro[ax]) push(minmaxEntry('rotationOL.' + ax, 'Rotation over Lifetime ' + ax.toUpperCase(), 'Rotation Over Lifetime', 'rotation.' + ax, ro[ax], me.rotationOverLifetime))
  }
  // Velocity
  const v = sys.velocityOL || {}
  const velCols = [
    ['velocityOL.x', 'Velocity Linear X', 'x'], ['velocityOL.y', 'Velocity Linear Y', 'y'], ['velocityOL.z', 'Velocity Linear Z', 'z'],
    ['velocityOL.orbitalX', 'Velocity Orbital X', 'orbitalX'], ['velocityOL.orbitalY', 'Velocity Orbital Y', 'orbitalY'], ['velocityOL.orbitalZ', 'Velocity Orbital Z', 'orbitalZ'],
    ['velocityOL.orbitalOffsetX', 'Velocity Orbital Offset X', 'orbitalOffsetX'], ['velocityOL.orbitalOffsetY', 'Velocity Orbital Offset Y', 'orbitalOffsetY'], ['velocityOL.orbitalOffsetZ', 'Velocity Orbital Offset Z', 'orbitalOffsetZ'],
    ['velocityOL.radial', 'Velocity Radial', 'radial'], ['velocityOL.speedModifier', 'Velocity Speed Modifier', 'speedModifier']
  ]
  for (const [key, label, col] of velCols) {
    push(minmaxEntry(key, label, 'Velocity Over Lifetime', 'velocity.' + col, v[col], me.velocityOverLifetime))
  }
  // Force / Limit Velocity
  const f = sys.forceOL || {}
  for (const ax of ['x', 'y', 'z']) {
    if (f[ax]) push(minmaxEntry('forceOL.' + ax, 'Force over Lifetime ' + ax.toUpperCase(), 'Force Over Lifetime', 'force.' + ax, f[ax], me.forceOverLifetime))
  }
  if (sys.limitVelocityOL) push(minmaxEntry('limitVelocityOL', 'Limit Velocity over Lifetime', 'Limit Velocity Over Lifetime', 'limitVelocity', sys.limitVelocityOL, me.limitVelocityOverLifetime))
  // Emission
  push(minmaxEntry('rateOverTime', 'Rate over Time', 'Emission', 'rateOverTime', sys.rateOverTime, me.emission))
  push(minmaxEntry('rateOverDistance', 'Rate over Distance', 'Emission', 'rateOverDistance', sys.rateOverDistance, me.emission))
  push(minmaxEntry('lifetime', 'Lifetime', 'Start', 'lifetime', sys.lifetime, true))
  push(minmaxEntry('startSpeed', 'Start Speed', 'Start', 'startSpeed', sys.startSpeed, true))
  if (sys.gravity != null) out.push(mk({ key: 'gravity', label: 'Gravity', module: 'Start', api: 'gravity', mode: 'Constant', kind: 'constant', enabled: true, multiplier: 1, constants: { constant: sys.gravity, constantMin: null, constantMax: null } }))
  // Renderer / Trails / TAS
  const tas = sys.textureSheetAnimation || {}
  if (tas.frameOverTime) push(minmaxEntry('tas.frameOverTime', 'Frame over Time', 'Texture Sheet Animation', 'textureSheetAnimation.frameOverTime', tas.frameOverTime, me.textureSheetAnimation))
  const tr = sys.trails || {}
  if (tr.widthOverTrail) push(minmaxEntry('trails.widthOverTrail', 'Width over Trail', 'Trails', 'trails.widthOverTrail', tr.widthOverTrail, me.trails))
  if (tr.lifetime) push(minmaxEntry('trails.lifetime', 'Trail Lifetime', 'Trails', 'trails.lifetime', tr.lifetime, me.trails))
  if (tr.colorOverTrail) push(gradEntry('trails.colorOverTrail', 'Color over Trail', 'Trails', 'trails.colorOverTrail', tr.colorOverTrail, me.trails))
  // Noise / BySpeed（汇总核对用）
  if (sys.noise?.strength) push(minmaxEntry('noise.strength', 'Noise Strength', 'Noise', 'noise.strength', sys.noise.strength, me.noise))
  if (sys.colorBySpeed?.gradient) push(gradEntry('colorBySpeed', 'Color by Speed', 'Color By Speed', 'colorBySpeed', sys.colorBySpeed, me.colorBySpeed))
  if (sys.sizeBySpeed) push(minmaxEntry('sizeBySpeed', 'Size by Speed', 'Size By Speed', 'sizeBySpeed', sys.sizeBySpeed, me.sizeBySpeed))
  if (sys.rotationBySpeed) push(minmaxEntry('rotationBySpeed', 'Rotation by Speed', 'Rotation By Speed', 'rotationBySpeed', sys.rotationBySpeed, me.rotationBySpeed))
  return out
}
const norm = (n) => String(n || '').replace(/^\\s*\\d+\\)\\s*/, '').replace(/\\s+/g, '').toLowerCase()
async function inject(apiFile) {
  let api = null
  try { const res = await fetch(apiFile); if (res.ok) api = await res.json() } catch { api = null }
  const { S } = window.__fastvfx_store
  const byName = new Map((api.systems || []).map((s) => [s.name, s]))
  const byNorm = new Map()
  for (const s of api.systems || []) byNorm.set(norm(s.name), s)
  let attached = 0, fallback = 0
  for (const o of S.doc.objects) {
    // 数据线已落 tracks 的对象保持真实数据；仅旧对象用 api rich 字段构造临时 fixture 兜底
    if (Array.isArray(o.tracks) && o.tracks.length) { attached++; continue }
    const sys = byName.get(o.name) || byNorm.get(norm(o.name))
    o.tracks = sys ? buildTracks(sys) : []
    if (sys) fallback++
  }
  return { objects: S.doc.objects.length, attached, fallback }
}
`

async function main() {
  const PORT = 9300 + Math.floor(Math.random() * 150)
  const profile = path.join(process.env.TEMP || '.', 'fvx_r11_' + Date.now())
  const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
    '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1600,1000', URL], { stdio: 'ignore' })
  let page
  for (let i = 0; i < 40 && !page; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl)
    } catch {}
    if (!page) await sleep(500)
  }
  if (!page) { console.error('chrome 未就绪'); process.exit(1) }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id)
      pending.delete(m.id)
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
    }
  }
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej })
    ws.send(JSON.stringify({ id: mid, method, params }))
  })
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails).slice(0, 400) }
    return r.result?.value
  }
  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 12000, deviceScaleFactor: 1, mobile: false })
  const fitHeight = async () => {
    const h = await evalJs(`Math.min((document.querySelector('.panel-body')?.scrollHeight || 2000) + 180, 16000)`)
    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: h, deviceScaleFactor: 1, mobile: false })
    await sleep(120)
  }
  for (let i = 0; i < 40 && !await evalJs('!!window.__fastvfx_store'); i++) await sleep(500)
  await sleep(1000)

  await evalJs(`(() => { window.__errs=[]; window.addEventListener('error',e=>window.__errs.push({m:String(e.message), s:e.error&&e.error.stack})); window.addEventListener('unhandledrejection',e=>window.__errs.push({m:'rej:'+String(e.reason), s:e.reason&&e.reason.stack})); const oe=console.error; console.error=(...a)=>{ const m=a.map(String).join(' '); if(!m.startsWith('THREE.')) window.__errs.push(m); oe(...a)}; return 1 })()`)

  const presets = [
    { id: 'character_speed_buff_loop', api: 'unity-presets/unity-api/1_character_speed_buff_loop.json', prefix: 'cmp-csb-r11-curves' },
    { id: 'simple_flames', api: 'unity-presets/unity-api/simple_flames.json', prefix: 'cmp-r12-panel-simple_flames' },
    { id: 'arpg_arcane_radial_projectiles', api: 'unity-presets/unity-api/arpg_arcane_radial_projectiles.json', prefix: 'cmp-r12-panel-arpg_arcane_radial_projectiles', trails: true }
  ]

  const report = []
  for (const preset of presets) {
    await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset.id)}); return 1 })()`)
    await sleep(1500)
    const inj = await evalJs(`(async()=>{ ${BUILDER} return inject(${JSON.stringify(preset.api)}); })()`)
    console.log(`[${preset.id}] inject=`, JSON.stringify(inj))

    const objCount = await evalJs('window.__fastvfx_store.S.doc.objects.length')

    // 主预设：逐层 11 层
    if (preset.id === 'character_speed_buff_loop') {
      for (let i = 0; i < objCount; i++) {
        await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.selectedId=S.doc.objects[${i}].id; S.version++; return 1 })()`)
        await sleep(180)
        await evalJs(`(()=>{ document.querySelectorAll('.panel-body .sec.collapsed header').forEach(h=>h.click()); return 1 })()`)
        await sleep(160)
        const stats = await evalJs(`(()=>{
          const objs=window.__fastvfx_store.S.doc.objects
          const o=objs[${i}]
          const tr=o.tracks||[]
          const two=tr.filter(t=>t.min&&t.max&&t.min.keys&&t.max.keys).length
          const miss=tr.filter(t=>t.source==='export-missing').length
          let keys=0,nonzeroW=0
          for(const t of tr) for(const cur of [t.min,t.max]) for(const k of cur?.keys||[]){keys++; if(Number(k.inW)||Number(k.outW)) nonzeroW++}
          const oldLabels=['colorOL · c','rotOL（rad/s','sizeOL 曲线'].some(x=>document.body.innerText.includes(x))
          const secs=[...document.querySelectorAll('.sec')]
          const secBlocks=(title)=>{const s=secs.find(x=>x.querySelector('.title')?.innerText===title); return s?s.querySelectorAll('.track-block').length:0}
          const trailsSec=secs.find(x=>x.querySelector('.title')?.innerText==='Trails')
          return {
            name: o.name, tracks: tr.length, missing: miss, twoCurvePairs: two, keys, nonzeroW,
            blocks: document.querySelectorAll('.track-block').length,
            forceBlocks: secBlocks('Force'),
            limitBlocks: secBlocks('Limit Velocity'),
            tasBlocks: secBlocks('Texture Sheet Animation'),
            trailsBlocks: secBlocks('Trails'),
            trailRawRows: trailsSec?trailsSec.querySelectorAll('.trail-row').length:0,
            trailOverflow: trailsSec?[...trailsSec.querySelectorAll('.trail-row')].filter(r=>r.scrollWidth>r.clientWidth+1).length:0,
            trailsPending: trailsSec?trailsSec.innerText.includes('待数据落地'):false,
            off: document.querySelectorAll('.track-block .badge.off').length,
            missingBadge: document.querySelectorAll('.track-block .src-missing').length,
            missingNotes: document.querySelectorAll('.missing-note').length,
            kfTables: document.querySelectorAll('.kf-table').length,
            kfRows: [...document.querySelectorAll('.kf-table tbody tr')].length,
            gradTables: document.querySelectorAll('.grad-table').length,
            colorConstTables: document.querySelectorAll('.color-const').length,
            swatches: document.querySelectorAll('.swatch').length,
            summaryRows: document.querySelectorAll('.summary-row').length,
            summaryBadge: [...document.querySelectorAll('.sec')].find(s=>s.querySelector('.title')?.innerText==='曲线轨道（全部）')?.querySelector('.badge.ro')?.innerText || '',
            oldSummaryVisible: oldLabels,
            errs: window.__errs.length
          }
        })()`)
        report.push({ preset: preset.id, layer: i, ...stats })
        console.log(`  layer ${i} ${stats.name}: tracks=${stats.tracks} blocks=${stats.blocks} force=${stats.forceBlocks} limit=${stats.limitBlocks} tas=${stats.tasBlocks} trails=${stats.trailsBlocks} trailRows=${stats.trailRawRows} overflow=${stats.trailOverflow} pending=${stats.trailsPending} off=${stats.off} missing=${stats.missingBadge} pairs=${stats.twoCurvePairs} kf=${stats.kfTables} rows=${stats.kfRows} grad=${stats.gradTables} colorConst=${stats.colorConstTables} oldSum=${stats.oldSummaryVisible} badge=${stats.summaryBadge} errs=${stats.errs}`)

        await evalJs(`(()=>{ const pb=document.querySelector('.panel-body'); if(pb)pb.scrollTop=0; return 1 })()`)
        await fitHeight()
        const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
        const out = path.resolve(`docs/${preset.prefix}-${i}-${String(stats.name).replace(/[^\w]+/g, '_').slice(0, 40)}.png`)
        fs.mkdirSync(path.dirname(out), { recursive: true })
        fs.writeFileSync(out, Buffer.from(shot.data, 'base64'))
        console.log('  saved', path.basename(out))
      }
      // 全展开总览：回到第一层
      await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.selectedId=S.doc.objects[0].id; S.version++; return 1 })()`)
      await sleep(200)
      await evalJs(`(()=>{ document.querySelectorAll('.panel-body .sec.collapsed header').forEach(h=>h.click()); return 1 })()`)
      await sleep(200)
      await fitHeight()
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
      const full = path.resolve('docs/cmp-csb-r11-curves-full.png')
      fs.writeFileSync(full, Buffer.from(shot.data, 'base64'))
      console.log('  saved full overview', full)
    } else {
      // trails 预设：选 trails 模块开启的一层；其余选曲线/渐变轨道最多的一层
      const selExpr = preset.trails
        ? '(o.tracks||[]).filter(t=>t.module==="trails"&&t.enabled===true).length'
        : '(o.tracks||[]).filter(t=>t.kind==="minmax"||t.kind==="gradient").length'
      await evalJs(`(()=>{ const {S}=window.__fastvfx_store; let best=-1,bi=0; S.doc.objects.forEach((o,i)=>{const n=${selExpr}; if(n>best){best=n;bi=i}}); S.selectedId=S.doc.objects[bi].id; S.version++; return bi })()`)
      await sleep(180)
      await evalJs(`(()=>{ document.querySelectorAll('.panel-body .sec.collapsed header').forEach(h=>h.click()); return 1 })()`)
      await sleep(160)
      const stats = await evalJs(`(()=>{
        const o=window.__fastvfx_store.S.doc.objects.find(x=>x.id===window.__fastvfx_store.S.selectedId) || window.__fastvfx_store.S.doc.objects[0]
        const tr=o.tracks||[]
        const two=tr.filter(t=>t.min&&t.max&&t.min.keys&&t.max.keys).length
        const miss=tr.filter(t=>t.source==='export-missing').length
        const oldLabels=['colorOL · c','rotOL（rad/s','sizeOL 曲线'].some(x=>document.body.innerText.includes(x))
        const secs=[...document.querySelectorAll('.sec')]
        const secBlocks=(title)=>{const s=secs.find(x=>x.querySelector('.title')?.innerText===title); return s?s.querySelectorAll('.track-block').length:0}
        const trailsSec=secs.find(x=>x.querySelector('.title')?.innerText==='Trails')
        return {
          name: o.name, tracks: tr.length, missing: miss, twoCurvePairs: two,
          blocks: document.querySelectorAll('.track-block').length,
          forceBlocks: secBlocks('Force'),
          limitBlocks: secBlocks('Limit Velocity'),
          tasBlocks: secBlocks('Texture Sheet Animation'),
          trailsBlocks: secBlocks('Trails'),
          trailRawRows: trailsSec?trailsSec.querySelectorAll('.trail-row').length:0,
          trailOverflow: trailsSec?[...trailsSec.querySelectorAll('.trail-row')].filter(r=>r.scrollWidth>r.clientWidth+1).length:0,
          trailsPending: trailsSec?trailsSec.innerText.includes('待数据落地'):false,
          off: document.querySelectorAll('.track-block .badge.off').length,
          missingBadge: document.querySelectorAll('.track-block .src-missing').length,
          missingNotes: document.querySelectorAll('.missing-note').length,
          kfTables: document.querySelectorAll('.kf-table').length,
          kfRows: [...document.querySelectorAll('.kf-table tbody tr')].length,
          gradTables: document.querySelectorAll('.grad-table').length,
          colorConstTables: document.querySelectorAll('.color-const').length,
          summaryRows: document.querySelectorAll('.summary-row').length,
          oldSummaryVisible: oldLabels,
          errs: window.__errs.length
        }
      })()`)
      report.push({ preset: preset.id, layer: 0, ...stats })
      console.log(`[${preset.id}]`, JSON.stringify(stats))
      await evalJs(`(()=>{ const pb=document.querySelector('.panel-body'); if(pb)pb.scrollTop=0; return 1 })()`)
      await fitHeight()
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
      const out = path.resolve(`docs/${preset.prefix}.png`)
      fs.writeFileSync(out, Buffer.from(shot.data, 'base64'))
      console.log('  saved', path.basename(out))
    }
  }

  fs.writeFileSync(path.resolve('docs/unity-probe/r12-panel-stats.json'), JSON.stringify(report, null, 2))
  console.log('TOTAL errs=', await evalJs('window.__errs.length'), JSON.stringify(await evalJs('window.__errs.map(e=>e.m||e).slice(0,10)')))
  ws.close(); child.kill(); await sleep(300)
  try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
  process.exit(0)
}

main().catch((e) => { console.error(e); process.exit(1) })
