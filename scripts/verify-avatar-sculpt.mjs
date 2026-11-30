import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const settings = { executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true }
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173'

async function openSculpt(page) {
  await page.getByRole('button', { name: '3D 捏捏', exact: true }).click()
  await page.getByRole('region', { name: '3D 捏捏工作台' }).waitFor()
  await page.getByText('其他预览与部件', { exact: true }).waitFor()
}
async function enter(page, fresh = true) {
  await page.goto(base)
  if (fresh) await page.getByRole('button', { name: '我已年满 18 岁' }).click()
  await page.getByRole('button', { name: /捏捏形象/ }).click()
  await openSculpt(page)
}

async function compareView(canvas, panel, url) {
  return canvas.evaluate(async (rendered, { panel, url }) => {
        const atlas = new Image()
        atlas.src = url
        await atlas.decode()
        const comparison = document.createElement('canvas')
        comparison.width = rendered.width
        comparison.height = rendered.height
        const ctx = comparison.getContext('2d')
        ctx.drawImage(rendered, 0, 0)
        const left = ctx.getImageData(0, 0, comparison.width, comparison.height).data
        ctx.clearRect(0, 0, comparison.width, comparison.height)
        const sourceWidth = atlas.naturalWidth / 4
        const scale = Math.min(comparison.width / sourceWidth, comparison.height / atlas.naturalHeight)
        const w = sourceWidth * scale, h = atlas.naturalHeight * scale
        ctx.drawImage(atlas, panel * sourceWidth, 0, sourceWidth, atlas.naturalHeight,
          (comparison.width - w) / 2, (comparison.height - h) / 2, w, h)
        const right = ctx.getImageData(0, 0, comparison.width, comparison.height).data
        let error = 0, count = 0
        for (let i = 0; i < left.length; i += 4) {
          if (left[i + 3] < 248 || right[i + 3] < 248) continue
          for (let c = 0; c < 3; c++) error += Math.abs(left[i + c] - right[i + c])
          count++
        }
        return { error: error / (3 * count), coverage: count / (w * h) }
  }, { panel, url })
}

