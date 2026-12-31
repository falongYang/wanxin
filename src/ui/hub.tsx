// 陪伴功能页面：我的（心情/羁绊）、朋友圈、生活服务、信箱、河灯愿、纪念日、捏捏形象。
// 组件自取数据；所有接口均线程级隔离。
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

export type Character = { id: string; name: string; scene: string; intro: string; opening: string; suggestions: [string, string][] }

type Api = <T>(path: string, data?: unknown, method?: string) => Promise<T>
type FeatureError = (message: string) => void

export type Bond = { points: number; level: number; title: string; progress: number; next: number | null }

const MOOD_FACE: Record<string, string> = {
  开心: '(ᗒᗨᗕ)', 平静: '(˘︶˘)', 疲惫: '(´-ω-｀)', 难过: '(;﹏;)', 焦虑: '(；′⌒`)', 生气: '(`へ´)', 期待: '(✧ω✧)', 其他: '(・_・;)',
}

function formatDay(day: string) {
  return day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1年$2月$3日')
}

/* ---------- 羁绊进度条 ---------- */
export function BondBar({ bond, compact, showLevel }: { bond: Bond | null; compact?: boolean; showLevel?: boolean }) {
  if (!bond) return null
  return <div className={'bond' + (compact ? ' compact' : '')}>
    <div className="bond-head"><span>羁绊 · {bond.title}</span><small>{bond.points} 点 · Lv.{bond.level}</small></div>
    <div className="bond-track"><i style={{ width: Math.min(100, Math.max(2, bond.progress)) + '%' }} /><em className="bond-orb" style={{ left: Math.min(100, Math.max(2, bond.progress)) + '%' }} /></div>
    {!compact && bond.next && <small className="bond-next">再 {bond.next - bond.points} 点升为{showLevel === false ? '下一级' : LEVEL_TITLES[bond.level + 1] ?? '下一级'}</small>}
  </div>
}

const LEVEL_TITLES = ['初识', '点头之交', '熟悉', '陪伴', '牵挂', '灵魂共振']

export type Home = {
  bond: Bond
  mood: { today: string | null; streak: number }
  letters: { unread: number }
  wishes: { count: number }
  anniversaries: { next: { id: string; title: string; date: string; repeatYearly: 0 | 1; daysLeft: number } | null }
  gifts: { today: number; limit: number }
  met: { days: number }
  care: { today: string | null; memoryPaused?: boolean }
}

