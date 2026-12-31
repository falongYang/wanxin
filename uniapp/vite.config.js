import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import { createReadStream, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'

// 独立 uni-app 工程（总控规约：不得改动根工程任何文件）。
// dev 阶段经 vite 代理复用根工程 API 服务（server/index.mjs，默认 127.0.0.1:3001）；
// 造型资产 /avatar-packs/* 经只读中间件直接映射根工程 public/avatar-packs/（零复制零改写）。
const PACKS_DIR = resolve(process.cwd(), '../public/avatar-packs')

// 只读静态映射：仅允许 GET 单文件，禁止目录穿越，不写不删。
function wanxinPacksServer() {
  return {
    name: 'wanxin-avatar-packs-readonly',
    configureServer(server) {
      server.middlewares.use('/avatar-packs', (req, res, next) => {
        const clean = normalize(decodeURIComponent((req.url || '').split('?')[0])).replace(/^([/\\.])+/g, '')
        if (!clean || clean.includes('..')) { res.statusCode = 400; return res.end() }
        const target = join(PACKS_DIR, clean)
        if (!target.startsWith(PACKS_DIR)) { res.statusCode = 403; return res.end() }
        try {
          if (!statSync(target).isFile()) throw new Error('not a file')
          res.setHeader('Content-Type', extname(target).toLowerCase() === '.png' ? 'image/png' : 'application/octet-stream')
          res.setHeader('Cache-Control', 'public, max-age=3600')
          createReadStream(target).pipe(res)
        } catch {
          res.statusCode = 404
          res.end()
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [uni(), wanxinPacksServer()],
  server: {
    proxy: {
      // 3101：T2 验证用 development+stub 实例（.temp/uniapp/verify.sqlite）；
      // 3001：本地生产化受控实例。联调时按需切换。
      '/api': 'http://127.0.0.1:3101',
    },
  },
})
