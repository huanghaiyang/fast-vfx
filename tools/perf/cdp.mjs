// 轻量 CDP 连接层：起 headless Chrome，连 WebSocket，提供 send/evalJs。
// 复用 tools/qa-square.mjs 已验证的连接方式；profile 目录落在 D 盘工程内。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const ROOT = path.resolve('tools/perf/.profiles')

export async function openChrome(url, tag) {
  fs.mkdirSync(ROOT, { recursive: true })
  const profile = path.join(ROOT, `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`)
  fs.mkdirSync(profile, { recursive: true })
  const PORT = 9900 + Math.floor(Math.random() * 80)
  const child = spawn(
    CHROME,
    [
      '--headless=new',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--disable-extensions',
      '--enable-unsafe-swiftshader',
      `--remote-debugging-port=${PORT}`,
      '--window-size=1280,900',
      url
    ],
    { stdio: 'ignore' }
  )

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  let page
  for (let i = 0; i < 40 && !page; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl)
    } catch {}
    if (!page) await sleep(500)
  }
  if (!page) throw new Error('chrome 未就绪')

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
  const listeners = new Map()
  ws.addEventListener?.('message', (ev) => {
    const m = JSON.parse(ev.data)
    if (m.method && listeners.has(m.method)) listeners.get(m.method).forEach((cb) => cb(m.params))
  })
  const on = (method, cb) => {
    if (!listeners.has(method)) listeners.set(method, [])
    listeners.get(method).push(cb)
  }
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const mid = ++id
      pending.set(mid, { res, rej })
      ws.send(JSON.stringify({ id: mid, method, params }))
    })
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) {
      const desc = r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)
      throw new Error('JS 异常: ' + desc.slice(0, 500))
    }
    return r.result?.value
  }
  await send('Runtime.enable')

  return {
    on,
    async close() {
      try { ws.close() } catch {}
      child.kill()
      await sleep(300)
      try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
    },
    send,
    evalJs,
    port: PORT
  }
}
