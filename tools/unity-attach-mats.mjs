// 把 Unity 材质（UberFXSG）参数挂到每个特效对象的 JSON 上，并把颜色渐变烘焙进 gradient。
//
// 背景：dump 里只有 shader 名和 keywords，缺了真正决定观感的东西——
//   _WhiteColor/_MidColor/_LastColor 三段色带、_SrcBlend/_DstBlend、_MainTexturePanning（UV 滚动）、
//   _MainTextureChannel（用贴图哪几个通道）、_Fresnel/_FresnelPower、_AlphaClip/_AlphaCutoff、_SoftFadeFactor。
// 这些在 materials.json / prefab-mats.json 里已经抽出来了，这里做 join。
//
// 用法：node tools/unity-attach-mats.mjs public/unity-presets

import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(process.argv[2] || 'public/unity-presets')
const matDoc = JSON.parse(fs.readFileSync(path.join(root, 'materials.json'), 'utf8'))
const mats = matDoc.materials
const texNames = matDoc.texNames || {}
const prefabs = JSON.parse(fs.readFileSync(path.join(root, 'prefab-mats.json'), 'utf8')).prefabs
const startColors = JSON.parse(fs.readFileSync(path.join(root, 'start-colors.json'), 'utf8')).prefabs
const visibility = JSON.parse(fs.readFileSync(path.join(root, 'visibility.json'), 'utf8')).prefabs
const texDir = path.join(root, 'textures')

const texId = (name) => 'tex_u_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')

const lerp = (a, b, t) => a + (b - a) * t

function blendColors(a, b) {
  if (!a) return b
  if (!b) return a
  return [0, 1, 2, 3].map((i) => lerp(a[i] ?? 1, b[i] ?? 1, 0.5))
}

function mulHex(hex, c) {
  const v = parseInt(hex.replace('#', ''), 16)
  const r = ((v >> 16) & 255) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255
  const out = [r * c[0], g * c[1], b * c[2]].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255))
  return '#' + out.map((x) => x.toString(16).padStart(2, '0')).join('')
}

// 三段色带 → 采样
function rampAt(ramp, t) {
  if (!ramp) return [1, 1, 1]
  const stops = ramp
  if (stops.length === 1) return stops[0]
  const pos = [0, 0.5, 1].slice(0, stops.length)
  if (t <= pos[0]) return stops[0]
  for (let i = 0; i < stops.length - 1; i++) {
    if (t <= pos[i + 1]) {
      const k = (t - pos[i]) / (pos[i + 1] - pos[i] || 1)
      return [0, 1, 2].map((c) => lerp(stops[i][c], stops[i + 1][c], k))
    }
  }
  return stops[stops.length - 1]
}

function rampOf(m) {
  const c = m.colors || {}
  const three = ['_WhiteColor', '_MidColor', '_LastColor']
  if (three.every((k) => c[k])) return three.map((k) => c[k].slice(0, 3))
  const four = ['_Color1', '_Color2', '_Color3', '_Color4']
  if (four.every((k) => c[k])) return four.map((k) => c[k].slice(0, 3))
  for (const k of ['_TintColor', '_Color', '_MainColor', '_BaseColor', '_EmissionColor']) {
    if (c[k] && (c[k][0] + c[k][1] + c[k][2]) > 0.001) return [c[k].slice(0, 3)]
  }
  return null
}

// Unity BlendMode: 1 One / 10 OneMinusSrcAlpha / 5 SrcAlpha / 0 Zero
function blendOf(m) {
  const f = m.floats || {}
  const s = f._SrcBlend, d = f._DstBlend
  if (s === 1 && d === 1) return 'additive'
  if (s === 1 && d === 10) return 'alpha'   // premultiplied alpha
  if (s === 1 && d === 2) return 'multiply' // One + DstColor
  if (s === 5 && d === 10) return 'alpha'
  return null
}

