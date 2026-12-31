import { groupCards } from './card-library.js'
import { MeScreen, MomentsScreen, BondBar, type Bond, type Home } from './hub'
import { AvatarScreen, Avatar, LiveStage, CHARACTER_DEFAULT_AVATAR, FALLBACK_AVATAR } from './avatar'
import { CHARACTER_PACKS, coerceV3, defaultConfigV3, isCharacterId, type AvatarConfigV3 } from './avatar-packs'
import { renderPackSnapshot, type AtmosphereKey } from './avatar2d'
import { ServicesScreen, detectServiceHint, fetchServices, openService, type ServiceItem } from './services'
import { RitualsScreen } from './rituals'
import { InteractionScreen, MessageReaction, type InteractionState, type Reaction } from './interactions'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from './error-boundary'

/* M6 PWA：生产构建注册 Service Worker（静态缓存+离线壳），dev 不注册。 */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(new URL('sw.js', location.href).toString()).catch(() => {})
  })
}
import './style.css'

type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  requestId: string | null
  sourceCardId?: string | null
  contextCount?: number | null
  pinned?: number
  status: 'complete' | 'pending' | 'failed'
}
type Submission = { requestId: string; text: string; sourceCardId?: string | null; queuedIds?: string[] }
type QueuedMessage = { id: string; text: string }
type Card = { id: string; sourceMessageId: string; title: string; body: string; createdAt: string; sourceContent?: string }
type CardDraft = Pick<Card, 'sourceMessageId' | 'title' | 'body' | 'createdAt'> & { id?: string; sourceContent: string }
type Character = { id: string; name: string; scene: string; intro: string; opening: string; suggestions: [string, string][] }

class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly code = '', readonly retryAfter = '') { super(message) }
}

function newRequestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function api<T>(path: string, data?: unknown, method = data === undefined ? 'GET' : 'POST'): Promise<T> {
  const response = await fetch(new URL('api/' + path, document.baseURI), {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) {
    const result = await response.json()
    throw new ApiError(response.status, result.error || '请求暂时无法完成', result.code, response.headers.get('Retry-After') || '')
  }
  return response.json() as Promise<T>
}

/* P0-2 消息复制：优先 Clipboard API；HTTP 非安全上下文（当前生产）下降级 execCommand。 */
async function copyText(text: string) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* 落到降级方案 */ }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
    document.body.appendChild(area)
    area.select()
    const done = document.execCommand('copy')
    area.remove()
    return done
  } catch { return false }
}

function readStoredDraft(key: string) {
  try { return localStorage.getItem(key) ?? '' } catch { return '' }
}

function storeDraft(key: string, text: string) {
  try { text ? localStorage.setItem(key, text) : localStorage.removeItem(key) } catch { /* 隐私模式下静默跳过 */ }
}

type City = { id: number; label: string; latitude: number; longitude: number }

function Weather({ city, selectCity }: { city: City | null; selectCity: (city: City | null) => void }) {
  const [name, setName] = useState('')
  const [cities, setCities] = useState<City[]>([])
  const [reading, setReading] = useState<{ cityId: number; temperature: number } | null>(null)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (!city) return
    let active = true
    const params = new URLSearchParams({ latitude: String(city.latitude), longitude: String(city.longitude) })
    void api<{ temperature: number | null }>('weather/current?' + params).then(({ temperature }) => {
      if (active && temperature !== null) setReading({ cityId: city.id, temperature })
    }).catch(() => {})
    return () => { active = false }
  }, [city])

  async function findCities(event: FormEvent) {
    event.preventDefault()
    setSearching(true)
    setCities([])
    try {
      const result = await api<{ cities: City[] }>('weather/cities?' + new URLSearchParams({ name }))
      setCities(result.cities)
    } catch {
      // Weather is optional. The foyer stays usable when its provider is offline.
    } finally {
      setSearching(false)
    }
  }

  return <details className="weather">
    <summary>{city && reading?.cityId === city.id ? city.label + ' · ' + Math.round(reading.temperature) + '°C' : '选择天气城市'}</summary>
    <form onSubmit={findCities}>
      <input aria-label="城市名" value={name} maxLength={80} onChange={event => setName(event.target.value)} />
      <button disabled={searching || name.trim().length < 2}>查询城市</button>
    </form>
    {cities.map(item => <button type="button" key={item.id} onClick={() => {
      selectCity(item)
      setCities([])
    }}>{item.label}</button>)}
    {city && <button type="button" onClick={() => { selectCity(null); setReading(null) }}>清除城市</button>}
    {city && reading?.cityId === city.id && <small>数据来自 <a href="https://open-meteo.com/">Open-Meteo</a></small>}
  </details>
}

function ConversationDrawer({ messages, busy, togglePin, jumpToMessage, drawer, searchInput, restoreMenuFocus }: {
  messages: Message[]
  busy: boolean
  togglePin: (message: Message) => void
  jumpToMessage: (id: string, button: HTMLButtonElement) => void
  drawer: React.RefObject<HTMLDetailsElement | null>
  searchInput: React.RefObject<HTMLInputElement | null>
  restoreMenuFocus: () => void
}) {
  const [query, setQuery] = useState('')
  const term = query.trim()
  const pattern = term ? new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu') : null
  const entries = messages.flatMap(message => {
    if (message.status !== 'complete') return []
    const match = pattern?.exec(message.content)
    if (pattern ? !match : !message.pinned) return []
    return [{ message, match }]
  }).reverse()
  entries.sort((left, right) => Number(Boolean(right.message.pinned)) - Number(Boolean(left.message.pinned)))

  return <details ref={drawer} className="history-drawer" onKeyDown={event => {
    if (event.key !== 'Escape' || !drawer.current?.open) return
    event.preventDefault()
    drawer.current.open = false
    restoreMenuFocus()
  }}>
    <summary>会话抽屉</summary>
    <div className="drawer-panel">
      <div className="drawer-search">
        <input ref={searchInput} type="search" aria-label="搜索聊天记录" placeholder="搜索聊天记录"
          autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" onClick={() => { setQuery(''); searchInput.current?.focus() }}>清空查找</button>}
      </div>
      {!entries.length && <p role="status">{term ? '未找到匹配的消息。' : '置顶的消息会显示在这里。'}</p>}
      <ul aria-label={term ? '搜索结果' : '置顶消息'}>
        {entries.map(({ message, match }) => {
          const before = match ? Array.from(message.content.slice(0, match.index)) : []
          const after = Array.from(message.content.slice(match ? match.index + match[0].length : 0))
          const tailLength = match ? 36 : 100
          return <li key={message.id}>
            <button type="button" onClick={event => jumpToMessage(message.id, event.currentTarget)}>{before.length > 24 && '…'}{before.slice(-24).join('')}{match && <mark>{match[0]}</mark>}
              {after.slice(0, tailLength).join('')}{after.length > tailLength && '…'}</button>
            <button type="button" disabled={busy} onClick={() => togglePin(message)}>
              {message.pinned ? '取消置顶' : '置顶'}
            </button>
          </li>
        })}
      </ul>
    </div>
  </details>
}

function ReplyActivity({ message, name = '角色' }: { message: Message; name?: string }) {
  return <details className="activity">
    <summary>回复过程</summary>
    <ol>
      <li>读取本次消息及 {message.contextCount} 条近期消息</li>
      {message.sourceCardId && <li>加入你选中的经历卡</li>}
      <li>生成并保存{name}的回复</li>
    </ol>
  </details>
}

