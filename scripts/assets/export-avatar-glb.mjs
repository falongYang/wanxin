// Run from the repository root with the same Playwright inputs as verify-avatar-sculpt.mjs.
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const destination = process.argv[2]
if (!destination) throw new Error('Pass the output .glb path')
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const cacheDir = await mkdtemp(join(tmpdir(), 'wanxin-avatar-export-'))
const vite = await createServer({
  cacheDir,
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: ['three', 'three/addons/exporters/GLTFExporter.js'] },
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'avatar-export-page',
    configureServer(server) {
      server.middlewares.use('/__avatar_export', (_request, response) => {
        response.setHeader('Content-Type', 'text/html')
        response.end('<!DOCTYPE html><meta charset="utf-8"><title>Avatar GLB asset compiler</title>')
      })
    },
  }],
})
let browser
try {
  await vite.listen()
  const { port } = vite.httpServer.address()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true })
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:' + port + '/__avatar_export')
  const encoded = await page.evaluate(async () => {
    const { exportLinZhou } = await import('/scripts/assets/avatar-glb-export.ts')
    return exportLinZhou()
  })
  const glb = Buffer.from(encoded, 'base64')
  await writeFile(resolve(destination), glb)
  console.log('Exported Lin Zhou GLB:', glb.length, 'bytes')
} finally {
  await browser?.close()
  await vite.close()
  await rm(cacheDir, { recursive: true, force: true })
}