const browser = await chromium.launch({ ...settings, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  for (const width of [320, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
    page.setDefaultTimeout(15000)
    await enter(page)
    const derived = page.locator('canvas[data-preview=turnaround]')
    await derived.waitFor()
    const sourceLook = await derived.evaluate(element => element.toDataURL())
    const derivedSlider = page.getByRole('slider', { name: '脸宽', exact: true })
    await derivedSlider.press('End')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=turnaround]').toDataURL() !== previous, sourceLook)
    await page.getByRole('button', { name: '还原造型预设' }).click()
    const snapshot = () => derived.evaluate(element => element.toDataURL())
    const beforeCustomization = await snapshot()
    await page.getByRole('slider', { name: '下巴长度', exact: true }).press('End')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=turnaround]').toDataURL() !== previous, beforeCustomization)
    const chin = await snapshot()
    const hairstyle = page.getByRole('combobox', { name: '发型' })
    await hairstyle.selectOption('short-clean')
    await page.waitForFunction(() => document.querySelector('.sculpt-turnaround')?.style.backgroundImage.includes('radio-short'))
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=turnaround]')?.toDataURL() !== previous &&
      !document.querySelector('fieldset[disabled]'), chin)
    await page.getByRole('button', { name: '撤销', exact: true }).click()
    await page.waitForFunction(expected => document.querySelector('canvas[data-preview=turnaround]')?.toDataURL() === expected, chin)

    await page.getByLabel('外套颜色', { exact: true }).fill('#28408f')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=turnaround]').toDataURL() !== previous, chin)
    const tinted = await snapshot()
    await page.getByRole('button', { name: '撤销', exact: true }).click()
    await page.waitForFunction(expected => document.querySelector('canvas[data-preview=turnaround]').toDataURL() === expected, chin)
    await page.getByRole('button', { name: '重做', exact: true }).click()
    await page.waitForFunction(expected => document.querySelector('canvas[data-preview=turnaround]').toDataURL() === expected, tinted)
    await page.getByRole('button', { name: '保存 3D 造型', exact: true }).click()
    await page.getByText('3D 造型已保存。').waitFor()
    const saved = await (await page.request.get(new URL('/api/avatar/sculpt/pack1', base).href)).json()
    assert.equal(saved.config.face.chinLength, 60)
    assert.ok(saved.config.outfit.outerColor.h > 200 && saved.config.outfit.outerColor.h < 250)
    if (process.env.UI_SCREENSHOTS && width === 390) {
      await mkdir(process.env.UI_SCREENSHOTS, { recursive: true })
      await hairstyle.selectOption('short-clean')
      await page.getByRole('button', { name: '45°', exact: true }).click()
      await page.waitForFunction(() => !document.querySelector('fieldset[disabled]'))
      await page.locator('.sculpt-stage').screenshot({ path: process.env.UI_SCREENSHOTS + '/avatar-diy-390.png' })
    }
    await page.getByRole('button', { name: '还原造型预设' }).click()
    const renderedAngles = new Set()
    for (const angle of ['正面', '45°', '侧面', '背面']) {
      await page.getByRole('button', { name: angle, exact: true }).click()
      await page.getByRole('img', { name: angle + '设定参考' }).waitFor()
      renderedAngles.add(await derived.evaluate(element => element.toDataURL()))
      const index = ['正面', '45°', '侧面', '背面'].indexOf(angle)
      const fit = await compareView(derived, index, 'avatar-models/lin-zhou-radio-reference-v1.png')
      assert.ok(fit.coverage > .35, angle + '有足够的可见网格纹理覆盖')
      assert.ok(fit.error < 8, angle + '平均 RGB 差异: ' + fit.error)
      console.log('Multiview fit:', width, angle, fit.error.toFixed(2), 'coverage', fit.coverage.toFixed(2))
      if (process.env.UI_SCREENSHOTS && width === 390) {
        await mkdir(process.env.UI_SCREENSHOTS, { recursive: true })
        await page.locator('.sculpt-stage').screenshot({ path: process.env.UI_SCREENSHOTS + '/turnaround-' + angle + '.png' })
      }
    }
    assert.equal(renderedAngles.size, 4)
    for (const label of ['多视角 3D', '角色 3D', '自由换装']) {
      assert.equal(await page.getByRole('button', { name: label, exact: true }).count(), 0)
    }
    assert.equal(await derived.count(), 1)
    await page.getByRole('button', { name: '45°', exact: true }).click()
    const cardigan = await snapshot()
    await page.getByRole('combobox', { name: '外套款式', exact: true }).selectOption('jacket')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=turnaround]')?.toDataURL() !== previous &&
      !document.querySelector('fieldset[disabled]'), cardigan)
    const longJacket = await snapshot()
    await hairstyle.selectOption('short-clean')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=turnaround]')?.toDataURL() !== previous &&
      !document.querySelector('fieldset[disabled]'), longJacket)
    assert.match(await page.getByRole('img', { name: '45°设定参考' }).getAttribute('style'), /short-jacket/)
    for (const [index, angle] of ['正面', '45°', '侧面', '背面'].entries()) {
      await page.getByRole('button', { name: angle, exact: true }).click()
      const fit = await compareView(derived, index, 'avatar-models/lin-zhou-radio-short-jacket-v1.png')
      assert.ok(fit.coverage > .35 && fit.error < 8, '夹克贴合 ' + angle + '：' + JSON.stringify(fit))
      console.log('Jacket fit:', width, angle, fit.error.toFixed(2), 'coverage', fit.coverage.toFixed(2))
    }
    await page.getByRole('button', { name: '45°', exact: true }).click()
    if (process.env.UI_SCREENSHOTS && width === 390) {
      await page.locator('.sculpt-stage').screenshot({ path: process.env.UI_SCREENSHOTS + '/自由换装-短发夹克.png' })
    }
    await page.getByRole('button', { name: '保存 3D 造型', exact: true }).click()
    await page.getByText('3D 造型已保存。').waitFor()
    const jacketSaved = await (await page.request.get(new URL('/api/avatar/sculpt/pack1', base).href)).json()
    assert.equal(jacketSaved.config.hair.style, 'short-clean')
    assert.equal(jacketSaved.config.outfit.outer, 'jacket')
    await page.getByRole('button', { name: '还原造型预设' }).click()
    await page.getByText('其他预览与部件', { exact: true }).click()
    await page.getByRole('button', { name: '完整角色网格', exact: true }).click()
    const pilot = page.locator('canvas[data-preview=glb]')
    await pilot.waitFor()
    const pilotSlider = page.getByRole('slider', { name: '脸宽', exact: true })
    const variant = page.getByRole('combobox', { name: '发型' })
    const front = await pilot.evaluate(element => element.toDataURL())
    await pilotSlider.press('End')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=glb]').toDataURL() !== previous, front)
    await page.getByRole('button', { name: '还原造型预设' }).click()
    await variant.selectOption('short-clean')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=glb]').toDataURL() !== previous, front)
    await variant.selectOption('radio-waves')
    const neutral = await pilot.evaluate(element => element.toDataURL())
    await page.getByRole('button', { name: '闭眼', exact: true }).click()
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=glb]').toDataURL() !== previous, neutral)
    await page.getByRole('button', { name: '平静', exact: true }).click()
    const beforeJacket = await pilot.evaluate(element => element.toDataURL())
    await page.getByRole('combobox', { name: '外套' }).selectOption('jacket')
    await page.waitForFunction(previous => document.querySelector('canvas[data-preview=glb]').toDataURL() !== previous, beforeJacket)
    await page.getByRole('button', { name: '背面', exact: true }).click()
    await page.getByRole('img', { name: '背面设定参考' }).waitFor()
    assert.notEqual(await pilot.evaluate(element => element.toDataURL()), front)
    if (process.env.UI_SCREENSHOTS) {
      await mkdir(process.env.UI_SCREENSHOTS, { recursive: true })
      await page.getByRole('combobox', { name: '外套' }).selectOption('cardigan')
      await page.getByRole('button', { name: '45°', exact: true }).click()
      await page.locator('.sculpt-stage').screenshot({ path: process.env.UI_SCREENSHOTS + '/avatar-glb-' + width + '.png' })
    }
    await page.getByRole('button', { name: '插画贴合', exact: true }).click()
    const canvas = page.locator('.sculpt-canvas canvas')
    await canvas.waitFor()
    const slider = page.getByRole('slider', { name: /脸宽/ })
    const difference = await canvas.evaluate(async element => {
      const source = element.closest('.sculpt-stage').querySelector('img')
      await source.decode()
      const copy = document.createElement('canvas')
      copy.width = element.width
      copy.height = element.height
      const ctx = copy.getContext('2d')
      ctx.drawImage(element, 0, 0)
      const left = ctx.getImageData(0, 0, copy.width, copy.height).data
      ctx.clearRect(0, 0, copy.width, copy.height)
      const scale = Math.min(copy.width / source.naturalWidth, copy.height / source.naturalHeight)
      const w = source.naturalWidth * scale
      const h = source.naturalHeight * scale
      ctx.drawImage(source, (copy.width - w) / 2, (copy.height - h) / 2, w, h)
      const right = ctx.getImageData(0, 0, copy.width, copy.height).data
      let error = 0
      let count = 0
      for (let i = 0; i < right.length; i += 4) {
        if (right[i + 3] < 250) continue
        for (let c = 0; c < 3; c++) error += Math.abs(left[i + c] - right[i + c])
        count += 3
      }
      return count ? error / count : Infinity
    })
    assert.ok(difference < 4, '贴合正面的平均 RGB 差异: ' + difference)
    console.log('Aligned RGB mean error:', difference.toFixed(2))

    if (process.env.UI_SCREENSHOTS) {
      await mkdir(process.env.UI_SCREENSHOTS, { recursive: true })
      await page.getByRole('button', { name: '正面', exact: true }).click()
      await page.waitForTimeout(300)
      await page.screenshot({ path: process.env.UI_SCREENSHOTS + '/avatar-sculpt-' + width + '.png' })
    }
    const unchanged = await canvas.evaluate(element => element.toDataURL())
    await slider.focus()
    await slider.press('End')
    assert.equal(await slider.inputValue(), '60')
    await page.waitForFunction(previous => document.querySelector('.sculpt-canvas canvas').toDataURL() !== previous, unchanged)
    await page.getByRole('button', { name: '左侧', exact: true }).click()
    await page.waitForTimeout(450)
    const side = await canvas.evaluate(element => element.toDataURL())
    await page.getByRole('button', { name: '右侧', exact: true }).click()
    await page.waitForTimeout(450)
    const other = await canvas.evaluate(element => element.toDataURL())
    assert.notEqual(side, other, 'WebGL 应渲染不同角度')
    await page.getByRole('button', { name: '全组件换装', exact: true }).click()
    await page.getByRole('combobox', { name: '发型' }).selectOption('ponytail')
    await page.getByRole('button', { name: '保存 3D 造型', exact: true }).click()
    await page.getByText('3D 造型已保存。').waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await enter(page, false)
    await page.waitForFunction(() => document.querySelector('.sculpt-studio input[type=range]')?.value === '60')
    await page.getByText('其他预览与部件', { exact: true }).click()
    await page.getByRole('button', { name: '全组件换装', exact: true }).click()
    assert.equal(await page.getByRole('combobox', { name: '发型' }).inputValue(), 'ponytail')
    await page.getByRole('button', { name: '回到 3D 捏捏', exact: true }).click()
    await derived.waitFor()
    assert.equal(await page.getByRole('slider', { name: '脸宽', exact: true }).inputValue(), '60')
    await page.getByRole('button', { name: '返回插画', exact: true }).click()
    await page.locator('.av25-house-stage').waitFor()
    await page.close()
    console.log('3D avatar verified:', width)
  }
} finally { await browser.close() }

const fallback = await chromium.launch({ ...settings, args: ['--disable-webgl'] })
try {
  const page = await fallback.newPage()
  await enter(page)
  await page.getByText('当前浏览器无法预览 3D。').waitFor()
  assert.equal(await page.getByRole('button', { name: '保存 3D 造型' }).isDisabled(), true)
  console.log('Illustration fallback verified')
} finally { await fallback.close() }
