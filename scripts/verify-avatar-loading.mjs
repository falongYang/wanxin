// Browser regression for cold returning-user and outfit-preview image requests.
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true })
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173'
const prefix = '/avatar-packs/'
const bandwidth = Number(process.env.AVATAR_BANDWIDTH_KB || 0)
const baseline = process.env.AVATAR_BASELINE === '1'
const characters = [
  { id: 'lin-zhou', name: '林舟' },
  { id: 'gu-chuan', name: '顾川' },
  { id: 'su-mian', name: '孙晚' },
].map(character => ({ ...character, scene: '深夜 · 测试', intro: '测试', opening: '好久不见', suggestions: [] }))
const config = { version: 3, characterId: 'gu-chuan', packId: 'pack1', expression: 'calm' }

async function returningPage(width, motion, { missing = false, saved = config, configDelay = 0 } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: motion })
  if (bandwidth > 0) {
    const session = await page.context().newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.emulateNetworkConditions', {
      offline: false, latency: 80, downloadThroughput: bandwidth * 1024, uploadThroughput: bandwidth * 1024,
    })
  }
  const requests = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith(prefix)) requests.push(path.slice(prefix.length))
  })
  await page.addInitScript(() => { Math.random = () => 0 })
  await page.route('**/api/**', async route => {
    const endpoint = new URL(route.request().url()).pathname
    if (endpoint === '/api/avatar' && configDelay) await new Promise(resolve => setTimeout(resolve, configDelay))
    const response = {
      '/api/session': { threadId: 'avatar-fixture', character: '顾川', characters },
      '/api/home': { bond: { level: 5, points: 1000, title: '测试', progress: 100, next: null }, letters: { unread: 0 }, care: { today: null } },
      '/api/thread': { threadId: 'avatar-fixture', messages: [] },
      '/api/avatar': { config: saved },
      '/api/services': { services: [] },
    }[endpoint]
    await route.fulfill({ json: response ?? {} })
  })
  if (missing) await page.route('**/avatar-packs/guchuan-pack1-open.png', route => route.abort())
  await page.goto(base)
  return { page, requests }
}

function summary(requests) {
  const assets = [...new Set(requests)]
  return { assets, bytes: assets.reduce((total, name) => total + statSync(fileURLToPath(new URL('../public/avatar-packs/' + name, import.meta.url))).size, 0) }
}

try {
  for (const width of [320, 390]) {
    const { page, requests } = await returningPage(width, 'no-preference')
    await page.getByRole('button', { name: '和顾川聊天' }).click()
    const head = page.locator('.av25-chat-head')
    await head.locator('.av25-frame:not(.av25-blink-frame)').waitFor()
    await page.waitForFunction(() => document.querySelector('.av25-chat-head .av25-frame:not(.av25-blink-frame)')?.naturalWidth > 0)
    const first = summary(requests)
    console.log('冷缓存首帧', width, JSON.stringify({ ...first, elapsedMs: Math.round(await page.evaluate(() => performance.now())) }))
    if (baseline) { await page.close(); continue }
    assert.deepEqual(first.assets, ['guchuan-pack1-open.png'])
    await head.locator('.av25-blink-frame').waitFor({ state: 'attached' })
    await page.waitForFunction(() => document.querySelector('.av25-chat-head.av25-blinking'))
    assert.deepEqual(summary(requests).assets, ['guchuan-pack1-open.png', 'guchuan-pack1-closed.png'])
    await page.getByRole('button', { name: '返回', exact: true }).click()
    await page.getByRole('button', { name: '捏捏形象', exact: false }).click()
    await page.getByRole('button', { name: '深夜阅读', exact: true }).click()
    const stage = page.locator('.av25-house-stage')
    await stage.locator('img[src$="guchuan-pack2-open.png"]').waitFor()
    assert.deepEqual(summary(requests).assets.filter(name => name.includes('-pack2-')), ['guchuan-pack2-open.png'])
    await page.getByRole('radio', { name: '微笑' }).click()
    await stage.locator('img[src$="guchuan-pack2-smile.png"]').waitFor()
    assert.ok(!requests.some(name => name.includes('-talk.') || name.includes('-pack3-') || name.includes('-pack4-') || name.includes('-pack5-')))
    await page.close()
  }

  if (!baseline) {
    const { page, requests } = await returningPage(320, 'reduce', { missing: true })
    await page.getByRole('button', { name: '和顾川聊天' }).click()
    const head = page.locator('.av25-chat-head')
    await head.locator('.av25-fallback svg').waitFor()
    await page.waitForTimeout(2400)
    assert.deepEqual(summary(requests).assets, ['guchuan-pack1-open.png'])
    await page.close()
    const saved = await returningPage(390, 'reduce', { saved: { ...config, packId: 'pack2', expression: 'smile' }, configDelay: 350 })
    await saved.page.getByRole('button', { name: '和顾川聊天' }).click()
    await saved.page.locator('.av25-chat-head img[src$="guchuan-pack2-smile.png"]').waitFor()
    assert.deepEqual(summary(saved.requests).assets, ['guchuan-pack2-smile.png'])
    await saved.page.close()
  }
} finally {
  await browser.close()
}
