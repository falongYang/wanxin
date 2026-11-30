import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

type Api = <T>(path: string, body?: unknown) => Promise<T>
type Kind = 'choices' | 'story' | 'timer' | 'seasonal'
type Activity = { id: string; kind: Kind; steps: number[]; finished: boolean; minutes?: number; note?: string; endsAt?: number }
type Letter = { id: string; day: string; recipient: string; ready: boolean; opened: boolean; text?: string }
type Card = { id: string; title: string; body: string; createdAt: string; sourceMessageId: string }
export type Reaction = 'like' | 'seen' | 'continue'
type Catalog = {
  prompt: string
  choices: [string, string, string, number, string][]
  story: [string, string, string][]
  endings: string[]
  seasonalStory: [string, string, string][]
  seasonalEndings: string[]
  lamp: string
}
export type InteractionState = {
  activities: Activity[]
  letters: Letter[]
  reactions: Record<string, Reaction>
  lamp: { progress: number; shade: string | null }
  catalog: Catalog
  seasonal: boolean
}
const titles: Record<Kind, string> = { choices: '三轮二选一', story: '一起走一段', timer: '同频十分钟', seasonal: '跨年零点电台' }
const reactions: [Reaction, string][] = [['like', '喜欢'], ['seen', '被懂到了'], ['continue', '想聊下去']]
const shades = [['amber', '暖杏'], ['blue', '夜蓝'], ['rose', '浅玫瑰']]
const shanghaiDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })

export function MessageReaction({ value, onChange, onContinue, disabled }: {
  value: Reaction | undefined; onChange: (reaction: Reaction | null) => void; onContinue: () => void; disabled: boolean
}) {
  return <details className="message-reaction">
    <summary>{reactions.find(([id]) => id === value)?.[1] ?? '回应这句话'}</summary>
    <div>
      {reactions.map(([id, label]) => <button key={id} type="button" disabled={disabled}
        aria-pressed={id === value} onClick={() => onChange(id)}>{label}</button>)}
      {value && <button type="button" disabled={disabled} onClick={() => onChange(null)}>撤回</button>}
      {value === 'continue' && <button type="button" disabled={disabled} onClick={onContinue}>接着聊</button>}
    </div>
  </details>
}

export function FutureLetters({ api }: { api: Api }) {
  const [letters, setLetters] = useState<Letter[]>([])
  const [recipient, setRecipient] = useState('self')
  const [date, setDate] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const letterRequest = useRef<{ fields: string; id: string } | null>(null)
  const tomorrow = shanghaiDate.format(new Date(Date.now() + 86400000))
  const week = shanghaiDate.format(new Date(Date.now() + 7 * 86400000))
  useEffect(() => {
    let active = true
    void api<InteractionState>('interactions').then(state => { if (active) setLetters(state.letters) })
      .catch(() => { if (active) setError('未来信件暂时无法载入。') })
    return () => { active = false }
  }, [api])
  async function write(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const fields = JSON.stringify([date, recipient, text])
      if (letterRequest.current?.fields !== fields) {
        const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
        letterRequest.current = { fields, id }
      }
      const { letter } = await api<{ letter: Letter }>('interactions', { action: 'letter', date, recipient, text, requestId: letterRequest.current.id })
      letterRequest.current = null
      setLetters(previous => [...previous.filter(item => item.id !== letter.id), letter])
      setText('')
    } catch (failure) { setError(failure instanceof Error ? failure.message : '信件暂未保存。') }
    finally { setBusy(false) }
  }
  async function act(action: 'open' | 'retract', id: string) {
    setBusy(true)
    setError('')
    try {
      const response = await api<{ letter?: Letter }>('interactions', { action, id })
      setLetters(previous => action === 'retract' ? previous.filter(item => item.id !== id)
        : previous.map(item => item.id === id && response.letter ? response.letter : item))
    } catch (failure) { setError(failure instanceof Error ? failure.message : '暂时无法处理这封信。') }
    finally { setBusy(false) }
  }
  return <section className="interaction-panel" aria-label="未来信件">
    <h2>给未来写一封信</h2>
    <form onSubmit={write}>
      <label>收信人 <select value={recipient} onChange={event => setRecipient(event.target.value)}>
        <option value="self">给自己</option><option value="character">给角色</option>
      </select></label>
      <div className="interaction-actions">
        <button type="button" onClick={() => setDate(tomorrow)}>明天</button>
        <button type="button" onClick={() => setDate(week)}>一周后</button>
      </div>
      <label>开启日期 <input type="date" required min={tomorrow} value={date} onChange={event => setDate(event.target.value)} /></label>
      <label>信件内容 <textarea required maxLength={500} value={text} onChange={event => setText(event.target.value)} /></label>
      <button disabled={busy || !text.trim()}>封存信件</button>
    </form>
    {letters.length > 0 && <ul>{letters.map(letter => <li key={letter.id}>
      <p>{letter.day} · {letter.recipient === 'self' ? '写给自己' : '写给角色'}</p>
      {letter.opened ? <p>{letter.text}</p> : <div className="interaction-actions">
        <button disabled={busy || !letter.ready} onClick={() => void act('open', letter.id)}>开启</button>
        <button disabled={busy} onClick={() => void act('retract', letter.id)}>撤回</button>
      </div>}
    </li>)}</ul>}
    {error && <p role="alert">{error}</p>}
  </section>
}

