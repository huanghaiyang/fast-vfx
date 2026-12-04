import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage } from 'node:http'
import { spawnSync } from 'node:child_process'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

/**
 * 上传的 GLB 落到项目 data/models 目录：
 * POST /api/models/save    { name, base64 } -> { url, file, sizeKB }
 * GET  /api/models/list    -> [{ file, url, sizeKB }]
 * POST /api/models/delete  { file }
 * 浏览器端只拿到 /data/models/<file> 这个相对地址，二进制永远在项目目录里。
 */
function modelFolderPlugin(): Plugin {
  const dir = path.resolve(process.cwd(), 'data/models')
  const slug = (name: string) =>
    name
      .replace(/\.[^.]+$/, '')
      .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'model'

  return {
    name: 'fastvfx-model-folder',
    configureServer(server) {
      server.middlewares.use('/api/models', (req, res) => {
        const route = (req.url || '/').split('?')[0]
        const fail = (code: number, msg: string) => {
          res.statusCode = code
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: msg }))
        }

        if (route === '/list') {
          try {
            fs.mkdirSync(dir, { recursive: true })
            const files = fs
              .readdirSync(dir)
              .filter((f) => /\.(glb|gltf)$/i.test(f))
              .map((file) => {
                const st = fs.statSync(path.join(dir, file))
                return { file, url: `/data/models/${file}`, sizeKB: Math.round(st.size / 1024), mtime: st.mtimeMs }
              })
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ dir: 'data/models', files }))
          } catch (err) {
            fail(500, (err as Error).message)
          }
          return
        }

        if (route === '/save' && req.method === 'POST') {
          let body = ''
          req.on('data', (c) => (body += c))
          req.on('end', () => {
            try {
              const payload = JSON.parse(body) as { name?: string; base64?: string }
              if (!payload.base64) return fail(400, '缺少 base64')
              fs.mkdirSync(dir, { recursive: true })
              const base = slug(payload.name || 'model')
              let file = `${base}.glb`
              let n = 1
              while (fs.existsSync(path.join(dir, file))) file = `${base}-${++n}.glb`
              const bin = Buffer.from(payload.base64, 'base64')
              fs.writeFileSync(path.join(dir, file), bin)
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end(
                JSON.stringify({
                  file,
                  url: `/data/models/${file}`,
                  sizeKB: Math.round(bin.length / 1024)
                })
              )
            } catch (err) {
              fail(500, (err as Error).message)
            }
          })
          return
        }

        if (route === '/delete' && req.method === 'POST') {
          let body = ''
          req.on('data', (c) => (body += c))
          req.on('end', () => {
            try {
              const { file } = JSON.parse(body) as { file?: string }
              if (!file) return fail(400, '缺少 file')
              const p = path.join(dir, path.basename(file))
              if (fs.existsSync(p)) fs.unlinkSync(p)
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ ok: true }))
            } catch (err) {
              fail(500, (err as Error).message)
            }
          })
          return
        }

        fail(404, 'unknown route')
      })
    }
  }
}

/**
 * Unity 包上传 / 转换 / 库管理：
 * POST /api/unity/convert { name, kind: 'package'|'dump', base64 }
 *    package → python tools/unity-dump.py（需要 UnityPy）→ unity-dump.json → node 转换器
 *    dump    → 直接跑 node 转换器（没装 UnityPy 时也能用）
 * GET  /api/unity/list     → 已转换的工程列表
 * POST /api/unity/delete   { slug }
 */
