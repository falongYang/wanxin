import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../server/app.mjs'
import { developmentPolicy } from '../server/access.mjs'
import { makeClient } from './helpers/http-client.mjs'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const session = async (request, characterId, inviteToken) => (await request('session', { adult: true, characterId, inviteToken })).cookie
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
// 统一清理：先同步关服务（释放实例锁），再删临时目录
function cleanAfter(t, app, dir) {
  t.after(() => { app.emit('close'); rmSync(dir, { recursive: true, force: true }) })
}

test('定时小纸条：服务进程内调度为活跃线程预生成当日纸条', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'wanxin-care-'))
  const dbPath = join(dir, 'wanxin.sqlite')
  const clock = () => new Date('2026-11-26T11:30:00Z') // 上海 19:30，非休台时段
  const app = createApp(dbPath, async () => '今晚的浪很轻，早点歇。', { access: developmentPolicy(), clock, careSchedule: { intervalMs: 15 } })
  cleanAfter(t, app, dir)
  const request = makeClient(app)
  const cookie = await session(request)
  await request('messages', { requestId: 'care1', text: '今天先聊到这里，晚安。' }, cookie)
  await sleep(150)
  const db = new DatabaseSync(dbPath, { readOnly: true })
  const rows = db.prepare('SELECT day, content FROM care_log').all()
  db.close()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].day, '2026-11-26')
  assert.equal(rows[0].content, '今晚的浪很轻，早点歇。')
  // 幂等：多次扫描不重复生成，用户打开玄关直接命中同一条
  await sleep(100)
  const home = (await request('home', null, cookie)).json()
  assert.equal(home.care.today, '今晚的浪很轻，早点歇。')
  const db2 = new DatabaseSync(dbPath, { readOnly: true })
  assert.equal(db2.prepare('SELECT count(*) n FROM care_log').get().n, 1)
  db2.close()
})

test('休台时段（上海 1–7 点）不主动生成', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'wanxin-care-'))
  const dbPath = join(dir, 'wanxin.sqlite')
  const clock = () => new Date('2026-11-26T19:30:00Z') // 上海 03:30，休台
  const app = createApp(dbPath, async () => '不该出现的纸条', { access: developmentPolicy(), clock, careSchedule: { intervalMs: 15 } })
  cleanAfter(t, app, dir)
  const request = makeClient(app)
  const cookie = await session(request)
  await request('messages', { requestId: 'q1', text: '睡不着，随便聊聊。' }, cookie)
  await sleep(150)
  const db = new DatabaseSync(dbPath, { readOnly: true })
  const n = db.prepare('SELECT count(*) n FROM care_log').get().n
  db.close()
  assert.equal(n, 0, '休台时段不应预生成小纸条')
})

test('失活线程（超过 14 天无消息）跳过；模型失败不落 fallback 等下次', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'wanxin-care-'))
  const dbPath = join(dir, 'wanxin.sqlite')
  let clock = new Date('2026-11-01T11:30:00Z')
  let failing = false
  const app = createApp(dbPath, async () => { if (failing) throw new Error('model down'); return '服务在时写下的纸条。' }, {
    access: developmentPolicy(), clock: () => clock, careSchedule: { intervalMs: 15, activeDays: 14 },
  })
  cleanAfter(t, app, dir)
  const request = makeClient(app)
  const cookie = await session(request) // 线程创建于 11-01（上海）
  await request('messages', { requestId: 'a1', text: '这个月的开始。' }, cookie)
  // 消息落库用的是真实时间戳，这里钉回 11-01 以便失活判定可控
  const writer = new DatabaseSync(dbPath)
  writer.exec("UPDATE messages SET createdAt = '2026-11-01T03:30:00.000Z'")
  writer.close()
  // 模型失败期间（11-02）扫描：不落 fallback
  clock = new Date('2026-11-02T11:30:00Z')
  failing = true
  await sleep(150)
  const db = new DatabaseSync(dbPath, { readOnly: true })
  assert.equal(db.prepare('SELECT count(*) n FROM care_log').get().n, 0, '模型失败时定时任务不应固化 fallback')
  db.close()
  // 模型恢复（11-03）扫描：成功落库
  failing = false
  clock = new Date('2026-11-03T11:30:00Z')
  await sleep(150)
  const db2 = new DatabaseSync(dbPath, { readOnly: true })
  const rows = db2.prepare('SELECT day, content FROM care_log ORDER BY day').all().map(row => ({ day: row.day, content: row.content }))
  db2.close()
  assert.deepEqual(rows, [{ day: '2026-11-03', content: '服务在时写下的纸条。' }])
  // 时钟推到 15 天后（11-18）：线程失活（最后消息 11-01 < 11-04），不再生成
  clock = new Date('2026-11-18T11:30:00Z')
  await sleep(150)
  const db3 = new DatabaseSync(dbPath, { readOnly: true })
  assert.equal(db3.prepare('SELECT count(*) n FROM care_log').get().n, 1, '失活线程应跳过')
  db3.close()
})
