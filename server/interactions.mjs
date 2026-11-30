import { randomUUID } from 'node:crypto'
import { dayKey } from './features.mjs'

const catalogs = {
  'lin-zhou': {
    prompt: '哪首歌会让你想起今天？',
    choices: [['深夜放什么？', '旧唱片', '即兴点歌', 0, '我喜欢唱针落下前那一秒安静。'], ['把灯调亮吗？', '暖灯', '留一点暗', 1, '暗一点，耳朵反而更清醒。'], ['节目最后留什么？', '一句话', '一段音乐', 1, '我会把最后一句交给音乐。']],
    story: [['深夜电台的听众来信到了。', '当场拆开', '先放一首歌'], ['信里写着一段没寄出的告别。', '念给听众', '只读最后一行'], ['直播快结束了。', '留给下一晚', '用一首歌收尾']],
    endings: ['你们把最后一行夹进节目单，约好下次再读。', '直播灯熄灭时，你们还在听唱片的最后几秒。'],
    lamp: '电台留着一盏灯。今晚已经有人听见了。'
  },
  'gu-chuan': {
    prompt: '如果今晚能翻开一本书，你想读什么？',
    choices: [['先去哪里？', '靠窗的架子', '角落矮桌', 1, '矮桌边那张椅子坐着很舒服。'], ['读什么？', '诗集', '摄影集', 0, '诗不用从第一页读。'], ['雨停了。', '再坐会儿', '走一走', 0, '再坐一会，我去添杯茶。']],
    story: [['雨打在书店玻璃上。', '去翻旧书', '坐到暖灯下'], ['夹页里掉出一张旧书签。', '找找主人的名字', '给它画一笔'], ['雨声渐小。', '把书签留在原处', '夹进你们选的书']],
    endings: ['你们把书放回去，小小的书签等着下一个读者。', '暖灯下的那本书，留着你们今晚的一页。'],
    lamp: '这盏灯以后也亮在书架旁。你的位子还在。'
  },
  'su-mian': {
    prompt: '今天哪一幕值得拍下来？',
    choices: [['今晚带什么？', '相机', '耳机', 0, '我想把路灯下的影子拍下来。'], ['从哪边走？', '热闹的街', '安静的小路', 1, '小路上的风声很清楚。'], ['选一张照片。', '给自己留着', '给朋友看', 0, '有些照片只给自己看就够了。']],
    story: [['天台的星星刚出来。', '架好相机', '先靠着栏杆看'], ['一抹光从远处划过去。', '举起相机', '闭眼许个愿'], ['天台开始吹风。', '收起相机回去', '再等最后一颗']],
    endings: ['镜头里只有一点模糊的光，你们还是留下了这张。', '最后一颗没来，夜风倒陪你们待了很久。'],
    lamp: '这次不用拍照。我们记得灯亮起来的样子就好。'
  },
}
const seasonalStory = [
  ['跨年直播还没开场。', '试麦克风', '挑第一首歌'],
  ['还有一分钟。', '念一封旧信', '给明天录句话'],
  ['倒计时到了。', '一起数到零', '安静听钟声'],
]
const seasonalEndings = ['数到零时，电台里响起了两个人的笑。', '钟声过后，录音机留下了新年的第一秒。']
const reactions = ['like', 'seen', 'continue']
const bounded = (value, max) => typeof value === 'string' && value.trim() && Array.from(value.trim()).length <= max ? value.trim() : null
const result = (data, status = 200) => ({ status, data })
const missing = () => result({ error: '找不到这条互动。' }, 404)
const invalid = () => result({ error: '请检查这次互动的内容。' }, 400)

