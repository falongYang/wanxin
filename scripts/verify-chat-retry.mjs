// Run against a local development stub with an isolated SQLite database.
import assert from 'node:assert/strict'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true })
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173'
const page = await browser.newPage({ viewport: { width: 320, height: 844 }, reducedMotion: 'reduce' })

try {
  await page.goto(base)
  await page.getByRole('button', { name: '我已年满 18 岁' }).click()
  await page.getByRole('button', { name: '和林舟聊天' }).click()
  const requestIds = []
  let fault = 'offline'
  await page.route('**/api/messages', async route => {
    requestIds.push(route.request().postDataJSON().requestId)
    if (fault === 'offline') return route.abort('internetdisconnected')
    if (fault === 'lost') {
      const response = await route.fetch()
      if (response.status() === 200) return route.abort('connectionreset')
      return route.fulfill({ response })
    }
    return route.continue()
  })

  const history = async () => {
    const response = await page.request.get(new URL('/api/thread', base).href)
    assert.equal(response.status(), 200)
    return (await response.json()).messages
  }

  for (const [mode, content] of [['offline', '连接中断，消息还没送到。'], ['lost', '回复已经保存，回传中断。']]) {
    fault = mode
    await page.getByRole('textbox', { name: '消息' }).fill(content)
    await page.getByRole('button', { name: '发送', exact: true }).click()
    const retry = page.getByRole('button', { name: '重试', exact: true })
    await retry.waitFor()
    const firstId = requestIds.at(-1)
    assert.ok(firstId)
    const before = (await history()).filter(message => message.requestId === firstId)
    assert.deepEqual(before.map(message => message.role), mode === 'offline' ? [] : ['user', 'assistant'])
    fault = 'none'
    await retry.click()
    await retry.waitFor({ state: 'hidden' })
    await page.getByText('回复已收到', { exact: true }).waitFor({ state: 'attached' })
    assert.equal(requestIds.at(-1), firstId)
    const after = (await history()).filter(message => message.requestId === firstId)
    assert.deepEqual(after.map(message => message.role), ['user', 'assistant'])
    assert.ok(after.every(message => message.status === 'complete'))
  }
  assert.equal(requestIds.length, 4)
  console.log('聊天重试通过：请求未到达、响应丢失，两种情况下均复用原请求并只保存一轮。')
} finally {
  await browser.close()
}