function unityPlugin(): Plugin {
  const dir = path.resolve(process.cwd(), 'data/unity')
  const uploadsDir = path.join(dir, 'uploads')
  const root = process.cwd()
  const readBody = (req: IncomingMessage, limit = 256 * 1024 * 1024) =>
    new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = []
      let size = 0
      req.on('data', (c: Buffer) => {
        size += c.length
        if (size > limit) return reject(new Error('文件超过 256MB'))
        chunks.push(c)
      })
      req.on('end', () => resolve(Buffer.concat(chunks)))
      req.on('error', reject)
    })
  const slugify = (s: string) =>
    s
      .replace(/\.[^.]+$/, '')
      .replace(/[^\w-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'unity-fx'
  const sendJson = (res: any, code: number, data: unknown) => {
    res.statusCode = code
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(data))
  }
  const readItem = (file: string) => {
    const slug = file.replace(/\.vfx\.json$/, '')
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
      const st = fs.statSync(path.join(dir, file))
      return {
        slug,
        file,
        name: doc.name || slug,
        objects: Array.isArray(doc.objects) ? doc.objects.length : 0,
        particles: Array.isArray(doc.objects) ? doc.objects.filter((o: any) => o.kind === 'particles').length : 0,
        duration: doc.duration ?? 0,
        sizeKB: Math.round(st.size / 1024),
        updated: st.mtimeMs,
        report: fs.existsSync(path.join(dir, `${slug}-report.md`))
      }
    } catch {
      return null
    }
  }

  return {
    name: 'fastvfx-unity-folder',
    configureServer(server) {
      server.middlewares.use('/api/unity', async (req, res) => {
        const route = (req.url || '/').split('?')[0]
        try {
          if (route === '/list' && req.method === 'GET') {
            fs.mkdirSync(dir, { recursive: true })
            const items = fs
              .readdirSync(dir)
              .filter((f) => f.endsWith('.vfx.json'))
              .map(readItem)
              .filter(Boolean)
              .sort((a: any, b: any) => b.updated - a.updated)
            return sendJson(res, 200, { dir: 'data/unity', items })
          }

          if (route === '/delete' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req)).toString('utf8')) as { slug?: string }
            const slug = path.basename(String(body.slug || ''))
            if (!slug) return sendJson(res, 400, { error: '缺少 slug' })
            for (const f of [`${slug}.vfx.json`, `${slug}-report.md`]) {
              const p = path.join(dir, f)
              if (fs.existsSync(p)) fs.unlinkSync(p)
            }
            return sendJson(res, 200, { ok: true })
          }

          if (route === '/upload' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req)).toString('utf8')) as {
              name?: string
              kind?: 'package' | 'dump'
              base64?: string
            }
            if (!body.base64) return sendJson(res, 400, { error: '缺少文件内容' })
            const kind = body.kind === 'package' ? 'package' : 'dump'
            fs.mkdirSync(uploadsDir, { recursive: true })
            const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
            const file = `${id}${kind === 'package' ? '.unitypackage' : '.unity-dump.json'}`
            const bin = Buffer.from(body.base64, 'base64')
            fs.writeFileSync(path.join(uploadsDir, file), bin)
            const meta = {
              id,
              file,
              name: (body.name || 'unity-fx').slice(0, 80),
              kind,
              sizeKB: Math.round(bin.length / 1024),
              created: Date.now(),
              converted: ''
            }
            fs.writeFileSync(path.join(uploadsDir, `${id}.meta.json`), JSON.stringify(meta))
            return sendJson(res, 200, { upload: meta })
          }

          if (route === '/uploads' && req.method === 'GET') {
            fs.mkdirSync(uploadsDir, { recursive: true })
            const uploads = fs
              .readdirSync(uploadsDir)
              .filter((f) => f.endsWith('.meta.json'))
              .map((f) => {
                try {
                  return JSON.parse(fs.readFileSync(path.join(uploadsDir, f), 'utf8'))
                } catch {
                  return null
                }
              })
              .filter(Boolean)
              .sort((a: any, b: any) => b.created - a.created)
            return sendJson(res, 200, { uploads })
          }

          if (route === '/deleteUpload' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req)).toString('utf8')) as { id?: string }
            const id = path.basename(String(body.id || ''))
            if (!id) return sendJson(res, 400, { error: '缺少 id' })
            for (const f of fs.readdirSync(uploadsDir)) {
              if (f === `${id}.meta.json` || f.startsWith(`${id}.`)) fs.rmSync(path.join(uploadsDir, f), { force: true })
            }
            return sendJson(res, 200, { ok: true })
          }

          if (route === '/convert' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req)).toString('utf8')) as { id?: string }
            const id = path.basename(String(body.id || ''))
            if (!id) return sendJson(res, 400, { error: '缺少 id' })
            let meta: any
            try {
              meta = JSON.parse(fs.readFileSync(path.join(uploadsDir, `${id}.meta.json`), 'utf8'))
            } catch {
              return sendJson(res, 404, { error: '找不到已上传的文件，请重新上传' })
            }
            const input = path.join(uploadsDir, meta.file)
            if (!fs.existsSync(input)) return sendJson(res, 404, { error: '上传文件已被删除，请重新上传' })

            const base = slugify(meta.name || 'unity-fx')
            let slug = base
            let n = 1
            while (fs.existsSync(path.join(dir, `${slug}.vfx.json`))) slug = `${base}-${++n}`
            const staging = path.join(dir, '.staging', `${slug}-${Date.now()}`)
            fs.mkdirSync(staging, { recursive: true })

            const notes: string[] = []
            try {
              let dumpPath = input
              if (meta.kind === 'package') {
                const py = spawnSync(process.env.PYTHON || 'python', ['tools/unity-dump.py', input, staging], {
                  cwd: root,
                  encoding: 'utf8',
                  timeout: 180000
                })
                if (py.status !== 0) {
                  const detail = (py.stderr || py.stdout || '').split('\n').slice(-4).join(' ').trim()
                  return sendJson(res, 500, {
                    error: 'UnityPy 解包失败：' + (detail || '未知错误'),
                    hint: '先安装依赖：pip install UnityPy；或改用「上传 unity-dump.json」通道'
                  })
                }
                dumpPath = path.join(staging, 'unity-dump.json')
                notes.push(...(py.stdout || '').split('\n').filter((l) => l.includes('⚠') || l.includes('✓')))
              }

              const conv = spawnSync('node', ['tools/unity-convert.mjs', dumpPath, dir, `--slug=${slug}`], {
                cwd: root,
                encoding: 'utf8',
                timeout: 180000
              })
              if (conv.status !== 0) {
                return sendJson(res, 500, {
                  error: '转换失败：' + (conv.stderr || conv.stdout || '').split('\n').slice(-3).join(' ').trim()
                })
              }
              notes.push(...(conv.stdout || '').split('\n').filter(Boolean))
              const item = readItem(`${slug}.vfx.json`)
              meta.converted = item ? item.slug : ''
              meta.convertedAt = Date.now()
              fs.writeFileSync(path.join(uploadsDir, `${id}.meta.json`), JSON.stringify(meta))
              return sendJson(res, 200, { item, log: notes })
            } finally {
              fs.rmSync(staging, { recursive: true, force: true })
            }
          }

          sendJson(res, 404, { error: 'unknown route' })
        } catch (err) {
          sendJson(res, 500, { error: (err as Error).message })
        }
      })
    }
  }
}

export default defineConfig({
  plugins: [vue(), modelFolderPlugin(), unityPlugin()],
  resolve: {
    alias: {
      // 把 three.quarks / quarks.core 的源码移植进了仓库，
      // 源码里对 'quarks.core' 的包名引用改指到本地副本，方便按 Unity 语义改着色器。
      'quarks.core': path.resolve(process.cwd(), 'src/vendor/quarks/core/index.ts')
    }
  },
  server: { port: 5273, host: '127.0.0.1' },
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 }
})