export function InteractionScreen({ api, character, onClose, onPrompt, onContinue }: {
  api: Api; character: string; onClose: () => void; onPrompt: (text: string) => void; onContinue: (card: Card) => void
}) {
  const [state, setState] = useState<InteractionState | null>(null)
  const [activity, setActivity] = useState<Activity | null>(null)
  const [timerSetup, setTimerSetup] = useState(false)
  const [minutes, setMinutes] = useState(10)
  const [note, setNote] = useState('')
  const [at, setAt] = useState(Date.now)
  const [recap, setRecap] = useState<{ title: string; body: string } | null>(null)
  const [card, setCard] = useState<Card | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
    void api('interactions', { action: 'visit' }).catch(() => {})
    let active = true
    void api<InteractionState>('interactions').then(value => { if (active) setState(value) })
      .catch(() => { if (active) setError('互动暂时无法载入。') })
    return () => { active = false }
  }, [api])
  useEffect(() => {
    if (!activity?.endsAt || activity.finished) return
    setAt(Date.now())
    const id = window.setInterval(() => setAt(Date.now()), 1000)
    return () => clearInterval(id)
  }, [activity])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() }
    catch (failure) { setError(failure instanceof Error ? failure.message : '互动暂时无法完成。') }
    finally { setBusy(false) }
  }
  function start(kind: Kind) {
    setRecap(null)
    setCard(null)
    void run(async () => {
      const value = await api<{ activity: Activity }>('interactions', { action: 'start', kind, minutes, note })
      setActivity(value.activity)
      setTimerSetup(false)
    })
  }
  function update(action: 'step' | 'finish', choice?: number) {
    if (!activity) return
    void run(async () => {
      const value = await api<{ activity: Activity }>('interactions', { action, id: activity.id, round: activity.steps.length, choice })
      setActivity(value.activity)
    })
  }
  function save(event: FormEvent) {
    event.preventDefault()
    if (!activity || !recap) return
    void run(async () => {
      const response = await api<{ card: Card }>('interactions', { action: 'card', id: activity.id, ...recap })
      setCard(response.card)
      setRecap(null)
    })
  }
  function backToMenu() {
    setActivity(null)
    setRecap(null)
    setCard(null)
    setTimerSetup(false)
    void run(async () => setState(await api<InteractionState>('interactions')))
  }
  const catalog = state?.catalog
  const rows = activity?.kind === 'choices' ? catalog?.choices : activity?.kind === 'seasonal' ? catalog?.seasonalStory : catalog?.story
  const round = activity?.steps.length ?? 0
  const current = rows?.[round]
  const seconds = Math.max(0, Math.ceil(((activity?.endsAt ?? at) - at) / 1000))
  const ending = activity?.kind === 'seasonal' ? catalog?.seasonalEndings : catalog?.endings
  const summary = activity?.kind === 'timer' ? `和${character}一起做了这件事：${activity.note}` :
    (activity?.steps.map((step, index) => `${rows?.[index][0]} ${rows?.[index][step + 1]}`).join('\n') ?? '') +
    (activity?.kind === 'choices' ? '' : '\n' + (ending?.[activity?.steps.at(-1) ?? 0] ?? ''))

  return <section className="interaction-panel">
    <button type="button" className="secondary" onClick={onClose}>返回</button>
    <h1 ref={heading} tabIndex={-1}>一起做点什么</h1>
    {error && <p role="alert">{error}</p>}
    {state && !activity && !timerSetup && <>
      <div className="interaction-actions">
        <button disabled={busy} onClick={() => onPrompt(catalog?.prompt ?? '')}>聊一个小问题</button>
        <button disabled={busy} onClick={() => start('choices')}>{titles.choices}</button>
        <button disabled={busy} onClick={() => start('story')}>{titles.story}</button>
        <button disabled={busy} onClick={() => state.activities.some(item => item.kind === 'timer' && !item.finished) ? start('timer') : setTimerSetup(true)}>{titles.timer}</button>
        {state.seasonal && <button disabled={busy} onClick={() => start('seasonal')}>{titles.seasonal}</button>}
      </div>
      <h2>共养一盏灯</h2>
      <p role="status">已点亮 {state.lamp.progress} / 3 段夜色</p>
      <div className="interaction-actions">{shades.map(([id, label]) => <button key={id} disabled={busy} aria-pressed={state.lamp.shade === id}
        onClick={() => void run(async () => {
          await api('interactions', { action: 'shade', shade: id })
          setState({ ...state, lamp: { ...state.lamp, shade: id } })
        })}>{label}</button>)}</div>
      {state.lamp.progress === 3 && <p>{catalog?.lamp}</p>}
      {state.activities.some(item => item.finished) && <details><summary>完成过的互动</summary>
        <ul>{state.activities.filter(item => item.finished).map(item => <li key={item.id}>
          <button type="button" onClick={() => { setActivity(item); setCard(null) }}>{titles[item.kind]}</button>
        </li>)}</ul>
      </details>}
    </>}
    {timerSetup && <form onSubmit={event => { event.preventDefault(); start('timer') }}>
      <label>做一件什么事 <input required maxLength={120} value={note} onChange={event => setNote(event.target.value)} /></label>
      <label>时长 <select value={minutes} onChange={event => setMinutes(Number(event.target.value))}>
        {[5, 10, 25].map(value => <option key={value} value={value}>{value} 分钟</option>)}
      </select></label>
      <div className="interaction-actions"><button disabled={busy || !note.trim()}>开始计时</button><button type="button" onClick={backToMenu}>返回互动列表</button></div>
    </form>}
    {activity && <>
      <h2>{titles[activity.kind]}</h2>
      {activity.kind === 'timer' && !activity.finished && <>
        <p>{activity.note}</p>
        <p role="timer" aria-label="剩余时间">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>
        <button disabled={busy} onClick={() => update('finish')}>{seconds ? '提前结束' : '完成回顾'}</button>
      </>}
      {activity.kind === 'choices' && round > 0 && <ul>{activity.steps.map((choice, index) => {
        const [question, first, second, roleChoice, reply] = catalog!.choices[index]
        return <li key={question}><strong>{question}</strong><p>你选了{choice ? second : first}，{character}选了{roleChoice ? second : first}。{reply}</p></li>
      })}</ul>}
      {!activity.finished && current && activity.kind !== 'timer' && <>
        <p>第 {round + 1} / 3 幕</p><p>{current[0]}</p>
        <div className="interaction-actions">
          <button disabled={busy} onClick={() => update('step', 0)}>{current[1]}</button>
          <button disabled={busy} onClick={() => update('step', 1)}>{current[2]}</button>
        </div>
      </>}
      {activity.finished && <>
        {activity.kind !== 'choices' && <p className="interaction-recap">{summary}</p>}
        {!recap && !card && <button onClick={() => setRecap({ title: titles[activity.kind], body: summary.trim() })}>留成经历卡</button>}
        {recap && <form onSubmit={save}>
          <label>标题 <input required maxLength={60} value={recap.title} onChange={event => setRecap({ ...recap, title: event.target.value })} /></label>
          <label>正文 <textarea required maxLength={1000} value={recap.body} onChange={event => setRecap({ ...recap, body: event.target.value })} /></label>
          <p>保存后，聊天里也会留下一条互动回顾。</p>
          <button disabled={busy}>收藏</button>
          <button type="button" onClick={() => setRecap(null)}>取消</button>
        </form>}
        {card && <div><p role="status">已存入共同经历</p><button type="button" onClick={() => onContinue(card)}>从经历卡续聊</button></div>}
      </>}
      <button type="button" className="secondary" disabled={busy} onClick={backToMenu}>返回互动列表</button>
    </>}
  </section>
}
