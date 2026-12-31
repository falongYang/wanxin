// 主题小铺：五套主题与根工程 style.css 同源（数值照搬）。
// uni-app 端实现方式：页面根节点动态绑定 style 变量集合（CSS vars 跨端可用）。

export const THEMES = [
  { id: 'night', name: '夜航', hint: '深海电台的蓝', swatch: ['#0e1526', '#d9bc84'] },
  { id: 'morning', name: '晨间', hint: '晒过太阳的纸', swatch: ['#f4eddd', '#a1742c'] },
  { id: 'sakura', name: '樱雨', hint: '落在发梢的粉色', swatch: ['#241827', '#f2b7c6'] },
  { id: 'cream', name: '奶糖', hint: '含在嘴里的甜', swatch: ['#f6efe3', '#c47636'] },
  { id: 'mint', name: '薄荷', hint: '海边吹来的风', swatch: ['#e3f2ec', '#36b7a8'] },
]

const STORAGE_KEY = 'wanxin-theme'
let current = null
const listeners = new Set()

function defaultTheme() {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved && THEMES.some((t) => t.id === saved)) return saved
    } catch { /* 隐私模式静默跳过 */ }
    const hour = new Date().getHours()
    return hour >= 6 && hour < 12 ? 'morning' : 'night'
  }
  return 'night'
}

// 主题变量：每主题与根工程 .shell[data-theme=…] 一一对应（px 值按原样照搬）。
const VARS = {
  night: {
    colorScheme: 'dark', bg1: '#060a14', bg2: '#0e1526', bg3: '#131c33',
    text: '#ebeef7', muted: '#8791ad', faint: '#5c6580',
    gold: '#d9bc84', goldDim: '#a8895a',
    line: 'rgba(235,238,247,.14)', hairline: 'rgba(217,188,132,.32)',
    glass: 'rgba(18,26,46,.78)', panel: 'rgba(19,28,51,.9)', field: '#0b1220',
    paper: '#f3ead6', paper2: '#e7d9bd', ink: '#3a3226', inkSoft: '#75695a',
    warn: '#ffc2ac', sky: '#0c1524', horizon: '#1d3047',
    meBub1: '#6d4252', meBub2: '#52323f', meBubText: '#fbece7',
    sendG1: '#d9bc84', sendG2: '#b98f56',
  },
  morning: {
    colorScheme: 'light', bg1: '#f7f2e6', bg2: '#faf7f0', bg3: '#f4eddd',
    text: '#413b31', muted: '#8d8272', faint: '#a89d8b',
    gold: '#a1742c', goldDim: '#8a6423',
    line: 'rgba(65,59,49,.15)', hairline: 'rgba(161,116,44,.34)',
    glass: 'rgba(255,253,246,.9)', panel: 'rgba(255,255,255,.82)', field: '#fffdf6',
    paper: '#fdfaf3', paper2: '#f1e8d2', ink: '#41372a', inkSoft: '#75695a',
    warn: '#93290f', sky: '#eadfc8', horizon: '#dcc9a4',
    meBub1: '#fdfaf3', meBub2: '#f1e8d2', meBubText: '#41372a',
    sendG1: '#a1742c', sendG2: '#8a6423',
  },
  sakura: {
    colorScheme: 'dark', bg1: '#150c17', bg2: '#221525', bg3: '#2a1a2e',
    text: '#f4ecf1', muted: '#ab97a6', faint: '#7d6b80',
    gold: '#f2b7c8', goldDim: '#cd90a4',
    line: 'rgba(244,236,241,.14)', hairline: 'rgba(242,183,200,.34)',
    glass: 'rgba(36,22,40,.78)', panel: 'rgba(42,26,46,.9)', field: '#1c1020',
    paper: '#f7ecef', paper2: '#ecdbe2', ink: '#43303a', inkSoft: '#7c6673',
    warn: '#ffc2d4', sky: '#1a0f1e', horizon: '#3c2238',
    meBub1: '#6d4252', meBub2: '#52323f', meBubText: '#fbece7',
    sendG1: '#f2b7c8', sendG2: '#cf8fa6',
  },
  cream: {
    colorScheme: 'light', bg1: '#f6efe3', bg2: '#faf5ec', bg3: '#f0e6d4',
    text: '#4d3a28', muted: '#937c62', faint: '#ab947a',
    gold: '#b07a3f', goldDim: '#8f6132',
    line: 'rgba(77,58,40,.16)', hairline: 'rgba(176,122,63,.4)',
    glass: 'rgba(255,251,243,.9)', panel: 'rgba(255,255,255,.84)', field: '#fffcf4',
    paper: '#fdf7ea', paper2: '#f3e8d0', ink: '#4a3826', inkSoft: '#836c53',
    warn: '#93350f', sky: '#f0e4cf', horizon: '#e0cdb0',
    meBub1: '#c99b6e', meBub2: '#96632f', meBubText: '#fffaf0',
    sendG1: '#d9ad7c', sendG2: '#b07a3f',
  },
  mint: {
    colorScheme: 'light', bg1: '#e7f4f0', bg2: '#eef7f3', bg3: '#dcefe8',
    text: '#2b4640', muted: '#5f7a72', faint: '#86a099',
    gold: '#2f8f79', goldDim: '#237a66',
    line: 'rgba(43,70,64,.15)', hairline: 'rgba(47,143,121,.38)',
    glass: 'rgba(255,255,255,.88)', panel: 'rgba(255,255,255,.84)', field: '#f4fbf8',
    paper: '#f4fbf7', paper2: '#dcefe6', ink: '#27423c', inkSoft: '#5c7a71',
    warn: '#7c2d1d', sky: '#d9efe7', horizon: '#b9dfcf',
    meBub1: '#4aa58f', meBub2: '#256f5c', meBubText: '#f2fdf9',
    sendG1: '#86d6c2', sendG2: '#4fae97',
  },
}

export function getTheme() {
  if (!current) current = defaultTheme()
  return current
}

export function setTheme(id) {
  if (!THEMES.some((t) => t.id === id)) return
  current = id
  if (typeof window !== 'undefined') {
    try { localStorage.setItem(STORAGE_KEY, id) } catch { /* 静默 */ }
  }
  listeners.forEach((fn) => fn(id))
}

export function onThemeChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** 生成给定主题的 CSS 变量 style 对象（驼峰键由 Vue 自动转 --kebab-case） */
export function themeVars(id) {
  const vars = VARS[id] || VARS.night
  const out = {}
  for (const [key, value] of Object.entries(vars)) out['--wx-' + key] = value
  return out
}

/** 页面根节点 style 绑定（响应式当前主题） */
export function pageVars() {
  return themeVars(getTheme())
}