/* ---------- 玄关宫格线性图标 ---------- */
function TileIcon({ kind }: { kind: 'cards' | 'rituals' | 'services' | 'avatar' }) {
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    {kind === 'cards' && <g {...stroke}><path d="M5 4.5h11.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5Z" /><path d="M7 9h8M7 12.5h8M7 16h5" /><path d="M16.5 4.5 19 3l.5 15" /></g>}
    {kind === 'rituals' && <g {...stroke}><path d="M12 3.5c2.2 0 3.8 1.9 3.8 4.2 0 2.5-1.7 4-1.7 4h-4.2c0 0-1.7-1.5-1.7-4C8.2 5.4 9.8 3.5 12 3.5Z" /><path d="M12 13v3.5" /><path d="M10 20.5c.6-.8 1.3-1.2 2-1.2s1.4.4 2 1.2" /></g>}
    {kind === 'services' && <g {...stroke}><path d="M4 12.5a8 8 0 0 1 16 0" /><path d="M4 12.5a8 8 0 0 0 16 0" /><path d="M12 12.5v-2" /><circle cx="12" cy="13" r="1" /><path d="M7 12.5v.5M17 12.5v.5" /></g>}
    {kind === 'avatar' && <g {...stroke}><circle cx="12" cy="8" r="3.5" /><path d="M5.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M15.5 4.5l.8 1.6 1.7.3-1.2 1.2.3 1.7-1.6-.8" /></g>}
  </svg>
}

/* ---------- 主题小铺 ---------- */
type ThemeId = 'night' | 'morning' | 'sakura' | 'cream' | 'mint'
type ThemeChoice = ThemeId | 'auto'
const THEMES: { id: ThemeChoice; name: string; hint: string; swatch: [string, string] }[] = [
  { id: 'auto', name: '跟随系统', hint: '昼纸夜海，自动换', swatch: ['#f4eddd', '#0e1526'] },
  { id: 'night', name: '夜航', hint: '深海电台的蓝', swatch: ['#0e1526', '#d9bc84'] },
  { id: 'morning', name: '晨间', hint: '晒过太阳的纸', swatch: ['#f4eddd', '#a1742c'] },
  { id: 'sakura', name: '樱雨', hint: '落在发梢的粉色', swatch: ['#241827', '#f2b7c6'] },
  { id: 'cream', name: '奶糖', hint: '含在嘴里的甜', swatch: ['#f6efe3', '#c47636'] },
  { id: 'mint', name: '薄荷', hint: '海边吹来的风', swatch: ['#e3f2ec', '#36b7a8'] },
]

