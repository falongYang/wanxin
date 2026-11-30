// Run against the stub API with an isolated SQLite database.
import assert from 'node:assert/strict'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true })
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173'

try {
  for (const width of [320, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 740 }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(7000)

    await page.goto(base)
    const button = name => page.getByRole('button', { name, exact: true })
    await button('我已年满 18 岁').click()
    await page.getByRole('button', { name: /和林舟聊天/ }).click()
    const composer = page.getByRole('textbox', { name: '消息', exact: true })
    await composer.fill('很早的聊天内容。'.repeat(34) + '海边暗号 OCEAN-71')
    await button('发送').click()
    await page.locator('.bubble.user .message-trigger').waitFor()
    for (let i = 0; i < 4; i++) {
      await composer.fill(`近期对话 ${i}。OCEAN-71\n` + '下雨天散步。'.repeat(45))
      await button('发送').click()
      await page.locator('.bubble.user .message-trigger').nth(i + 1).waitFor()
    }
    await composer.fill('这句尚未发送')
    await page.locator('.chat-menu summary').click()
    await button('查找聊天记录').click()
    const search = page.getByRole('searchbox', { name: '搜索聊天记录' })
    assert.equal(await search.evaluate(input => document.activeElement === input), true)
    await search.fill('  ocean-71  ')
    const results = page.getByRole('list', { name: '搜索结果' })
    const result = results.getByRole('button', { name: /OCEAN-71/ }).last()
    await result.scrollIntoViewIfNeeded()
    const resultsPosition = await results.evaluate(element => element.scrollTop)
    assert.ok(resultsPosition > 0)
    assert.equal(await result.locator('mark').textContent(), 'OCEAN-71')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await result.click()
    const target = page.locator('.bubble.source-highlight')
    await target.waitFor()
    assert.match(await target.textContent(), /海边暗号 OCEAN-71/)
    assert.equal(await target.evaluate(element => element === document.activeElement), true)
    assert.equal(await search.isVisible(), false)
    assert.equal(await composer.inputValue(), '这句尚未发送')

    await button('返回搜索结果').click()
    assert.equal(await search.inputValue(), '  ocean-71  ')
    assert.equal(await results.evaluate(element => element.scrollTop), resultsPosition)
    assert.equal(await result.evaluate(element => element === document.activeElement), true)
    await result.click()
    await target.waitFor()
    assert.equal(await composer.inputValue(), '这句尚未发送')
    await button('回到最新').click()

    let releaseReply
    const replyGate = new Promise(resolve => { releaseReply = resolve })
    await page.route('**/api/messages', async route => {
      const response = await route.fetch()
      await replyGate
      await route.fulfill({ response })
    })
    await button('发送').click()
    await page.locator('.typing').waitFor()
    const history = page.getByRole('region', { name: '聊天记录' })
    await history.evaluate(element => { element.scrollTop = 280 })
    await button('回到最新').waitFor()
    const oldPosition = await history.evaluate(element => element.scrollTop)
    releaseReply()
    await page.locator('.typing').waitFor({ state: 'hidden' })
    assert.equal(await history.evaluate(element => element.scrollTop), oldPosition)
    await button('回到最新').click()
    assert.ok(await history.evaluate(element => element.scrollHeight - element.clientHeight - element.scrollTop < 4))

    await page.locator('.chat-menu summary').click()
    await button('查找聊天记录').click()
    await search.fill('[无匹配]')
    await page.getByText('未找到匹配的消息。').waitFor()
    await button('清空查找').click()
    assert.equal(await search.inputValue(), '')
    await search.press('Escape')
    assert.equal(await search.isVisible(), false)
    assert.equal(await page.locator('.chat-menu summary').evaluate(summary => summary === document.activeElement), true)
    await page.close()
    console.log('Chat search verified:', width)
  }
} finally {
  await browser.close()
}
