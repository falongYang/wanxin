import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sourceManifest, artifactManifest, copyCandidate } from '../scripts/candidate-manifest.mjs'

function fixture(t) {
  const parent = mkdtempSync(join(tmpdir(), 'wanxin-candidate-test-'))
  t.after(() => rmSync(parent, { recursive: true, force: true }))
  const root = join(parent, 'source')
  mkdirSync(root)
  for (const dir of ['server', 'src', 'scripts', 'tests', 'data', 'dist', '.agentsroom']) mkdirSync(join(root, dir))
  const files = ['.nvmrc', '.env.example', 'package.json', 'package-lock.json', 'scripts/candidate-files.json', 'scripts/candidate-manifest.mjs', 'src/main.ts']
  writeFileSync(join(root, '.nvmrc'), process.versions.node + '\n')
  writeFileSync(join(root, '.env.example'), 'MODEL_MODE=stub\n')
  writeFileSync(join(root, 'package.json'), '{}\n')
  writeFileSync(join(root, 'package-lock.json'), '{"lockfileVersion":3,"packages":{}}\n')
  writeFileSync(join(root, 'scripts/candidate-files.json'), JSON.stringify(files))
  writeFileSync(join(root, 'scripts/candidate-manifest.mjs'), '// synthetic script\n')
  writeFileSync(join(root, 'src/main.ts'), 'export const message = "original"\n')
  for (const file of ['.env', 'data/private.sqlite', '.agentsroom/private.json']) writeFileSync(join(root, file), 'SYNTHETIC_SECRET')
  writeFileSync(join(root, 'dist/index.html'), '<html>synthetic artifact</html>')
  return { parent, root, files }
}

test('候选摘要稳定、排除运行输出和秘密；拷贝后独立验证，源变更可发现', t => {
  const f = fixture(t)
  const first = sourceManifest(f.root)
  writeFileSync(join(f.root, '.env'), 'CHANGED_SECRET')
  writeFileSync(join(f.root, 'dist/index.html'), '<html>changed artifact</html>')
  assert.deepEqual(sourceManifest(f.root), first)
  assert.ok(!JSON.stringify(first).includes('SECRET'))
  const copy = join(f.parent, 'copy')
  copyCandidate(f.root, copy, first)
  assert.deepEqual(sourceManifest(copy), first)
  assert.throws(() => copyCandidate(f.root, join(f.root, 'inside'), first))
  writeFileSync(join(f.root, 'src/main.ts'), 'export const message = "changed"\n')
  assert.notEqual(sourceManifest(f.root).sha256, first.sha256)
  const artifact = artifactManifest(join(f.root, 'dist'))
  writeFileSync(join(f.root, 'dist/index.html'), '<html>different artifact</html>')
  assert.notEqual(artifactManifest(join(f.root, 'dist')).sha256, artifact.sha256)
})

test('未知源码、秘密路径白名单、符号链接及带认证锁URL均拒绝', t => {
  const f = fixture(t)
  writeFileSync(join(f.root, 'server/unlisted.mjs'), '// new code')
  assert.throws(() => sourceManifest(f.root), /Unlisted code/)
  rmSync(join(f.root, 'server/unlisted.mjs'))
  writeFileSync(join(f.root, 'scripts/candidate-files.json'), JSON.stringify([...f.files, '.env']))
  assert.throws(() => sourceManifest(f.root), /allowlist/)
  writeFileSync(join(f.root, 'scripts/candidate-files.json'), JSON.stringify(f.files))
  rmSync(join(f.root, 'src/main.ts'))
  symlinkSync(join(f.root, '.env'), join(f.root, 'src/main.ts'))
  assert.throws(() => sourceManifest(f.root), /Symlinks/)
  rmSync(join(f.root, 'src/main.ts'))
  writeFileSync(join(f.root, 'src/main.ts'), '// restored')
  writeFileSync(join(f.root, 'package-lock.json'), JSON.stringify({ packages: { private: { resolved: 'https://user:password@example.com/pkg.tgz' } } }))
  assert.throws(() => sourceManifest(f.root), /unsafe resolved URL/)
})

test('候选复制 PWA 和立绘资源，构建缺图或内容变化时拒绝', t => {
  const { parent, root, files } = fixture(t)
  const assets = ['manifest.webmanifest', 'icon-512.png', 'avatar-packs/linzhou-pack1-open.png']
  mkdirSync(join(root, 'public', 'avatar-packs'), { recursive: true })
  mkdirSync(join(root, 'dist', 'avatar-packs'))
  for (const asset of assets) writeFileSync(join(root, 'public', asset), asset)
  writeFileSync(join(root, 'scripts/candidate-files.json'), JSON.stringify([...files, ...assets.map(asset => 'public/' + asset)]))

  const source = sourceManifest(root)
  const copy = copyCandidate(root, join(parent, 'copy'), source)
  assert.deepEqual(sourceManifest(copy), source)
  const dist = join(root, 'dist')
  assert.throws(() => artifactManifest(dist, source), /Missing public artifact/)
  for (const asset of assets) writeFileSync(join(dist, asset), asset)
  assert.equal(artifactManifest(dist, source).files.length, assets.length + 1)
  writeFileSync(join(dist, assets[2]), 'damaged')
  assert.throws(() => artifactManifest(dist, source), /Public artifact checksum mismatch/)
  writeFileSync(join(root, 'public', 'unlisted.png'), 'unlisted')
  assert.throws(() => sourceManifest(root), /Unlisted public file/)
})

test('上传后的校验命令脱离源码运行，拒绝缺失、改动和多余文件', t => {
  const { parent, root } = fixture(t)
  const dist = join(root, 'dist')
  const script = fileURLToPath(new URL('../scripts/candidate-manifest.mjs', import.meta.url))
  const report = join(parent, 'candidate.json')
  const asset = join(dist, 'avatar.png')
  writeFileSync(asset, 'original')
  writeFileSync(report, JSON.stringify({ artifacts: artifactManifest(dist) }))
  const verify = () => spawnSync(process.execPath, [script, '--dist-root', dist, '--verify-artifacts', report], { cwd: parent, encoding: 'utf8' })
  assert.equal(verify().status, 0)
  writeFileSync(asset, 'modified')
  assert.equal(verify().status, 1)
  rmSync(asset)
  assert.equal(verify().status, 1)
  writeFileSync(asset, 'original')
  writeFileSync(join(dist, 'extra.js'), 'extra')
  assert.equal(verify().status, 1)
})
