import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../server/app.mjs'
import { developmentPolicy } from '../server/access.mjs'
import { makeClient } from './helpers/http-client.mjs'
import { crisisHint } from '../server/safety.mjs'

const session = async (request, characterId, inviteToken) => (await request('session', { adult: true, characterId, inviteToken })).cookie

test('危机关键词识别：命中明确求救信号，不误伤日常表达', () => {
  assert.ok(crisisHint('最近总觉得撑不下去，想消失'))
  assert.ok(crisisHint('有时候会想自杀'))
  assert.ok(crisisHint('活着好像没什么意义了'))
  assert.ok(crisisHint('一直在想自残的事'))
  // 日常抱怨不应命中（宁可郑重，不做惊弓之鸟）
  assert.equal(crisisHint('今天加班到好晚，累死了'), null)
  assert.equal(crisisHint('困死了，想睡觉'), null)
  assert.equal(crisisHint('这个方案难产，烦死了'), null)
  assert.equal(crisisHint(''), null)
  assert.equal(crisisHint(null), null)
  // 命中提示必须包含可用的求助资源
  const hint = crisisHint('不想活了')
  assert.ok(hint.includes('400-161-9995'))
  assert.ok(hint.includes('此刻最重要的事'))
})

test('聊天命中求救信号：系统提示附加安全指引，且不为这条消息提取记忆', async t => {
  let seenSystem = ''
  let remembered = 0
  const reply = async (messages, signal, system) => { seenSystem = system; return '我在，先陪着你。' }
  reply.remember = async () => { remembered += 1; return '用户今晚情绪很低落' }
  const app = createApp(':memory:', reply, { access: developmentPolicy() })
  t.after(() => app.emit('close'))
  const request = makeClient(app)
  const cookie = await session(request)
  const sent = await request('messages', { requestId: 'c1', text: '最近压力好大，有时候会觉得撑不下去，不想活了' }, cookie)
  assert.equal(sent.status, 200)
  assert.ok(seenSystem.includes('400-161-9995'))
  assert.ok(seenSystem.includes('此刻最重要的事'))
  await new Promise(resolve => setTimeout(resolve, 60))
  assert.equal(remembered, 0, '危机消息不应被提取为长期记忆')
  // 普通消息的记忆提取不受影响
  await request('messages', { requestId: 'c2', text: '我在广告公司做设计，平时喜欢看摄影集。' }, cookie)
  await new Promise(resolve => setTimeout(resolve, 60))
  assert.equal(remembered, 1)
})

test('心情打卡附言命中求救信号：回应同样附加安全指引', async t => {
  let seenSystem = ''
  const app = createApp(':memory:', async (messages, signal, system) => { seenSystem = system; return '先照顾好自己。' }, { access: developmentPolicy() })
  t.after(() => app.emit('close'))
  const request = makeClient(app)
  const cookie = await session(request)
  const done = await request('mood', { mood: '难过', note: '撑不下去了' }, cookie)
  assert.equal(done.status, 200)
  assert.ok(seenSystem.includes('400-161-9995'))
})

test('普通心情打卡：系统提示不含安全指引', async t => {
  let seenSystem = ''
  const app = createApp(':memory:', async (messages, signal, system) => { seenSystem = system; return '替你开心。' }, { access: developmentPolicy() })
  t.after(() => app.emit('close'))
  const request = makeClient(app)
  const cookie = await session(request)
  await request('mood', { mood: '开心', note: '今天很顺利' }, cookie)
  assert.equal(seenSystem.includes('此刻最重要的事'), false)
})