let touched = 0, withMat = 0
const files = fs.readdirSync(path.join(root, 'effects')).filter((f) => f.endsWith('.vfx.json'))
for (const f of files) {
  const id = f.replace('.vfx.json', '')
  const p = path.join(root, 'effects', f)
  const eff = JSON.parse(fs.readFileSync(p, 'utf8'))
  const pm = prefabs[id] || {}
  const scp = startColors[id] || {}
  const vis = visibility[id] || {}
  let changed = false
  for (const o of eff.objects || []) {
    if (o.kind !== 'particles') continue

    // 0) prefab 里有大量默认关闭的粒子系统（预览/变体/未启用），Unity 不画，我们之前全画了
    const v = vis[o.name]
    if (v) {
      const on = !!v.active && !!v.renderer
      if (o.visible !== on) {
        o.visible = on
        changed = true
      }
      o.offReason = on ? null : (v.active ? 'renderer-off' : 'gameobject-off')
    }

    // 1) ParticleSystem.main.startColor：Unity 里粒子的出厂颜色，之后与 colorOverLifetime 相乘
    const sc = scp[o.name]
    o.startColor = sc || null
    const tint = sc
      ? (sc.mode === 1 || sc.mode === 3
          ? blendColors(sc.min, sc.max)
          : sc.mode === 2 || sc.mode === 4
            ? blendColors(sc.min, sc.max)
            : (sc.max || sc.min))
      : null
    if (tint && o.gradient && Array.isArray(o.gradient.stops)) {
      for (const st of o.gradient.stops) {
        st.color = mulHex(st.color || '#ffffff', tint)
        st.a = Math.max(0, Math.min(1, (st.a ?? 1) * (tint[3] ?? 1)))
      }
      changed = true
    }

    const guids = pm[o.name]
    if (!guids || !guids.length) continue
    const m = mats[guids[0]]
    if (!m) continue
    withMat++

    const ramp = rampOf(m)
    const f2 = m.floats || {}
    o.mat = {
      name: m.name,
      guid: guids[0],
      ramp: ramp ? ramp.map((c) => c.map((v) => +v.toFixed(3))) : null,
      pan: m.colors && m.colors._MainTexturePanning
        ? [+m.colors._MainTexturePanning[0].toFixed(4), +m.colors._MainTexturePanning[1].toFixed(4)]
        : [0, 0],
      channel: m.colors && m.colors._MainTextureChannel
        ? [+m.colors._MainTextureChannel[0], +m.colors._MainTextureChannel[1], +m.colors._MainTextureChannel[2], +m.colors._MainTextureChannel[3]]
        : null,
      clip: f2._AlphaClip ? { on: f2._AlphaClip > 0.5, cutoff: f2._Alpha_Clip_Threshold ?? 0.5 } : null,
      fresnel: f2._Fresnel > 0.5 ? { power: f2._FresnelPower ?? 1, scale: f2._FresnelScale ?? 1 } : null,
      softFade: f2._SoftFadeFactor ?? 1,
      blend: blendOf(m),
      // Unity 原始混合因子（BlendMode 枚举），前端按这三个数精确复现，不再靠 "additive/alpha" 猜
      blendSrc: f2._SrcBlend ?? null,
      blendDst: f2._DstBlend ?? null,
      renderQueue: m.floats && m.floats._Blend != null ? m.floats._Blend : null,
    }

    // 2) 材质主贴图 → render.textureId。以前一律回退 tex_glow，方块硬边就是这么来的
    const mainGuid = m.mainTexGuid
    const tname = mainGuid ? texNames[mainGuid] : null
    if (tname && fs.existsSync(path.join(texDir, tname + '.png')) && o.render) {
      const id = texId(tname)
      eff.textures = eff.textures || []
      if (!eff.textures.some((t) => t.id === id)) {
        eff.textures.push({
          id,
          name: tname,
          gen: '',
          params: { seed: 1, contrast: 1, softness: 0.5 },
          dataUrl: '/unity-presets/textures/' + encodeURIComponent(tname) + '.png',
        })
      }
      if (o.render.textureId !== id) {
        o.render.textureId = id
        changed = true
      }
      o.mat.texName = tname
      // 材质 _MainTex 的 Tiling/Offset（Unity 的 m_Scale/m_Offset）：贴图过大时会按它平铺采样
      const std = m.mainTexStd
      if (Array.isArray(std) && o.render) {
        if (std[0] !== 1 || std[1] !== 1) o.render.uvScale = [std[0], std[1]]
        if (std[2] !== 0 || std[3] !== 0) o.render.uvOffset = [std[2], std[3]]
        o.mat.texStd = std
      }
    } else {
      o.mat.texName = null
    }

    // 颜色：把材质色带乘进 particle 的生命周期渐变的 rgb
    // 默认关掉：_WhiteColor/_MidColor/_LastColor 的语义还没在 Unity 端验证（蓝特效按它乘完会变橙），
    // 要试就 BAKE=1 跑一遍，确认后再说。
    if (process.env.BAKE === '1' && ramp && o.gradient && Array.isArray(o.gradient.stops)) {
      for (const st of o.gradient.stops) {
        const c = rampAt(ramp, st.t)
        const rgb = parseInt((st.color || '#ffffff').replace('#', ''), 16)
        const r0 = ((rgb >> 16) & 255) / 255, g0 = ((rgb >> 8) & 255) / 255, b0 = (rgb & 255) / 255
        const r = Math.min(1, r0 * c[0]), g = Math.min(1, g0 * c[1]), b = Math.min(1, b0 * c[2])
        st.color = '#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
      }
      changed = true
    }
    if (o.mat.blend && o.render) {
      o.render.blend = o.mat.blend
      changed = true
    }
  }
  if (changed) {
    fs.writeFileSync(p, JSON.stringify(eff, null, 0))
    touched++
  }
}

console.log(`挂材质完成：${withMat} 个对象拿到材质，${touched}/${files.length} 个特效被更新`)