function App() {
  const [screen, setScreen] = useState<'loading' | 'gate' | 'discover' | 'chat' | 'cards' | 'card' | 'me' | 'moments' | 'avatar' | 'services' | 'rituals' | 'interactions'>('loading')
  const [messages, setMessages] = useState<Message[]>([])
  const [interactionReturn, setInteractionReturn] = useState<'chat' | 'discover'>('chat')
  const [reactions, setReactions] = useState<Record<string, Reaction>>({})
  const [reactionBusy, setReactionBusy] = useState(false)
  useEffect(() => {
    if (screen !== 'chat') return
    let active = true
    void api<InteractionState>('interactions').then(state => { if (active) setReactions(state.reactions) }).catch(() => {})
    return () => { active = false }
  }, [screen])

  const [draft, setDraft] = useState(() => readStoredDraft('wanxin-draft'))
  // P0-1 草稿持久化：刷新/切页不丢正在写的字（发送后随清空一并移除）
  useEffect(() => { storeDraft('wanxin-draft', draft) }, [draft])
  const [queue, setQueue] = useState<QueuedMessage[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [city, setCity] = useState<City | null>(null)
  const [accessRequired, setAccessRequired] = useState(false)
  const [inviteToken, setInviteToken] = useState('')
  const [admissionNeeded, setAdmissionNeeded] = useState(false)
  const [weatherAvailable, setWeatherAvailable] = useState(false)
  const [characters, setCharacters] = useState<Character[]>([])
  const [character, setCharacter] = useState<Character | null>(null)
  const [pickedId, setPickedId] = useState('lin-zhou')
  const [theme, setTheme] = useState<ThemeChoice>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('wanxin-theme') : null
    if (saved && THEMES.some(item => item.id === saved)) return saved as ThemeChoice
    return new Date().getHours() >= 6 && new Date().getHours() < 12 ? 'morning' : 'night'
  })
  const [themeMenu, setThemeMenu] = useState(false)
  const themePanel = useRef<HTMLDivElement>(null)
  const themeTrigger = useRef<HTMLButtonElement>(null)
  // P0-5 深色跟随系统：「跟随系统」时按 prefers-color-scheme 在夜航/晨间间切换
  const [systemDark, setSystemDark] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const media = matchMedia('(prefers-color-scheme: dark)')
    const change = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  const effectiveTheme: ThemeId = theme === 'auto' ? (systemDark ? 'night' : 'morning') : theme
  useEffect(() => {
    document.body.dataset.theme = effectiveTheme
    try { localStorage.setItem('wanxin-theme', theme) } catch { /* 隐私模式下静默跳过 */ }
  }, [theme, effectiveTheme])
  const foyer = useRef<HTMLDivElement>(null)
  const [returnFromCards, setReturnFromCards] = useState<'chat' | 'discover'>('chat')
  const [failed, setFailed] = useState<Submission | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cards, setCards] = useState<Card[]>([])
  const [cardQuery, setCardQuery] = useState('')
  const cardSearch = useRef<HTMLInputElement>(null)
  const cardReturn = useRef({ top: 0, id: '', index: 0 })
  const restoreCardList = useRef(false)
  const cardGroups = groupCards(cards, cardQuery)
  const visibleCards = cardGroups.flatMap(group => group.cards)
  const [cardDraft, setCardDraft] = useState<CardDraft | null>(null)
  const [reference, setReference] = useState<Card | null>(null)
  const [notice, setNotice] = useState('')
  const [editingCard, setEditingCard] = useState(false)
  const originalCard = useRef<CardDraft | null>(null)
  const [sourceTarget, setSourceTarget] = useState<string | null>(null)
  const [highlighted, setHighlighted] = useState<string | null>(null)
  const chatMenu = useRef<HTMLDetailsElement>(null)
  const chatMenuTrigger = useRef<HTMLElement>(null)
  const conversationDrawer = useRef<HTMLDetailsElement>(null)
  const conversationSearch = useRef<HTMLInputElement>(null)
  const [messageMenu, setMessageMenu] = useState<string | null>(null)
  const menuMessage = useRef<string | null>(null)
  const restoreMessageFocus = useRef(false)
  const menuPanel = useRef<HTMLDivElement>(null)
  const menuTrigger = useRef<HTMLButtonElement | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const voiceRecognition = useRef<{ stop?: () => void; abort?: () => void } | null>(null)
  const chatHistory = useRef<HTMLElement>(null)
  const followingLatest = useRef(true)
  const [showLatest, setShowLatest] = useState(false)
  const [hasSearchReturn, setHasSearchReturn] = useState(false)
  const searchReturn = useRef<{ button: HTMLButtonElement; listTop: number } | null>(null)
  const sending = useRef(false)
  const [listening, setListening] = useState(false)
  const [bond, setBond] = useState<Bond | null>(null)
  const [home, setHome] = useState<Home | null>(null)
  const [avatarRaw, setAvatarRaw] = useState<Record<string, unknown> | null>()
  const [avatarImage, setAvatarImage] = useState<string | null>(null)
  const [defaultShots, setDefaultShots] = useState<Record<string, string>>({})
  const [services, setServices] = useState<ServiceItem[]>([])
  const [avatarReturn, setAvatarReturn] = useState<'me' | 'discover'>('me')
  // v3 造型包形象：旧 v1/v2 捏捏配置自动迁移到角色默认造型包
  const avatarV3 = useMemo<AvatarConfigV3>(() => {
    const cid = isCharacterId(character?.id) ? character.id : 'lin-zhou'
    if (avatarRaw && avatarRaw.version === 3) return coerceV3(avatarRaw, cid)
    return defaultConfigV3(cid)
  }, [avatarRaw, character?.id])
  const serviceHint = screen === 'chat' && !busy ? detectServiceHint(draft, services) : null
  const reloadHome = () => {
    void api<Home>('home').then(result => { setHome(result); setBond(result.bond) }).catch(() => {})
  }
  useEffect(() => {
    if (screen !== 'discover' && screen !== 'me' && screen !== 'moments') return
    reloadHome()
  }, [screen])

  async function load() {
    setError('')
    try {
      const session = await api<{ threadId: string | null; character?: string; characters?: Character[]; weatherAvailable?: boolean; accessRequired?: boolean }>('session')
      setAccessRequired(!!session.accessRequired)
      setWeatherAvailable(!!session.weatherAvailable)
      if (session.characters?.length) {
        setCharacters(session.characters)
        const current = session.character ? session.characters.find(item => item.name === session.character) : undefined
        setCharacter(current ?? session.characters[0] ?? null)
        setPickedId(current?.id ?? 'lin-zhou')
      }
      setScreen(session.threadId ? 'discover' : 'gate')
      if (session.threadId) {
        void api<{ config: Record<string, unknown> | null }>('avatar')
          .then(({ config }) => setAvatarRaw(config)).catch(() => setAvatarRaw(null))
        void fetchServices(api).then(setServices).catch(() => {})
      }
    } catch {
      setError('暂时无法连接，请重试。')
    }
  }

  useEffect(() => { void load() }, [])
  // 仅为展示头像的页面生成快照。
  const avatarReady = avatarRaw !== undefined
  const showAvatarSnapshot = avatarReady && (screen === 'discover' || screen === 'chat' || screen === 'me' || screen === 'moments')
  useEffect(() => {
    const cid = character?.id
    if (!showAvatarSnapshot || !isCharacterId(cid)) return
    let active = true
    const timer = window.setTimeout(() => {
      const pack = CHARACTER_PACKS[cid].find(p => p.id === avatarV3.packId) ?? CHARACTER_PACKS[cid][0]
      void renderPackSnapshot(pack, avatarV3, 256, effectiveTheme as AtmosphereKey).then(url => {
        if (active && url) setAvatarImage(url)
      })
    }, 160)
    return () => { active = false; window.clearTimeout(timer) }
  }, [avatarV3, effectiveTheme, character?.id, showAvatarSnapshot])
  // 门页三角色默认形象快照（按角色 + 主题缓存）
  useEffect(() => {
    if (screen !== 'gate' || !characters.length) return
    let active = true
    void Promise.all(characters.map(async item => {
      if (!isCharacterId(item.id)) return [item.id, ''] as const
      const config = defaultConfigV3(item.id)
      const pack = CHARACTER_PACKS[item.id][0]
      return [item.id, await renderPackSnapshot(pack, config, 256, effectiveTheme as AtmosphereKey)] as const
    })).then(entries => {
      if (active) setDefaultShots(Object.fromEntries(entries.filter(([, url]) => url)))
    })
    return () => { active = false }
  }, [characters, effectiveTheme, screen])
  const avatarNode = (size: number, glow = false) => avatarImage
    ? <img className={'avatar av3-photo' + (glow ? ' glow' : '')} src={avatarImage} width={size} height={size} alt="" aria-hidden="true" />
    : <Avatar config={CHARACTER_DEFAULT_AVATAR[character?.id ?? 'lin-zhou'] ?? FALLBACK_AVATAR} size={size} glow={glow} />
  function trackChatPosition() {
    const history = chatHistory.current
    if (!history) return
    const atLatest = history.scrollHeight - history.clientHeight - history.scrollTop < 36
    followingLatest.current = atLatest
    setShowLatest(!atLatest)
  }

  function scrollToLatest() {
    followingLatest.current = true
    setShowLatest(false)
    if (chatHistory.current) chatHistory.current.scrollTop = chatHistory.current.scrollHeight
  }

  function jumpFromSearch(id: string, button: HTMLButtonElement) {
    searchReturn.current = { button, listTop: button.closest('ul')?.scrollTop ?? 0 }
    setHasSearchReturn(true)
    if (conversationDrawer.current) conversationDrawer.current.open = false
    setSourceTarget(id)
  }

  function returnToSearch() {
    const saved = searchReturn.current
    if (!conversationDrawer.current || !saved) return
    conversationDrawer.current.open = true
    if (saved.button.isConnected) {
      const list = saved.button.closest('ul')
      if (list) list.scrollTop = saved.listTop
      saved.button.focus({ preventScroll: true })
    } else conversationSearch.current?.focus()
  }

  function closeSearchReturn() {
    searchReturn.current = null
    setHasSearchReturn(false)
  }

  useEffect(() => {
    if (screen !== 'chat' || !chatHistory.current) return
    if (sourceTarget) {
      const element = document.getElementById('message-' + sourceTarget)
      if (element) {
        const history = chatHistory.current
        const bubble = element.getBoundingClientRect()
        const viewport = history.getBoundingClientRect()
        history.scrollTop += bubble.top - viewport.top - (viewport.height - Math.min(bubble.height, viewport.height)) / 2
        trackChatPosition()
        element.focus({ preventScroll: true })
        setHighlighted(sourceTarget)
      } else setNotice('这段来源消息暂时不在可用记录中，无法定位。')
      setSourceTarget(null)
    } else if (followingLatest.current) scrollToLatest()
  }, [messages, screen, busy, sourceTarget])
  useEffect(() => {
    if (!highlighted) return
    const timer = window.setTimeout(() => setHighlighted(null), 3200)
    return () => window.clearTimeout(timer)
  }, [highlighted])
  useEffect(() => {
    if (screen === 'card') document.getElementById('card-heading')?.focus()
    if (screen === 'chat' && !busy && restoreMessageFocus.current && menuMessage.current) {
      document.getElementById('message-' + menuMessage.current)?.querySelector<HTMLButtonElement>('.message-trigger')?.focus()
      restoreMessageFocus.current = false
    }
  }, [screen, busy])

  useEffect(() => {
    if (screen !== 'cards' || busy || !restoreCardList.current) return
    restoreCardList.current = false
    const saved = cardReturn.current
    const target = document.getElementById('card-' + saved.id) ||
      document.getElementById('card-' + (visibleCards[Math.min(saved.index, visibleCards.length - 1)]?.id ?? ''))
    if (target) {
      target.focus({ preventScroll: true })
      window.scrollTo({ top: saved.top, behavior: 'auto' })
    } else {
      cardSearch.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
  }, [screen, busy, cards, cardQuery])

  function closeMessageMenu(restoreFocus = false) {
    setMessageMenu(null)
    if (restoreFocus) menuTrigger.current?.focus()
  }

  useEffect(() => {
    if (!messageMenu) return
    menuPanel.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    function outside(event: PointerEvent) {
      if (!menuPanel.current?.contains(event.target as Node) && !menuTrigger.current?.contains(event.target as Node)) closeMessageMenu()
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); closeMessageMenu(true) }
      if (event.key === 'Tab') closeMessageMenu()
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        menuPanel.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', keyboard)
    }
  }, [messageMenu])

  useEffect(() => {
    if (!themeMenu) return
    function outside(event: PointerEvent) {
      if (!themePanel.current?.contains(event.target as Node) && !themeTrigger.current?.contains(event.target as Node)) setThemeMenu(false)
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); setThemeMenu(false); themeTrigger.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', keyboard)
    }
  }, [themeMenu])

  function accessError(error: unknown) {
    if (error instanceof ApiError && error.code === 'invitation_required') {
      setAccessRequired(true)
      setAdmissionNeeded(true)
    }
  }

  async function confirmAge() {
    setBusy(true)
    setError('')
    try {
      const chosen = characters.find(item => item.id === pickedId)
      const session = await api<{ weatherAvailable?: boolean; character?: string }>('session', { adult: true, inviteToken: inviteToken || undefined, characterId: chosen?.id })
      setWeatherAvailable(!!session.weatherAvailable)
      setCharacter(chosen ?? null)
      setAvatarRaw(null)
      setAvatarImage(null)
      setAdmissionNeeded(false)
      setScreen('discover')
    } catch (error) {
      setError(error instanceof ApiError ? error.message : '暂时无法确认，请重试。')
    } finally {
      setInviteToken('')
      setBusy(false)
    }
  }

  async function openChat(sourceMessageId?: string) {
    closeMessageMenu()
    setBusy(true)
    setError('')
    try {
      const history = await api<{ messages: Message[] }>('thread')
      const restored = history.messages
      if (failed) {
        const existing = restored.find(message => message.role === 'user' && message.requestId === failed.requestId)
        if (existing?.status === 'complete') {
          setQueue(previous => previous.filter(item => !failed.queuedIds?.includes(item.id)))
          setFailed(null)
        } else if (!existing) {
          restored.push({ id: failed.requestId, role: 'user', content: failed.text, requestId: failed.requestId, status: 'failed' })
        }
      }
      setMessages(restored)
      setNotice('')
      setHighlighted(null)
      followingLatest.current = !sourceMessageId
      setShowLatest(false)
      closeSearchReturn()
      setSourceTarget(sourceMessageId ?? null)
      setScreen('chat')
      return true
    } catch (error) {
      accessError(error)
      setError(error instanceof ApiError ? error.message : '暂时无法打开聊天，请重试。')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function send(submission: Submission) {
    if (sending.current) return
    sending.current = true
    if (conversationDrawer.current) conversationDrawer.current.open = false
    closeSearchReturn()
    followingLatest.current = true
    setBusy(true)
    setError('')
    setFailed(null)
    setHighlighted(null)
    setMessages(previous => previous.some(message => message.requestId === submission.requestId) ? previous : [
      ...previous,
      { id: submission.requestId, role: 'user', content: submission.text, requestId: submission.requestId, sourceCardId: submission.sourceCardId, status: 'pending' },
    ])
    try {
      const { queuedIds, ...payload } = submission
      const result = await api<{ messages: Message[] }>('messages', payload)
      setQueue(previous => previous.filter(item => !queuedIds?.includes(item.id)))
      setMessages(result.messages)
      setReference(null)
      setDraft(previous => previous === submission.text ? '' : previous)
    } catch (error) {
      if (submission.sourceCardId && error instanceof ApiError && error.status === 404) {
        setMessages(previous => previous.filter(message => message.id !== submission.requestId))
        if (!submission.queuedIds) setDraft(submission.text)
        setError(reference ? '经历卡已不可用，移除引用后可以继续发送。' : '经历卡已不可用，可以继续发送这条消息。')
        return
      }
      setMessages(previous => previous.map(message => message.role === 'user' && message.requestId === submission.requestId
        ? { ...message, status: 'failed' }
        : message))
      setFailed(submission)
      if (!submission.queuedIds) setDraft(submission.text)
      accessError(error)
      const retry = error instanceof ApiError && error.retryAfter ? `（请至少等待 ${error.retryAfter} 秒）` : ''
      setError(error instanceof ApiError && error.code ? error.message + retry : '回复暂未送达，可以手动重试这条消息。')
    } finally {
      setBusy(false)
      sending.current = false
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || editing || Array.from(text).length > 1000 || failed || sending.current) return
    setDraft('')
    const sourceCardId = reference?.id
    void send({ requestId: newRequestId(), text, sourceCardId })
  }

  function enqueue() {
    const text = draft.trim()
    if (!text || busy || failed) return
    const id = editing ?? newRequestId()
    setQueue(previous => editing
      ? previous.map(item => item.id === editing ? { id, text } : item)
      : [...previous, { id, text }])
    setEditing(null)
    setDraft('')
  }

  /* ---------- 语音输入（Web Speech API） ----------
   * 连续识别 + 实时中间结果；再次点击可手动停止；错误按类型提示；
   * 非安全上下文（HTTP 非localhost）浏览器禁止麦克风，给出明确解释。
   * 仅写入 draft，与手动输入共用同一入口，不影响发送/队列逻辑。 */
  function startVoice() {
    // 正在听：本次点击视为手动停止
    if (listening) {
      try { voiceRecognition.current?.stop?.() } catch { /* 已停止则忽略 */ }
      return
    }
    const Ctor = (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
    const Recognition = Ctor.SpeechRecognition || Ctor.webkitSpeechRecognition
    if (!window.isSecureContext) {
      setError('当前通过 HTTP 访问，浏览器不允许使用麦克风。正式域名（HTTPS）上线后即可语音，暂时请打字输入。')
      return
    }
    if (!Recognition) { setError('当前浏览器不支持语音输入，可以手动输入。'); return }
    setError('')
    setListening(true)
    const recognition = new Recognition()
    voiceRecognition.current = recognition
    recognition.lang = 'zh-CN'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    // 基线：语音开始时已有的文字；final 结果累积进基线，interim 只实时展示
    let base = draft
    const finish = () => { setListening(false); voiceRecognition.current = null; window.clearTimeout(watchdog) }
    const watchdog = window.setTimeout(() => {
      try { recognition.abort() } catch { /* 忽略 */ }
      setListening(false); voiceRecognition.current = null
      setError('语音输入没有响应，可以再试一次。')
    }, 20000)
    recognition.onresult = (event: { resultIndex?: number; results?: ArrayLike<{ isFinal?: boolean; length: number; [index: number]: { transcript?: string } | undefined }> }) => {
      window.clearTimeout(watchdog)
      let finalText = '', interim = ''
      for (let index = event.resultIndex ?? 0; index < (event.results?.length ?? 0); index++) {
        const result = event.results?.[index]
        const piece = (result?.[0]?.transcript ?? '').trim()
        if (!piece) continue
        if (result?.isFinal) finalText += piece
        else interim += piece
      }
      if (finalText) base = (base ? base + ' ' : '') + finalText.trim()
      const shown = [base, interim.trim()].filter(Boolean).join(' ')
      setDraft(shown ? Array.from(shown).slice(0, 1000).join('') : '')
    }
    recognition.onerror = (event: { error?: string }) => {
      const code = event?.error ?? ''
      const hint = code === 'not-allowed' || code === 'service-not-allowed'
        ? '浏览器拒绝了麦克风权限。可以在地址栏权限设置里允许麦克风后重试。'
        : code === 'no-speech' ? '没有听到声音，靠近一点再说一次试试。'
        : code === 'audio-capture' ? '没有找到可用的麦克风设备。'
        : code === 'network' ? '语音服务网络异常，稍后再试。'
        : code === 'aborted' ? ''
        : '语音输入遇到问题，可以再试一次。'
      if (hint) setError(hint)
      if (code !== 'aborted') setListening(false)
      voiceRecognition.current = null
      window.clearTimeout(watchdog)
    }
    recognition.onend = finish
    try { recognition.start() } catch {
      finish()
      setError('语音输入未能启动，可以手动输入。')
    }
  }

  function sendQueued(items: QueuedMessage[]) {
    if (!items.length || busy || failed || editing) return
    const text = items.map(item => item.text).join('\n')
    if (Array.from(text).length > 1000) {
      setError('合并后的消息超过 1000 字，请分开发送。')
      return
    }
    void send({ requestId: newRequestId(), text, sourceCardId: reference?.id, queuedIds: items.map(item => item.id) })
  }

  async function cardAction(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try { await action() } catch (error) {
      accessError(error)
      setError(error instanceof ApiError ? error.message : '操作暂时无法完成，请重试。')
    } finally { setBusy(false) }
  }

  async function showCards(restore = false) {
    const result = await api<{ cards: Card[] }>('cards')
    setCards(result.cards)
    if (!restore) cardReturn.current = { top: 0, id: '', index: 0 }
    restoreCardList.current = true
    setScreen('cards')
  }

  async function previewCard(message: Message) {
    const fallback = {
      sourceMessageId: message.id,
      title: Array.from(message.content.trim()).slice(0, 24).join(''),
      body: Array.from(message.content).slice(0, 1000).join(''),
      createdAt: new Date().toISOString(),
      sourceContent: message.content,
    }
    setEditingCard(true)
    setCardDraft(fallback)
    setScreen('card')
    try {
      const preview = await api<Pick<Card, 'title' | 'body' | 'createdAt'>>('card-preview', { sourceMessageId: message.id })
      setCardDraft({ ...fallback, ...preview })
    } catch (error) {
      accessError(error)
      setNotice('预览生成失败，可以用原文编辑后收藏。')
    }
  }

  async function saveCard(event: FormEvent) {
    event.preventDefault()
    if (!cardDraft || busy) return
    const { id, title, body, sourceMessageId } = cardDraft
    await cardAction(async () => {
      const result = await api<{ card: Card }>(id ? 'cards/' + id : 'cards',
        { title, body, sourceMessageId }, id ? 'PATCH' : 'POST')
      setCardDraft({ ...result.card, sourceContent: result.card.sourceContent ?? '' })
      setEditingCard(false)
      setCards(previous => [result.card, ...previous.filter(card => card.id !== result.card.id)])
      setNotice(id ? '已保存修改' : '已存入共同经历')
    })
  }

  async function continueFromCard() {
    if (!cardDraft?.id) return
    await cardAction(async () => {
      const result = await api<{ card: Card }>('cards/' + cardDraft.id)
      if (await openChat()) {
        setReference(result.card)
        input.current?.focus()
      }
    })
  }

  async function leaveCard() {
    if (screen === 'card' && cardDraft?.id) await cardAction(() => showCards(true))
    else if (screen === 'cards' && returnFromCards === 'discover') setScreen('discover')
    else {
      restoreMessageFocus.current = screen === 'card'
      if (await openChat()) setCardDraft(null)
    }
  }

  async function clearSession() {
    if (!window.confirm(`清除与${character?.name ?? '角色'}的聊天记录和全部共同经历？`) ||
        !window.confirm('清除后无法恢复。确认清除？')) return
    storeDraft('wanxin-draft', '')
    await cardAction(async () => {
      await api('session', undefined, 'DELETE')
      setMessages([])
      setReactions({})
      setCards([])
      setCardQuery('')
      cardReturn.current = { top: 0, id: '', index: 0 }
      restoreCardList.current = false
      setCardDraft(null)
      setReference(null)
      setFailed(null)
      setDraft('')
      setQueue([])
      setEditing(null)
      setCity(null)
      setAvatarRaw(undefined)
      setAvatarImage(null)
      setScreen('gate')
    })
  }

  async function togglePin(message: Message) {
    if (busy || sending.current) return
    setBusy(true)
    setError('')
    try {
      const result = await api<{ messages: Message[] }>('pins/' + message.id, undefined, message.pinned ? 'DELETE' : 'PUT')
      const updated = result.messages.find(item => item.id === message.id)
      setMessages(previous => previous.map(item => item.id === message.id ? { ...item, pinned: updated?.pinned } : item))
    } catch (error) {
      accessError(error)
      setError(error instanceof ApiError ? error.message : '暂时无法更新置顶，请重试。')
    } finally {
      setBusy(false)
    }
  }

  function openInteractions(from: 'chat' | 'discover') {
    setInteractionReturn(from)
    setError('')
    setScreen('interactions')
  }

  async function reactToMessage(id: string, reaction: Reaction | null) {
    setReactionBusy(true)
    try {
      await api('interactions', { action: 'react', id, reaction })
      setReactions(previous => {
        const next = { ...previous }
        if (reaction) next[id] = reaction
        else delete next[id]
        return next
      })
    } catch (failure) {
      accessError(failure)
      setError(failure instanceof Error ? failure.message : '暂时无法回应，请重试。')
    } finally { setReactionBusy(false) }
  }

  const showAdmission = admissionNeeded && screen !== 'gate'
  return <main data-theme={effectiveTheme} className={screen === 'chat' ? 'shell chat' : 'shell discovery'}>
    {screen === 'chat' ? <>
      <header className="chat-header">
        <button type="button" disabled={busy} onClick={() => { setError(''); setScreen('discover') }}>返回</button>
        <div className="chat-who"><span className="chat-who-stage">{avatarReady && isCharacterId(character?.id)
          ? <LiveStage characterId={character.id} config={avatarV3} atmosphere={effectiveTheme as AtmosphereKey} talking={busy} parallax={0} className="av25-chat-head" />
          : avatarNode(38)}</span><span><strong>{character?.name ?? '角色'}</strong><small>AI 虚构角色</small></span></div>
        <button type="button" disabled={busy} onClick={() => { setReturnFromCards('chat'); void cardAction(showCards) }} className="icon-btn" aria-label="共同经历" title="共同经历"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="6.5" width="17" height="12" rx="2.5" /><path d="m4.5 8.5 7.5 5.5 7.5-5.5" /></svg></button>
        <details ref={chatMenu} className="chat-menu"><summary ref={chatMenuTrigger}>菜单</summary>
          <div className="chat-menu-panel">
            <button type="button" onClick={() => {
              if (chatMenu.current) chatMenu.current.open = false
              if (conversationDrawer.current) conversationDrawer.current.open = true
              conversationSearch.current?.focus()
            }}>查找聊天记录</button>
            <button type="button" disabled={busy} onClick={() => void clearSession()}>清除会话</button>
          </div>
        </details>
      </header>
      <section ref={chatHistory} onScroll={trackChatPosition} tabIndex={-1} className="history" aria-label="聊天记录"><p className="history-intro">{character?.scene ?? '深夜 · 想说的话，这里都听得到'}</p>
        <ConversationDrawer messages={messages} busy={busy} togglePin={message => void togglePin(message)}
          jumpToMessage={jumpFromSearch} drawer={conversationDrawer} searchInput={conversationSearch}
          restoreMenuFocus={() => chatMenuTrigger.current?.focus()} />
        {messages.map(message => <div className={'bubble-wrap ' + message.role} key={message.id}>
          {message.role === 'assistant' && <span className="bubble-avatar" aria-hidden="true">{avatarNode(30, true)}</span>}
          <div id={'message-' + message.id} tabIndex={-1} className={'bubble ' + message.role + (highlighted === message.id ? ' source-highlight' : '')}>
            {message.content}
            {message.status === 'complete' && <button type="button" className="bubble-copy" disabled={busy}
              onClick={() => { void copyText(message.content).then(done => setNotice(done ? '已复制这句话。' : '复制没有成功，可以长按气泡手动选择文字。')) }}>复制</button>}
            {message.role === 'assistant' && message.status === 'complete' && <MessageReaction value={reactions[message.id]}
              disabled={reactionBusy || busy} onChange={reaction => void reactToMessage(message.id, reaction)}
              onContinue={() => input.current?.focus()} />}
            {message.contextCount != null && <ReplyActivity message={message} name={character?.name} />}
            {message.role === 'user' && message.status === 'complete' && <div className="message-tools">
              <button type="button" className="message-trigger" aria-label="消息操作" aria-haspopup="menu"
                aria-expanded={messageMenu === message.id} aria-controls={messageMenu === message.id ? 'message-menu' : undefined}
                disabled={busy} onClick={event => {
                  menuMessage.current = message.id
                  menuTrigger.current = event.currentTarget
                  setMessageMenu(messageMenu === message.id ? null : message.id)
                }}>···</button>
              {messageMenu === message.id && <div className="message-popover" id="message-menu" role="menu" aria-label="消息操作" ref={menuPanel}>
                <button type="button" role="menuitem" onClick={() => {
                  closeMessageMenu()
                  void copyText(message.content).then(done => setNotice(done ? '已复制这句话。' : '复制没有成功，可以长按气泡手动选择文字。'))
                }}>复制消息</button>
                <button type="button" role="menuitem" onClick={() => {
                  closeMessageMenu()
                  void cardAction(() => previewCard(message))
                }}>做成经历卡</button>
              </div>}
            </div>}
            {message.role === 'user' && message.status !== 'complete' && message.requestId && !busy &&
              <button type="button" onClick={() => void send(failed?.requestId === message.requestId ? failed : { requestId: message.requestId!, text: message.content, sourceCardId: message.sourceCardId })}>重试</button>}
          </div>
        </div>)}
        {busy && <div className="bubble-wrap assistant typing" role="status" aria-label="正在写回信">
          <span className="bubble-avatar" aria-hidden="true">{avatarNode(30, true)}</span>
          <div className="bubble assistant typing-bubble" aria-hidden="true"><span className="typing-dots"><i /><i /><i /></span>正在写回信…</div>
        </div>}
        {!busy && (failed || messages.at(-1)?.role === 'assistant') &&
          <p role="status" className="chat-status">{failed ? '回复失败' : '回复已收到'}</p>}
      </section>
      <div className="composer">
        <button className="secondary interaction-entry" type="button" disabled={busy}
          onClick={() => openInteractions('chat')}>一起做点什么</button>
        {(hasSearchReturn || showLatest) && <div className="chat-navigation" aria-label="聊天导航">
          {hasSearchReturn && <button type="button" className="secondary" onClick={returnToSearch}>返回搜索结果</button>}
          {showLatest && <button type="button" className="secondary" onClick={() => {
            if (conversationDrawer.current) conversationDrawer.current.open = false
            closeSearchReturn()
            setHighlighted(null)
            scrollToLatest()
            chatHistory.current?.focus({ preventScroll: true })
          }}>回到最新</button>}
        </div>}
        {!messages.some(message => message.role === 'user') && <div className="suggestions">
          {(character?.suggestions ?? []).map(([label, text]) => <button key={label} type="button" onClick={() => { setDraft(text); input.current?.focus() }}>{label}</button>)}
        </div>}
        {error && <p role="alert">{error}</p>}
      {showAdmission && <button type="button" onClick={() => setScreen('gate')}>重新确认邀请</button>}
        {notice && <p role="status">{notice}</p>}
        {serviceHint && <div className="service-hint">
          <span>听起来和{serviceHint.name}有关，顺手打开？</span>
          <button type="button" disabled={busy} onClick={() => openService(serviceHint)}>打开{serviceHint.name}</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => { setDraft(''); setScreen('services') }}>服务面板</button>
        </div>}
        {reference && <div className="reference">
          <span>引用：{reference.title}</span>
          <button type="button" disabled={busy} onClick={() => {
            setReference(null)
            if (failed?.sourceCardId) {
              if (!failed.queuedIds) setDraft(failed.text)
              setFailed(null)
            }
            setError('')
          }}>移除引用</button>
        </div>}
        {queue.length > 0 && <section className="queue" aria-label="待发碎语">
          <small>待发碎语 · 刷新页面会清空</small>
          <ul>{queue.map(item => <li key={item.id}>
            <span>{item.text}</span>
            <button disabled={busy || !!failed || !!editing} onClick={() => sendQueued([item])}>发送</button>
            <button disabled={busy || !!failed || !!editing || !!draft.trim()} onClick={() => {
              setEditing(item.id)
              setDraft(item.text)
              input.current?.focus()
            }}>编辑</button>
            <button disabled={busy || !!failed || !!editing} onClick={() => setQueue(previous => previous.filter(entry => entry.id !== item.id))}>删除</button>
          </li>)}</ul>
          {queue.length > 1 && <button disabled={busy || !!failed || !!editing} onClick={() => sendQueued(queue)}>合并发送</button>}
        </section>}
        <form onSubmit={submit}>
          <textarea ref={input} aria-label="消息" placeholder="说说你想聊的事" rows={2} value={draft}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                event.preventDefault()
                enqueue()
              }
            }}
            onChange={event => setDraft(Array.from(event.target.value).slice(0, 1000).join(''))} />
          <button type="button" className="voice" disabled={busy} onClick={startVoice}
            aria-label={listening ? '停止语音输入' : '语音输入'} title={listening ? '点击停止录音' : '语音输入'}>{listening ? '■ 停止' : '语音'}</button>
          <button disabled={busy || !draft.trim() || !!failed} type="button" onClick={enqueue}>{editing ? '保存' : '待发'}</button>
          {editing
            ? <button type="button" onClick={() => { setEditing(null); setDraft('') }}>取消</button>
            : <button disabled={busy || !draft.trim() || !!failed} type="submit" className="send-btn" aria-label="发送"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 3.5 10.5 14" /><path d="M21 3.5 14 21.5l-3.5-7.5L3 10.5 21 3.5Z" /></svg></button>}
        </form>
      </div>
    </> : screen === 'cards' || screen === 'card' ? <section className="album">
      <header className={screen === 'cards' ? 'album-actions with-eyebrow' : 'album-actions'}>
        <button className="secondary" disabled={busy} onClick={() => void leaveCard()}>{screen === 'card' && !cardDraft?.id ? '取消预览' : '返回'}</button>
        <div className="eyebrow-block">
          {screen === 'cards' && <p className="eyebrow">河灯航程</p>}
          <h1 id="card-heading" tabIndex={-1}>{screen === 'cards' ? '共同经历' : cardDraft?.id ? '经历卡' : '预览经历卡'}</h1>
        </div>
      </header>
      {screen === 'cards' && <>
        <div className="card-search">
          <label htmlFor="card-search">寻找一个片段</label>
          <div><input id="card-search" ref={cardSearch} type="search" autoComplete="off" disabled={busy}
            value={cardQuery} placeholder="搜索标题或正文" onChange={event => setCardQuery(event.target.value)} />
            {cardQuery.length > 0 && <button className="secondary" type="button" disabled={busy} onClick={() => {
              setCardQuery('')
              cardSearch.current?.focus()
            }}>清空搜索</button>}
          </div>
        </div>
        <p className="card-count" role="status">{cardQuery.trim() ? `找到 ${visibleCards.length} 段共同经历` : `共 ${cards.length} 段共同经历`}</p>
        {cards.length === 0 && <div className="empty-state"><span className="lantern dim" aria-hidden="true" /><span className="lantern dim" aria-hidden="true" /><span className="lantern dim" aria-hidden="true" /><p className="muted">这里会收好你与{character?.name ?? '角色'}的片段。<br />回到聊天，选择想留下的消息做成经历卡。</p></div>}
        {cards.length > 0 && visibleCards.length === 0 && <p className="muted">没有找到这个片段，换个关键词或清空搜索试试。</p>}
        {cardGroups.map(group => <section className="card-month" aria-label={group.label} key={group.key}>
          <h2>{group.label}<small>{group.cards.length} 段</small></h2>
          <div className="lantern-river">
          {group.cards.map(card => <button className="card-list-item" id={'card-' + card.id} key={card.id} disabled={busy}
            onClick={() => {
              cardReturn.current = { top: window.scrollY, id: card.id, index: visibleCards.findIndex(item => item.id === card.id) }
              restoreCardList.current = true // Also restore focus if the detail request fails.
              void cardAction(async () => {
                const result = await api<{ card: Card }>('cards/' + card.id)
                setCardDraft({ ...result.card, sourceContent: result.card.sourceContent ?? '' })
                setEditingCard(false)
                setScreen('card')
                window.scrollTo({ top: 0, behavior: 'auto' })
              })
            }}>
            <strong><span className="lantern" aria-hidden="true" />{card.title}</strong><small>{Number.isFinite(Date.parse(card.createdAt)) ? new Date(card.createdAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '日期未知'}</small>
            <span>{card.body}</span>
          </button>)}
          </div>
        </section>)}
      </>}
      {screen === 'card' && cardDraft && <form className="card-form" onSubmit={saveCard}>
        <small><span className="lantern" aria-hidden="true" />{new Date(cardDraft.createdAt).toLocaleDateString('zh-CN')}</small>
        {editingCard ? <><label>标题<input required maxLength={60} disabled={busy} value={cardDraft.title}
          onChange={event => setCardDraft({ ...cardDraft, title: event.target.value })} /></label>
        <label>正文<textarea required maxLength={1000} rows={4} disabled={busy} value={cardDraft.body}
          onChange={event => setCardDraft({ ...cardDraft, body: event.target.value })} /></label>
        </> : <><p className="scene">与你 · 共同经历</p><h2>{cardDraft.title}</h2><p className="letter-body">{cardDraft.body}</p></>}
        <details><summary>来源原文</summary><p>{cardDraft.sourceContent || '来源原文暂不可用。'}</p></details>
        <div className="album-actions">
          {editingCard && <button type="submit" disabled={busy || !cardDraft.title.trim() || !cardDraft.body.trim()}>
            {cardDraft.id ? '保存修改' : '收藏'}
          </button>}
          {editingCard && cardDraft.id && <button type="button" className="secondary" disabled={busy} onClick={() => {
            setCardDraft(originalCard.current)
            setEditingCard(false)
          }}>取消修改</button>}
          {!editingCard && <button type="button" className="secondary" disabled={busy} onClick={() => void openChat(cardDraft.sourceMessageId)}>查看来源</button>}
          {!editingCard && cardDraft.id && <button type="button" className="secondary" disabled={busy} onClick={() => {
            originalCard.current = { ...cardDraft }
            setEditingCard(true)
            window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.card-form input')?.focus())
          }}>编辑</button>}
          {cardDraft.id && !editingCard && <>
            <button type="button" disabled={busy} onClick={() => void continueFromCard()}>从这里继续聊</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => {
              if (!window.confirm('删除这张经历卡？')) return
              void cardAction(async () => {
                await api('cards/' + cardDraft.id, undefined, 'DELETE')
                if (reference?.id === cardDraft.id) setReference(null)
                setCards(previous => previous.filter(card => card.id !== cardDraft.id))
                setCardDraft(null)
                restoreCardList.current = true
                setScreen('cards')
                await showCards(true)
              })
            }}>删除卡片</button>
          </>}
        </div>
      </form>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {showAdmission && <button type="button" onClick={() => setScreen('gate')}>重新确认邀请</button>}
    </section> : <>
      <div className="brand"><span className="brand-mark">晚信<svg className="brand-moon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg></span><small>把今晚，慢慢说给我听</small></div>
      {screen === 'loading' && (error ? <button onClick={() => void load()}>重试</button> : <p role="status">正在打开晚信…</p>)}
      {screen === 'gate' && <section className="intro">
        <h1>欢迎来到晚信</h1><p>晚信面向成年人。你将与 AI 虚构角色对话。</p>
        {characters.length > 0 && <fieldset className="character-pick">
          <legend>选择今晚想见的人</legend>
          {characters.map(item => <label key={item.id} className={'character-option' + (pickedId === item.id ? ' active' : '')}>
            <input type="radio" name="character" checked={pickedId === item.id} onChange={() => setPickedId(item.id)} />
            <span className="pick-avatar" aria-hidden="true">{defaultShots[item.id]
              ? <img className="avatar av3-photo" src={defaultShots[item.id]} width={44} height={44} alt="" aria-hidden="true" />
              : <Avatar config={CHARACTER_DEFAULT_AVATAR[item.id] ?? FALLBACK_AVATAR} size={44} />}</span>
            <span className="pick-text"><strong>{item.name}</strong><small>{item.scene}</small></span>
            <span className="pick-dot" aria-hidden="true" />
          </label>)}
        </fieldset>}
        {accessRequired && <label className="invite-input">邀请码<span className="invite-field"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg><input type="password" aria-label="邀请码" autoComplete="off" maxLength={256}
          value={inviteToken} onChange={event => setInviteToken(event.target.value)} placeholder="只可兑换一次" /></span></label>}
        {accessRequired && <p className="footnote">邀请码仅可兑换一次。清除会话或丢失浏览器身份后，请联系邀请人补发。</p>}
        <button disabled={busy || (accessRequired && !inviteToken.trim())} onClick={() => void confirmAge()}>我已年满 18 岁</button>
      </section>}
      {screen === 'discover' && <section className="intro">
        <div className="foyer-heading">
          <p>{new Date().getHours() < 6 ? '夜深了' : new Date().getHours() < 12 ? '早上好' : new Date().getHours() < 18 ? '下午好' : '晚上好'} · 今晚节目单</p>
          <div className="theme-entry">
            <button ref={themeTrigger} onClick={() => setThemeMenu(value => !value)} className="icon-btn theme-toggle" aria-label="主题小铺" aria-haspopup="menu" aria-expanded={themeMenu} title="主题小铺">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.9-.9 1.6-1.8-.2-1 .5-1.7 1.5-1.7h1.4a4.5 4.5 0 0 0 4.5-4.5C20 7.8 16.5 3 12 3Z" /><circle cx="7.6" cy="11" r="1" fill="currentColor" stroke="none" /><circle cx="10.6" cy="7.6" r="1" fill="currentColor" stroke="none" /><circle cx="15" cy="7.6" r="1" fill="currentColor" stroke="none" /><circle cx="17.2" cy="11.2" r="1" fill="currentColor" stroke="none" /><circle cx="9.2" cy="14.8" r="1" fill="currentColor" stroke="none" /></svg>
            </button>
            {themeMenu && <div className="theme-panel" role="menu" aria-label="选择主题" ref={themePanel}>
              <p className="theme-panel-title">主题小铺</p>
              <p className="theme-panel-sub">挑一个今晚的心情</p>
              {THEMES.map(item => (
                <button type="button" role="menuitemradio" key={item.id} className={'theme-option' + (theme === item.id ? ' active' : '')}
                  aria-checked={theme === item.id} onClick={() => { setTheme(item.id); setThemeMenu(false) }}>
                  <span className="theme-swatch" style={{ background: `linear-gradient(135deg, ${item.swatch[0]}, ${item.swatch[1]})` }} aria-hidden="true" />
                  <span className="theme-names"><strong>{item.name}</strong><small>{item.hint}</small></span>
                  <span className="theme-check" aria-hidden="true">{theme === item.id ? '✓' : ''}</span>
                </button>))}
            </div>}
          </div>
        </div>
        {weatherAvailable && <Weather city={city} selectCity={setCity} />}
        <div className="foyer" ref={foyer}>
          <article>
            <div className="radio-text">
              <p className="scene">{character?.scene?.split('·')[0].trim() ?? '深夜'}</p>
              <h1>{character?.name ?? '角色'}</h1>
              <small>AI 虚构角色</small>
              <blockquote>{character?.opening ?? ''}</blockquote>
              {home?.care?.today && <p className="care-note" role="status"><span aria-hidden="true">✦</span> TA 今晚的小纸条：{home.care.today}</p>}
              <BondBar bond={bond} compact />
              <button disabled={busy} onClick={() => void openChat()}>和{character?.name ?? '角色'}聊天</button>
            </div>
            <div className="radio-scene" aria-hidden="true"><div className="foyer-avatar">{avatarNode(88, true)}</div></div>
          </article>
        </div>
        <div className="foyer-grid" aria-label="功能入口">
          <button type="button" className="foyer-tile" disabled={busy} onClick={() => { setReturnFromCards('discover'); void cardAction(showCards) }}>
            <TileIcon kind="cards" />
            <strong>共同经历</strong>
            <small>那些深夜，我们一起走过</small>
          </button>
          <button type="button" className="foyer-tile" disabled={busy} onClick={() => openInteractions('discover')}>
            <TileIcon kind="rituals" /><strong>今晚做什么</strong><small>选一件小事一起做</small>
          </button>
          <button type="button" className="foyer-tile" disabled={busy} onClick={() => { setError(''); setScreen('rituals') }}>
            {(home?.letters.unread ?? 0) > 0 && <span className="tile-badge" aria-label={`${home?.letters.unread} 封未读信`}>{home && home.letters.unread > 9 ? '9+' : home?.letters.unread}</span>}
            <TileIcon kind="rituals" />
            <strong>小小仪式</strong>
            <small>收一封信，放一盏河灯</small>
          </button>
          <button type="button" className="foyer-tile" disabled={busy} onClick={() => { setError(''); setScreen('services') }}>
            <TileIcon kind="services" />
            <strong>生活服务</strong>
            <small>顺手打开外卖、剧集与歌单</small>
          </button>
          <button type="button" className="foyer-tile" disabled={busy} onClick={() => { setAvatarReturn('discover'); setError(''); setScreen('avatar') }}>
            <TileIcon kind="avatar" />
            <strong>捏捏形象</strong>
            <small>给TA换一套今晚的样子</small>
          </button>
        </div>
      </section>}
      {screen === 'me' && <MeScreen api={api} onError={message => setError(message)} character={character} refreshHome={reloadHome} home={home} avatar={avatarNode(72, true)} onEditAvatar={() => { setAvatarReturn('me'); setError(''); setScreen('avatar') }} />}
      {screen === 'moments' && <MomentsScreen api={api} onError={message => setError(message)} character={character} avatar={avatarNode(34)} />}
      {screen === 'avatar' && <AvatarScreen api={api} onError={message => setError(message)} characterId={character?.id} characterName={character?.name ?? 'TA'} theme={effectiveTheme as AtmosphereKey} bondLevel={home?.bond.level ?? bond?.level ?? 1} onSaved={config => {
        setAvatarRaw(config as unknown as Record<string, unknown>)
        const cid = isCharacterId(character?.id) ? character.id : 'lin-zhou'
        const pack = CHARACTER_PACKS[cid].find(p => p.id === config.packId) ?? CHARACTER_PACKS[cid][0]
        void renderPackSnapshot(pack, config, 256, effectiveTheme as AtmosphereKey).then(url => { if (url) setAvatarImage(url) })
      }} onClose={() => { setError(''); setScreen(avatarReturn) }} />}
      {screen === 'services' && <ServicesScreen api={api} onError={message => setError(message)} services={services} />}
      {screen === 'interactions' && <InteractionScreen api={api} character={character?.name ?? '角色'}
        onClose={() => setScreen(interactionReturn)}
        onPrompt={text => void openChat().then(opened => {
          if (!opened) return
          setDraft(previous => previous || text)
          window.requestAnimationFrame(() => input.current?.focus())
        })}
        onContinue={card => void openChat().then(opened => {
          if (!opened) return
          setReference(card)
          window.requestAnimationFrame(() => input.current?.focus())
        })} />}
      {screen === 'rituals' && <RitualsScreen api={api} onError={message => setError(message)} character={character} />}
      {(screen === 'discover' || screen === 'me' || screen === 'moments' || screen === 'avatar' || screen === 'services' || screen === 'rituals') && <nav className="tabbar" aria-label="主导航">
        <button type="button" className={screen === 'discover' || screen === 'services' || screen === 'rituals' ? 'active' : ''} onClick={() => { setError(''); setScreen('discover') }}>玄关</button>
        <button type="button" className={screen === 'moments' ? 'active' : ''} onClick={() => { setError(''); setScreen('moments') }}>朋友圈</button>
        <button type="button" className={screen === 'me' || screen === 'avatar' ? 'active' : ''} onClick={() => { setError(''); setScreen('me') }}>我的</button>
      </nav>}
      {error && <p role="alert">{error}</p>}
      {showAdmission && <button type="button" onClick={() => setScreen('gate')}>重新确认邀请</button>}
    </>}
  </main>
}

createRoot(document.getElementById('root')!).render(<ErrorBoundary><App /></ErrorBoundary>)
