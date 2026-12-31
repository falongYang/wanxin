// 晚信 API 适配层（uni-app 端）
// 契约对齐根工程 server/app.mjs + server/features.mjs + server/interactions.mjs：
//   - 会话靠 HttpOnly cookie（wanxin=visitor）：H5 同源/代理自动携带；
//     小程序端 uni.request 不带 cookie，手动取出 Set-Cookie 后随请求回传
//   - requestId 满足 /^[\w-]{1,100}$/，服务端幂等重试
//   - 各写接口返回权威数据，前端整体替换
// dev 经 vite 代理 /api → 127.0.0.1:3001（见 vite.config.js）。

import { getTheme } from '../common/theme.js'

const COOKIE_KEY = 'wanxin-cookie'
let cookieCache = ''

function loadCookie() {
  if (!cookieCache) {
    cookieCache = uni.getStorageSync(COOKIE_KEY) || ''
  }
  return cookieCache
}

function saveCookie(header) {
  const set = header && (header['set-cookie'] || header['Set-Cookie'])
  if (!set) return
  const list = Array.isArray(set) ? set : String(set).split(/,(?=[^;]+?=)/)
  const m = list.find((item) => /^wanxin=/.test(item.trim()))
  if (!m) return
  cookieCache = m.split(';')[0]
  uni.setStorageSync(COOKIE_KEY, cookieCache)
}

export class ApiError extends Error {
  constructor(status, message, code, retryAfter) {
    super(message)
    this.status = status
    this.code = code || ''
    this.retryAfter = retryAfter || ''
  }
}

function request(path, { method = 'GET', data, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    uni.request({
      url: path,
      method,
      data,
      timeout,
      // 会话 cookie 双保险：H5 会被浏览器自身的 cookie 合并覆盖；小程序端靠这里手动携带
      header: { 'content-type': 'application/json', ...(loadCookie() ? { Cookie: loadCookie() } : {}) },
      success: (res) => {
        saveCookie(res.header)
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data)
        else reject(new ApiError(res.statusCode, (res.data && res.data.error) || 'HTTP ' + res.statusCode, res.data && res.data.code, res.header && (res.header['Retry-After'] || res.header['retry-after'])))
      },
      fail: (err) => reject(new Error((err && err.errMsg) || '网络异常，稍后再试')),
    })
  })
}

/* ---------- 会话 / 聊天 / 经历卡 ---------- */
export const api = {
  getSession: () => request('/api/session'),
  createSession: (payload) => request('/api/session', { method: 'POST', data: payload, timeout: 60000 }),
  getThread: () => request('/api/thread'),
  clearSession: () => request('/api/session', { method: 'DELETE' }),
  sendMessages: (payload) => request('/api/messages', { method: 'POST', data: payload, timeout: 120000 }),
  getCards: () => request('/api/cards'),
  getCard: (id) => request('/api/cards/' + id),
  saveCard: (payload) => request('/api/cards', { method: 'POST', data: payload }),
  updateCard: (id, payload) => request('/api/cards/' + id, { method: 'PATCH', data: payload }),
  deleteCard: (id) => request('/api/cards/' + id, { method: 'DELETE' }),
  cardPreview: (sourceMessageId) => request('/api/card-preview', { method: 'POST', data: { sourceMessageId } }),
  pinMessage: (id) => request('/api/pins/' + id, { method: 'PUT', data: {} }),
  unpinMessage: (id) => request('/api/pins/' + id, { method: 'DELETE' }),

  /* ---------- 陪伴功能（features.mjs）---------- */
  getHome: () => request('/api/home'),
  getBond: () => request('/api/bond'),
  getMood: () => request('/api/mood'),
  postMood: (mood, note) => request('/api/mood', { method: 'POST', data: { mood, note } }),
  getMoments: () => request('/api/moments'),
  postMoment: (content, moodTag) => request('/api/moments', { method: 'POST', data: { content, ...(moodTag ? { moodTag } : {}) } }),
  refreshMoment: () => request('/api/moments/refresh', { method: 'POST', data: {} }),
  likeMoment: (id) => request('/api/moments/' + id + '/like', { method: 'POST', data: {} }),
  commentMoment: (id, content) => request('/api/moments/' + id + '/comment', { method: 'POST', data: { content } }),
  getServices: () => request('/api/services'),
  serviceClick: (id) => request('/api/services/' + id + '/click', { method: 'POST', data: {} }),
  getLetters: () => request('/api/letters'),
  receiveLetter: () => request('/api/letters', { method: 'POST', data: {} }),
  readLetter: (id) => request('/api/letters/' + id + '/read', { method: 'POST', data: {} }),
  getWishes: () => request('/api/wishes'),
  makeWish: (content) => request('/api/wishes', { method: 'POST', data: { content } }),
  getAnniversaries: () => request('/api/anniversaries'),
  addAnniversary: (payload) => request('/api/anniversaries', { method: 'POST', data: payload }),
  removeAnniversary: (id) => request('/api/anniversaries/' + id, { method: 'DELETE' }),
  getGifts: () => request('/api/gifts'),
  sendGift: (kind) => request('/api/gifts', { method: 'POST', data: { kind } }),
  getMemories: () => request('/api/memories'),
  setMemoryPaused: (paused) => request('/api/memories/settings', { method: 'PUT', data: { paused } }),
  forgetMemory: (id) => request('/api/memories/' + id, { method: 'DELETE' }),
  sendFeedback: (content) => request('/api/feedback', { method: 'POST', data: { content } }),
  getAvatar: () => request('/api/avatar'),
  saveAvatar: (config) => request('/api/avatar', { method: 'PUT', data: { config } }),

  /* ---------- 聊天互动（interactions.mjs）---------- */
  getInteractions: () => request('/api/interactions'),
  interact: (payload) => request('/api/interactions', { method: 'POST', data: payload }),
}

let seq = 0
export function nextRequestId() {
  seq = (seq + 1) % 100000
  return 'uni-' + Date.now().toString(36) + '-' + seq
}

/** 统一错误转用户提示语（对齐根工程 accessError 处理） */
export function apiErrorMessage(error) {
  if (!error) return '操作暂时无法完成。'
  if (error.code === 'invitation_required') return { kind: 'invite', text: error.message || '需要有效邀请才能继续。' }
  const retry = error.retryAfter ? `（请至少等待 ${error.retryAfter} 秒）` : ''
  if (error.message) return { kind: 'error', text: error.message + retry }
  return { kind: 'error', text: '操作暂时无法完成，请重试。' }
}

export { getTheme }