/* ---------- 我的：心情打卡 + 羁绊 ---------- */
export function MeScreen({ api, onError, character, refreshHome, home, avatar, onEditAvatar }: {
  api: Api
  onError: FeatureError
  character: Character | null
  refreshHome?: () => void
  home?: Home | null
  avatar?: ReactNode
  onEditAvatar?: () => void
}) {
  const [moodState, setMoodState] = useState<{ today: { mood: string; note: string | null; reply: string | null } | null; streak: number; moods: string[]; history: { day: string; mood: string; note: string | null }[] } | null>(null)
  const [mood, setMood] = useState('')
  const [note, setNote] = useState('')
  const [bond, setBond] = useState<Bond | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [memories, setMemories] = useState<{ id: string; fact: string; createdAt: string }[] | null>(null)
  const [memoryPaused, setMemoryPaused] = useState<boolean | null>(null)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [feedbackDraft, setFeedbackDraft] = useState('')

  const load = async () => {
    try {
      const result = await api<typeof moodState>('mood')
      setMoodState(result)
      const b = await api<Bond>('bond')
      setBond(b)
      const m = await api<{ paused: boolean; memories: { id: string; fact: string; createdAt: string }[] }>('memories')
      setMemories(m.memories)
      setMemoryPaused(m.paused)
    } catch (error) { onError('暂时无法加载，请重试。') }
  }
  useEffect(() => { void load() }, [])

  async function toggleMemory() {
    if (busy || memoryPaused === null) return
    setBusy(true)
    try {
      const result = await api<{ paused: boolean }>('memories/settings', { paused: !memoryPaused }, 'PUT')
      setMemoryPaused(result.paused)
      refreshHome?.()
    } catch { onError('记忆设置暂未保存，稍后再试。') } finally { setBusy(false) }
  }

  async function forget(id: string) {
    if (busy) return
    if (!window.confirm('让 TA 忘掉这件事？')) return
    setBusy(true)
    try {
      await api('memories/' + id, undefined, 'DELETE')
      setMemories(previous => previous?.filter(item => item.id !== id) ?? previous)
    } catch { onError('没删掉，稍后再试。') } finally { setBusy(false) }
  }

  async function sendFeedback(event: FormEvent) {
    event.preventDefault()
    const content = feedbackDraft.trim()
    if (!content || busy) return
    setBusy(true)
    setNotice('')
    try {
      await api('feedback', { content })
      setFeedbackDraft('')
      setFeedbackOpen(false)
      setNotice('收到，谢谢你。')
    } catch { onError('反馈暂时没送达，稍后再试。') } finally { setBusy(false) }
  }

  /* P0-3 数据导出：把与这个线程有关的全部数据（聊天/记忆/卡片/朋友圈/信笺等）打包成 JSON 备份下载。 */
  async function exportData() {
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      const data = await api<Record<string, unknown>>('export')
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `晚信数据备份-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setNotice('备份已生成，记得收好这份文件。')
    } catch { onError('导出暂时没成功，稍后再试。') } finally { setBusy(false) }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!mood || busy) return
    setBusy(true)
    setNotice('')
    try {
      const result = await api<{ mood: { mood: string; note: string | null; reply: string | null }, bond: Bond, already?: boolean }>('mood', { mood, note: note.trim() || undefined })
      setBond(result.bond)
      setNote('')
      await load()
      setNotice(result.already ? '今天已经打过卡了，TA记着呢。' : '打卡完成，TA回应了你。')
      refreshHome?.()
    } catch (error) {
      onError('打卡暂时失败，请重试。')
    } finally { setBusy(false) }
  }

  const today = moodState?.today
  return <section className="me">
    <header className="album-actions">
      <p className="eyebrow">航海日志</p>
      <h1>我的夜航</h1>
    </header>
    {avatar && onEditAvatar && <button type="button" className="me-avatar" onClick={onEditAvatar}>
      {avatar}
      <span><strong>{character?.name ?? 'TA'}现在的样子</strong><small>捏一捏，给TA换套新搭配</small></span>
    </button>}
    {home && <div className="me-met" aria-label="相遇概览">
      <strong>与{character?.name ?? 'TA'}相遇 <em>{home.met.days}</em> 天</strong>
      <small>羁绊 · {home.bond.title} Lv.{home.bond.level}</small>
    </div>}
    {home?.care?.today && (memoryPaused === null || Boolean(home.care.memoryPaused) === memoryPaused) && <div className="me-card me-care" aria-label="TA 今晚的小纸条">
      <h2>TA 今晚的小纸条</h2>
      <blockquote>{home.care.today}</blockquote>
    </div>}
    <div className="me-card me-memory">
      <h2>TA 还记得{memories && memories.length > 0 && <small className="memory-count">· {memories.length} 件</small>}</h2>
      {memoryPaused !== null && <>
        <button type="button" aria-pressed={memoryPaused} disabled={busy} onClick={() => void toggleMemory()}>暂停记忆</button>
        <p className="me-hint" role="status">{memoryPaused
          ? '记忆已暂停。之前的记忆仍可查看和删除。'
          : '记忆已开启。TA 会在聊天和小纸条里自然提起记得的事。'}</p>
      </>}
      {memories && memories.length > 0 ? <ul className="memory-list">
        {memories.map(item => <li key={item.id}>
          <span>{item.fact}</span>
          <button type="button" className="memory-del" aria-label="让TA忘掉这件事" title="让TA忘掉这件事" disabled={busy} onClick={() => void forget(item.id)}>忘掉</button>
        </li>)}
      </ul> : memories && <p className="me-hint">{memoryPaused
        ? '当前没有已保存的记忆。'
        : 'TA 还在慢慢认识你。多说说自己的事，TA 会记在心里。'}</p>}
    </div>
    <div className="me-grid">
      <div className="me-card">
        <h2>今日心情</h2>
        {today
          ? <div className="mood-today">
              <span className="mood-face">{MOOD_FACE[today.mood] ?? '(・_・;)'}</span>
              <strong>{today.mood}</strong>
              {today.note && <p>{today.note}</p>}
              {today.reply && <blockquote>{today.reply}</blockquote>}
            </div>
          : <form onSubmit={submit} className="mood-form">
            <div className="mood-grid">
              {(moodState?.moods ?? []).map(item => (
                <button type="button" key={item} className={'mood-item' + (mood === item ? ' active' : '')} onClick={() => setMood(item)}>
                  <span>{MOOD_FACE[item] ?? '(・_・;)'}</span>
                  <small>{item}</small>
                </button>
              ))}
            </div>
            <input aria-label="补充一句（可选）" placeholder="想多说一句？（可选）" maxLength={200} value={note}
              onChange={event => setNote(event.target.value)} />
            <button type="submit" disabled={!mood || busy}>记下今天</button>
          </form>}
        <p className="me-foot">连续打卡 <strong>{moodState?.streak ?? 0}</strong> 天{moodState?.history?.length ? ` · 最近 ${moodState.history[0].mood}` : ''}</p>
        <div className="lantern-run" aria-hidden="true">
          {Array.from({ length: 7 }, (_, index) => <span key={index} className={'lantern' + (index < (moodState?.streak ?? 0) ? '' : ' dim')} />)}
        </div>
      </div>
      <div className="me-card">
        <h2>与{character?.name ?? 'TA'}的羁绊</h2>
        <BondBar bond={bond} showLevel />
        <p className="me-hint">聊天、收藏经历、打卡与互动都会让羁绊慢慢生长。</p>
      </div>
    </div>
    <div className="me-feedback">
      {feedbackOpen ? <form onSubmit={sendFeedback}>
        <textarea aria-label="反馈" placeholder="哪里用着不舒服，或者想要什么？写给我们，会认真看。" maxLength={500} rows={2} value={feedbackDraft}
          onChange={event => setFeedbackDraft(event.target.value)} />
        <div className="feedback-actions">
          <button type="submit" disabled={!feedbackDraft.trim() || busy}>送上这句</button>
          <button type="button" className="secondary" onClick={() => setFeedbackOpen(false)}>收起</button>
        </div>
      </form> : <div className="feedback-actions">
        <button type="button" className="secondary me-feedback-btn" onClick={() => { setFeedbackOpen(true); setNotice('') }}>留一句反馈</button>
        <button type="button" className="secondary me-feedback-btn" disabled={busy} onClick={() => void exportData()}>带走我的数据</button>
      </div>}
    </div>
    {notice && <p role="status">{notice}</p>}
  </section>
}
/* ---------- 朋友圈 ---------- */
type MomentComment = { id: string; momentId: string; author: 'user' | 'character'; content: string; createdAt: string }
type Moment = { id: string; author: 'user' | 'character'; content: string; moodTag: string | null; createdAt: string; likes: number; liked: 0 | 1; comments: MomentComment[] }

function momentTime(iso: string) {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''
  return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function dayLabel(iso: string) {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return '某一天'
  const sameDay = (value: Date) => value.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) === new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })
  if (sameDay(date)) return '今天'
  return date.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' })
}

export function MomentsScreen({ api, onError, character, avatar }: { api: Api; onError: FeatureError; character: Character | null; avatar?: ReactNode }) {
  const [moments, setMoments] = useState<Moment[]>([])
  // P0-1 草稿持久化：发到一半的动态刷新不丢
  const [draft, setDraft] = useState(() => {
    try { return localStorage.getItem('wanxin-moment-draft') ?? '' } catch { return '' }
  })
  useEffect(() => {
    try { draft ? localStorage.setItem('wanxin-moment-draft', draft) : localStorage.removeItem('wanxin-moment-draft') } catch { /* 隐私模式下静默跳过 */ }
  }, [draft])
  const [moodTag, setMoodTag] = useState('')
  const [characterToday, setCharacterToday] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [commenting, setCommenting] = useState<string | null>(null)
  const [commentDraft, setCommentDraft] = useState('')

  const load = async () => {
    try {
      const result = await api<{ moments: Moment[]; characterToday: boolean }>('moments')
      setMoments(result.moments)
      setCharacterToday(result.characterToday)
    }
    catch { onError('暂时无法加载朋友圈。') }
  }
  useEffect(() => { void load() }, [])

  async function post(event: FormEvent) {
    event.preventDefault()
    const content = draft.trim()
    if (!content || busy) return
    setBusy(true)
    try {
      await api('moments', { content, moodTag: moodTag || undefined })
      setDraft('')
      setMoodTag('')
      await load()
      setNotice('已发布。')
    } catch { onError('发布失败，请重试。') } finally { setBusy(false) }
  }

  async function refreshByCharacter() {
    if (busy || characterToday) return
    setBusy(true)
    try {
      const result = await api<{ already?: boolean }>('moments/refresh', {})
      if (!result.already) { await load(); setNotice(`${character?.name ?? 'TA'}发了一条新动态。`) }
      else { setCharacterToday(true); setNotice('TA今天已经发过一条了，明天再来。') }
    } catch { onError('TA暂时发不出来，稍后再试。') } finally { setBusy(false) }
  }

  async function like(moment: Moment) {
    try {
      const result = await api<{ moment: { likes: number; liked: 0 | 1 } }>('moments/' + moment.id + '/like', {})
      setMoments(previous => previous.map(item => item.id === moment.id ? { ...item, likes: result.moment.likes, liked: result.moment.liked } : item))
    } catch { onError('点赞失败。') }
  }

  async function comment(moment: Moment) {
    const content = commentDraft.trim()
    if (!content) return
    try {
      const result = await api<{ comment: MomentComment }>('moments/' + moment.id + '/comment', { content })
      setMoments(previous => previous.map(item => item.id === moment.id ? { ...item, comments: [...item.comments, result.comment] } : item))
      setCommentDraft('')
      setCommenting(null)
    } catch { onError('评论失败。') }
  }

  return <section className="moments-screen">
    <header className="album-actions"><h1>{character?.name ?? 'TA'}与我的朋友圈</h1></header>
    <div className="moments-composer">
      <form onSubmit={post}>
        <textarea aria-label="发一条动态" placeholder="此刻想留下一句…" maxLength={500} rows={2} value={draft}
          onChange={event => setDraft(event.target.value)} />
        <div className="moment-tags" aria-label="心情标签">
          {['开心', '平静', '想念', '感触', '夜航', '随想'].map(tag =>
            <button type="button" key={tag} className={'tag-chip' + (moodTag === tag ? ' active' : '')}
              onClick={() => setMoodTag(moodTag === tag ? '' : tag)} aria-pressed={moodTag === tag}>{tag}</button>)}
        </div>
        <button type="submit" disabled={busy || !draft.trim()}>发布</button>
      </form>
      <button type="button" className="secondary" disabled={busy || characterToday} onClick={() => void refreshByCharacter()}>
        {characterToday ? `${character?.name ?? 'TA'}今天发过了` : `让${character?.name ?? 'TA'}也发一条`}
      </button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {!moments.length && <div className="moments-empty empty-state"><span className="lantern dim" aria-hidden="true" /><span className="lantern dim" aria-hidden="true" /><span className="lantern dim" aria-hidden="true" /><p className="muted">还没有动态。留下一句，或者让TA先说。</p></div>}
    <div className="moment-groups">
      {moments.reduce<{ day: string; items: Moment[] }[]>((groups, moment) => {
        const day = dayLabel(moment.createdAt)
        const last = groups.at(-1)
        if (last && last.day === day) last.items.push(moment)
        else groups.push({ day, items: [moment] })
        return groups
      }, []).map(group => <section className="moment-day" key={group.day} aria-label={group.day}>
        <h3>{group.day}</h3>
        <ol className="moment-list">
          {group.items.map(moment => <li key={moment.id} className={'moment ' + moment.author}>
        <div className="moment-head">
          {avatar && moment.author === 'character' && <span className="moment-avatar" aria-hidden="true">{avatar}</span>}
          <strong>{moment.author === 'character' ? (character?.name ?? 'TA') : '我'}</strong>
          {moment.moodTag && <small>· {moment.moodTag}</small>}
          <time>{momentTime(moment.createdAt)}</time>
        </div>
        <p className="moment-body">{moment.content}</p>
        <div className="moment-tools">
          <button type="button" className={'moment-like' + (moment.liked ? ' active' : '')} onClick={() => void like(moment)}>
            {moment.liked ? '♥' : '♡'} {moment.likes || ''}
          </button>
          <button type="button" className="secondary" onClick={() => { setCommenting(commenting === moment.id ? null : moment.id); setCommentDraft('') }}>评论</button>
        </div>
        {moment.comments.length > 0 && <ul className="moment-comments">
          {moment.comments.map(item => <li key={item.id}><strong>{item.author === 'character' ? (character?.name ?? 'TA') : '我'}</strong> {item.content}</li>)}
        </ul>}
        {commenting === moment.id && <form className="moment-comment-form" onSubmit={event => { event.preventDefault(); void comment(moment) }}>
          <input aria-label="评论内容" placeholder="想说一句…" maxLength={300} value={commentDraft}
            onChange={event => setCommentDraft(event.target.value)} />
          <button type="submit" disabled={!commentDraft.trim()}>发送</button>
        </form>}
        </li>)}
        </ol>
      </section>)}
    </div>
  </section>
}
