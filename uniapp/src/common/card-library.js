// 经历卡分组（快照自根工程 src/ui/card-library.js：按上海时区年月分组 + 关键词过滤）

function pad(n) { return n < 10 ? '0' + n : '' + n }

/** 上海时区 UTC+8 的年月（不依赖 Intl.formatToParts，兼容小程序 JS 环境） */
function shanghaiYearMonth(iso) {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return null
  const shifted = new Date(time + 8 * 3600000)
  return { year: shifted.getUTCFullYear(), month: pad(shifted.getUTCMonth() + 1) }
}

export function groupCards(cards, query) {
  const needle = query.trim().toLowerCase()
  const time = (card) => (Number.isFinite(Date.parse(card.createdAt)) ? Date.parse(card.createdAt) : -Infinity)
  const sorted = cards
    .filter((card) => !needle || [card.title, card.body].some((text) => String(text || '').trim().toLowerCase().includes(needle)))
    .sort((a, b) => {
      const left = time(a)
      const right = time(b)
      if (left !== right) return left > right ? -1 : 1
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
  const groups = []
  const index = new Map()
  for (const card of sorted) {
    const parts = shanghaiYearMonth(card.createdAt)
    const key = parts ? parts.year + '-' + parts.month : 'unknown'
    const label = parts ? parts.year + '年' + Number(parts.month) + '月' : '日期未知'
    let group = index.get(key)
    if (!group) { group = { key, label, cards: [] }; index.set(key, group); groups.push(group) }
    group.cards.push(card)
  }
  return groups
}

export function formatDayCN(day) {
  return String(day).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1年$2月$3日')
}

export function formatDateCN(iso) {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return '日期未知'
  const shifted = new Date(time + 8 * 3600000)
  return shifted.getUTCFullYear() + '年' + pad(shifted.getUTCMonth() + 1) + '月' + shifted.getUTCDate() + '日'
}
