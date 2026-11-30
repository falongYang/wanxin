import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../server/app.mjs'
import { developmentPolicy } from '../server/access.mjs'
import { makeClient } from './helpers/http-client.mjs'

test('互动进度、经历卡、反应、计时与未来信件按会话持久化', async t => {
  let now = new Date('2026-12-31T14:30:00Z')
  const app = createApp(':memory:', async () => '回信', { access: developmentPolicy(), clock: () => now })
  t.after(() => app.emit('close'))
  const request = makeClient(app)
  const { cookie } = await request('session', { adult: true })
  const other = (await request('session', { adult: true, characterId: 'gu-chuan' })).cookie
  const post = (body, identity = cookie) => request('interactions', body, identity)
  const started = await post({ action: 'start', kind: 'choices' })
  assert.equal(started.status, 200)
  const { id } = started.json().activity
  assert.equal((await post({ action: 'step', id, round: 0, choice: 1 }, other)).status, 404)
  await post({ action: 'step', id, round: 0, choice: 1 })
  const retry = await post({ action: 'step', id, round: 0, choice: 0 })
  assert.deepEqual(retry.json().activity.steps, [1])
  await post({ action: 'step', id, round: 1, choice: 0 })
  assert.ok((await post({ action: 'step', id, round: 2, choice: 1 })).json().activity.finished)
  const save = { action: 'card', id, title: '今晚的选择', body: '留下这一刻' }
  const firstCard = (await post(save)).json().card
  assert.equal((await post(save)).json().card.id, firstCard.id)
  assert.equal((await request('cards', null, cookie)).json().cards.length, 1)
  assert.equal((await request('messages', { requestId: 'interaction1', text: '说说今晚', sourceCardId: firstCard.id }, cookie)).status, 200)
  const message = (await request('thread', null, cookie)).json().messages.find(row => row.role === 'assistant')
  assert.equal((await post({ action: 'react', id: message.id, reaction: 'like' }, other)).status, 404)
  await post({ action: 'react', id: message.id, reaction: 'like' })
  assert.equal((await request('interactions', null, cookie)).json().reactions[message.id], 'like')
  await post({ action: 'react', id: message.id, reaction: null })
  assert.equal((await request('interactions', null, cookie)).json().reactions[message.id], undefined)
  const timer = (await post({ action: 'start', kind: 'timer', minutes: 5, note: '看书' })).json().activity
  assert.equal((await post({ action: 'finish', id: timer.id })).json().activity.finished, true)
  const letter = (await post({ action: 'letter', date: '2027-01-01', text: '新年快乐', recipient: 'self' })).json().letter
  assert.equal((await post({ action: 'open', id: letter.id })).status, 409)
  now = new Date('2026-12-31T16:00:00Z')
  assert.equal((await post({ action: 'open', id: letter.id })).json().letter.text, '新年快乐')
  const state = (await request('interactions', null, cookie)).json()
  assert.equal(state.lamp.progress, 2)
  assert.equal(state.seasonal, true)
  assert.equal((await request('interactions', null, other)).json().lamp.progress, 0)
})

test('限时剧情和未来信件的日期按北京时间判断，养灯进度不会重复累积', async t => {
  let clock = new Date('2026-12-30T15:59:00Z')
  const app = createApp(':memory:', async () => '回信', { access: developmentPolicy(), clock: () => clock })
  t.after(() => app.emit('close'))
  const request = makeClient(app)
  const { cookie } = await request('session', { adult: true, characterId: 'su-mian' })
  const post = body => request('interactions', body, cookie)
  assert.equal((await post({ action: 'start', kind: 'seasonal' })).status, 400)
  assert.equal((await post({ action: 'letter', date: '2027-02-30', text: '测试', recipient: 'self' })).status, 400)
  const envelope = await post({ action: 'letter', date: '2027-01-01', text: '测试', recipient: 'character' })
  assert.equal(envelope.json().letter.text, undefined)
  assert.equal((await post({ action: 'retract', id: envelope.json().letter.id })).status, 200)
  clock = new Date('2026-12-30T16:00:00Z')
  const { activity } = (await post({ action: 'start', kind: 'seasonal' })).json()
  for (let round = 0; round < 3; round++) await post({ action: 'step', id: activity.id, round, choice: 0 })
  await post({ action: 'step', id: activity.id, round: 2, choice: 0 })
  await post({ action: 'shade', shade: 'blue' })
  const state = (await request('interactions', null, cookie)).json()
  assert.deepEqual(state.lamp, { progress: 1, shade: 'blue' })
  assert.deepEqual(state.letters, [])
  assert.match(state.catalog.story[0][0], /天台/)
  clock = new Date('2027-01-01T16:00:00Z')
  assert.equal((await post({ action: 'start', kind: 'seasonal' })).status, 400)
})
