import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import { chrome, environment, flags, isolated } from './chrome.mjs'

const desk = 'http://d12-compute.scaptonyx-morpho.ts.net:8800'
const origin = 'https://snow.test'
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }

async function lab(run) {
  const held = execFileSync('d12', ['status'], { encoding: 'utf8' })
  const ours = held.includes('no box held')
  let borrowed = false, browser
  try {
    for (let i = 0; i < 3; i++) {
      if (ours || i > 0) {
        const reply = await fetch(`${desk}/v1/chat/completions`, { method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer d12' },
          body: JSON.stringify({ model: 'd12-qwen-flash', max_tokens: 4, messages: [{ role: 'user', content: 'Reply OK.' }] }) })
        if (!reply.ok) throw new Error(await reply.text())
        borrowed = true
        await reply.text()
      }
      const result = await fetch(`${desk}/cdp/json/version`)
      const data = await result.json()
      if (result.ok) {
        browser = await chromium.connectOverCDP(data.webSocketDebuggerUrl)
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
        try { return await run(context) } finally { await context.close() }
      }
      console.error(data.say)
      if (data.error?.type === 'needs_text_box') continue
      if (data.error?.type !== 'd12_busy') throw new Error(JSON.stringify(data))
      await delay(1000 * Number(result.headers.get('Retry-After') || 60))
    }
    throw new Error('Box 4 did not become available')
  } finally {
    try { await browser?.close() }
    finally { if (ours && borrowed) execFileSync('d12', ['checkin'], { stdio: 'inherit' }) }
  }
}

export async function withPage(mode, run) {
  const visit = async context => {
    await context.route(`${origin}/**`, async route => {
      const url = new URL(route.request().url())
      const path = url.pathname === '/' ? '/index.html' : url.pathname
      try {
        const body = await readFile(join('dist', path))
        await route.fulfill({ body, contentType: mime[extname(path)] || 'application/octet-stream' })
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
        await route.fulfill({ status: 404 })
      }
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', err => { console.error(err); errors.push(err.message) })
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text())
      if (msg.type() !== 'debug') console.log(`[${msg.type()}]`, msg.text().slice(0, 1800))
    })
    const open = async (url = '?step') => {
      await page.goto(`${origin}/${url}`)
      await page.waitForFunction(() => !!window.instrument || document.querySelector('#notice')?.hidden || document.querySelector('.error'), null, { timeout: 35000 })
      const error = await page.locator('#notice.error').allTextContents()
      if (error.length) throw new Error(error.join('\n'))
    }
    await run(page, open)
    if (errors.length) throw new Error(errors.join('\n'))
    await page.close()
  }
  if (mode === 'lab') return lab(visit)
  return isolated(async profile => {
    const ctx = await chromium.launchPersistentContext(profile, { executablePath: chrome, headless: mode !== 'window',
      args: flags, env: environment, viewport: { width: 1280, height: 720 }, chromiumSandbox: true })
    try { return await visit(ctx) } finally { await ctx.close() }
  })
}