export function createInteractions(db, { clock, insertMessage, saveCard, awardCard, analytics }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY, threadId TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, state TEXT NOT NULL, finished INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS activities_thread ON activities(threadId, kind);
    CREATE TABLE IF NOT EXISTS message_reactions (
      messageId TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE, reaction TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS future_letters (
      id TEXT PRIMARY KEY, threadId TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      day TEXT NOT NULL, recipient TEXT NOT NULL, text TEXT NOT NULL, opened INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS interaction_lamps (
      threadId TEXT PRIMARY KEY REFERENCES threads(id) ON DELETE CASCADE, shade TEXT NOT NULL
    );
  `)
  const getActivity = db.prepare('SELECT id, kind, state, finished FROM activities WHERE threadId = ? AND id = ?')
  const serialize = row => ({ id: row.id, kind: row.kind, ...JSON.parse(row.state), finished: Boolean(row.finished) })
  const visibleLetter = (row, today) => ({ id: row.id, day: row.day, recipient: row.recipient, ready: row.day <= today, opened: Boolean(row.opened), ...(row.opened ? { text: row.text } : {}) })

  return function handle({ method, threadId, characterId, body, key }) {
    const userCatalog = catalogs[characterId] ?? catalogs['lin-zhou']
    const day = dayKey(clock)
    const seasonal = day.endsWith('-12-31') || day.endsWith('-01-01')
    if (method === 'GET') {
      const active = db.prepare('SELECT id, kind, state, finished FROM activities WHERE threadId = ? ORDER BY finished, rowid DESC LIMIT 30').all(threadId)
      const letters = db.prepare('SELECT * FROM future_letters WHERE threadId = ? ORDER BY day, rowid').all(threadId)
      const savedReactions = db.prepare('SELECT messageId, reaction FROM message_reactions JOIN messages ON messages.id = messageId WHERE messages.threadId = ?').all(threadId)
      const shade = db.prepare('SELECT shade FROM interaction_lamps WHERE threadId = ?').get(threadId)?.shade ?? null
      const { count } = db.prepare('SELECT COUNT(*) AS count FROM activities WHERE threadId = ? AND finished = 1').get(threadId)
      return result({ activities: active.map(serialize), letters: letters.map(row => visibleLetter(row, day)),
        reactions: Object.fromEntries(savedReactions.map(row => [row.messageId, row.reaction])),
        lamp: { shade, progress: Math.min(count, 3) }, catalog: { ...userCatalog, seasonalStory, seasonalEndings }, seasonal })
    }
    if (method !== 'POST') return missing()
    const { action, id } = body ?? {}
    if (action === 'visit') {
      analytics.record(key, 'interaction_visit')
      return result({})
    }
    if (action === 'react') {
      if (typeof id !== 'string' || !db.prepare("SELECT 1 FROM messages WHERE threadId = ? AND id = ? AND role = 'assistant' AND status = 'complete'").get(threadId, id)) return missing()
      const { reaction } = body
      if (reaction === null) db.prepare('DELETE FROM message_reactions WHERE messageId = ?').run(id)
      else {
        if (!reactions.includes(reaction)) return invalid()
        db.prepare('INSERT INTO message_reactions VALUES (?, ?) ON CONFLICT(messageId) DO UPDATE SET reaction = excluded.reaction').run(id, reaction)
      }
      return result({ reaction })
    }
    if (action === 'shade') {
      if (!['amber', 'blue', 'rose'].includes(body.shade)) return invalid()
      db.prepare('INSERT INTO interaction_lamps VALUES (?, ?) ON CONFLICT(threadId) DO UPDATE SET shade = excluded.shade').run(threadId, body.shade)
      return result({ shade: body.shade })
    }
    if (action === 'letter') {
      const text = bounded(body.text, 500)
      const { date, recipient } = body
      if (!text || !['self', 'character'].includes(recipient) || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= day) return invalid()
      const parsed = new Date(date + 'T00:00:00Z')
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return invalid()
      const requestId = body.requestId
      if (requestId !== undefined && (typeof requestId !== 'string' || !/^[a-f0-9]{32}$/.test(requestId))) return invalid()
      const row = { id: requestId ?? randomUUID(), day: date, recipient, text, opened: 0 }
      const previous = db.prepare('SELECT * FROM future_letters WHERE id = ?').get(row.id)
      if (previous) {
        if (previous.threadId !== threadId || previous.day !== date || previous.recipient !== recipient || previous.text !== text) return missing()
        return result({ letter: visibleLetter(previous, day) })
      }
      db.prepare('INSERT INTO future_letters VALUES (?, ?, ?, ?, ?, 0)').run(row.id, threadId, date, recipient, text)
      return result({ letter: visibleLetter(row, day) })
    }
    if (action === 'open' || action === 'retract') {
      const row = typeof id === 'string' && db.prepare('SELECT * FROM future_letters WHERE threadId = ? AND id = ?').get(threadId, id)
      if (!row) return missing()
      if (action === 'retract') {
        if (row.opened) return result({ error: '这封信已经开启。' }, 409)
        db.prepare('DELETE FROM future_letters WHERE threadId = ? AND id = ?').run(threadId, id)
        return result({})
      }
      if (row.day > day) return result({ error: '还没到开启这封信的日子。' }, 409)
      db.prepare('UPDATE future_letters SET opened = 1 WHERE threadId = ? AND id = ?').run(threadId, id)
      return result({ letter: visibleLetter({ ...row, opened: 1 }, day) })
    }
    if (action === 'start') {
      const { kind, minutes } = body
      if (!['choices', 'story', 'timer', 'seasonal'].includes(kind) || (kind === 'seasonal' && !seasonal)) return invalid()
      const current = db.prepare('SELECT id, kind, state, finished FROM activities WHERE threadId = ? AND kind = ? AND finished = 0 ORDER BY rowid DESC LIMIT 1').get(threadId, kind)
      if (current) return result({ activity: serialize(current) })
      let state = { steps: [] }
      if (kind === 'timer') {
        const note = bounded(body.note, 120)
        if (!note || ![5, 10, 25].includes(minutes)) return invalid()
        state = { ...state, minutes, note, endsAt: clock().getTime() + minutes * 60000 }
      }
      const row = { id: randomUUID(), kind, state: JSON.stringify(state), finished: 0 }
      db.prepare('INSERT INTO activities VALUES (?, ?, ?, ?, 0)').run(row.id, threadId, kind, row.state)
      analytics.record(key, 'interaction_' + kind + '_start')
      return result({ activity: serialize(row) })
    }
    const row = typeof id === 'string' && getActivity.get(threadId, id)
    if (!row) return missing()
    if (action === 'card') {
      const title = bounded(body.title, 60), text = bounded(body.body, 1000)
      if (!row.finished || !title || !text) return invalid()
      let saved
      db.exec('BEGIN')
      try {
        const exists = db.prepare('SELECT 1 FROM messages WHERE id = ?').get(id)
        if (!exists) insertMessage(id, threadId, 'user', '互动回顾：' + title + '\n' + text, null, 'complete', null, clock().toISOString())
        saved = saveCard(threadId, id, title, text)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      if (saved.created) {
        awardCard(threadId, key)
        analytics.record(key, 'interaction_card_save')
      }
      return result({ card: saved.card })
    }
    const wasFinished = row.finished
    const state = JSON.parse(row.state)
    if (action === 'step' && row.kind !== 'timer') {
      if (![0, 1, 2].includes(body.round) || ![0, 1].includes(body.choice) || body.round > state.steps.length) return invalid()
      if (body.round === state.steps.length && !row.finished) state.steps.push(body.choice)
      row.finished = Number(state.steps.length === 3)
    } else if (action === 'finish' && row.kind === 'timer') {
      row.finished = 1
    } else return invalid()
    row.state = JSON.stringify(state)
    db.prepare('UPDATE activities SET state = ?, finished = ? WHERE threadId = ? AND id = ?').run(row.state, row.finished, threadId, id)
    if (!wasFinished && row.finished) analytics.record(key, 'interaction_' + row.kind + '_finish')
    return result({ activity: serialize(row) })
  }
}
