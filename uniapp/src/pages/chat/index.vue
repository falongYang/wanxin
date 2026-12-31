<template>
  <view class="wx-shell wx-chat-page" :style="vars" style="background: linear-gradient(168deg, var(--wx-bg1), var(--wx-bg2) 58%, var(--wx-bg3));">
    <!-- 顶栏 -->
    <view class="wx-chat-header">
      <button class="wx-back" @tap="back"><text class="wx-back-text">‹ 返回</text></button>
      <view class="wx-chat-who">
        <view class="wx-bubble-avatar" style="width: 76rpx; height: 76rpx;">
          <image :src="avatarUrl || circleAvatar(characterId)" mode="aspectFill" />
        </view>
        <view style="min-width: 0;">
          <text class="wx-chat-name">{{ characterName }}</text>
          <view class="wx-chat-sub">AI 虚构角色</view>
        </view>
      </view>
      <button class="wx-icon-btn" @tap="goCards"><text>经历</text></button>
      <button class="wx-icon-btn" @tap="openMenu"><text>菜单</text></button>
    </view>

    <!-- 消息区 -->
    <scroll-view
      class="wx-history"
      scroll-y
      :scroll-into-view="scrollAnchor"
      :scroll-with-animation="true"
      style="flex: 1; min-height: 0;"
    >
      <view class="wx-history-intro">{{ characterScene || '深夜 · 想说的话，这里都听得到' }}</view>

      <!-- 会话搜索 -->
      <view v-if="searchOpen" class="wx-card" style="margin: 0 24rpx 24rpx; padding: 24rpx 28rpx;">
        <view class="wx-card-search" style="margin: 0;">
          <input
            v-model="searchQuery"
            placeholder="搜索聊天记录"
            placeholder-class="wx-ph"
            @input="searchQuery = $event.detail.value"
            style="flex: 1;"
          />
          <button class="wx-btn wx-secondary" style="min-height: 68rpx; padding: 10rpx 26rpx;" @tap="closeSearch">收起</button>
        </view>
        <view style="margin-top: 16rpx;">
          <view v-if="!searchEntries.length" class="wx-hint">{{ searchQuery.trim() ? '未找到匹配的消息。' : '输入关键词搜索历史消息。' }}</view>
          <view
            v-for="entry in searchEntries"
            :key="entry.message.id"
            style="display: flex; gap: 12rpx; align-items: center; margin-bottom: 12rpx;"
          >
            <view style="flex: 1; min-width: 0; overflow: hidden;" @tap="jumpTo(entry.message)">
              <text style="font-size: 25rpx; color: var(--wx-muted); line-height: 1.6;">{{ entry.preview }}</text>
              <text v-if="entry.message.pinned" style="font-size: 20rpx; color: var(--wx-gold);"> · 已置顶</text>
            </view>
            <button class="wx-bubble-btn" style="color: var(--wx-muted);" @tap="togglePin(entry.message)">
              {{ entry.message.pinned ? '取消置顶' : '置顶' }}
            </button>
          </view>
        </view>
      </view>

      <view
        v-for="message in messages"
        :key="message.id"
        :id="'msg-' + message.id"
        class="wx-bubble-row"
        :class="message.role === 'user' ? 'wx-user' : ''"
      >
        <view v-if="message.role === 'assistant'" class="wx-bubble-avatar">
          <image :src="avatarUrl || circleAvatar(characterId)" mode="aspectFill" />
        </view>
        <view
          class="wx-bubble"
          :class="{ 'wx-pending': message.status === 'pending', 'wx-highlight': highlightId === message.id }"
          @longpress="message.role === 'assistant' && message.status === 'complete' && openReaction(message)"
        >
          <text>{{ message.content }}</text>
          <view v-if="message.role === 'user' && message.status === 'complete'" class="wx-msg-tools">
            <button class="wx-bubble-btn" @tap="openMessageMenu(message)">···</button>
          </view>
          <view v-if="message.role === 'user' && message.status === 'failed'" class="wx-msg-tools">
            <button class="wx-bubble-btn" style="color: #ffb199;" @tap="retryFailed(message)">重试</button>
          </view>
        </view>
      </view>

      <view v-if="busy" class="wx-bubble-row">
        <view class="wx-bubble-avatar"><image :src="avatarUrl || circleAvatar(characterId)" mode="aspectFill" /></view>
        <view class="wx-bubble" style="opacity: .8;">正在写回信…</view>
      </view>

      <view v-if="statusLine" class="wx-chat-status">{{ statusLine }}</view>
      <view :id="'msg-bottom'" style="height: 12rpx;" />
    </scroll-view>

    <!-- 输入区 -->
    <view class="wx-composer">
      <view style="display: flex; margin-bottom: 14rpx;">
        <button class="wx-btn wx-secondary" style="flex: 1; min-height: 68rpx; padding: 10rpx; font-size: 26rpx;" @tap="goInteractions">一起做点什么</button>
      </view>

      <view v-if="serviceHint" class="wx-composer-svc">
        <text style="flex: 1; font-size: 26rpx; color: var(--wx-muted);">听起来和{{ serviceHint.name }}有关，顺手打开？</text>
        <button class="wx-btn" style="min-height: 64rpx; padding: 8rpx 26rpx; font-size: 26rpx;" @tap="openServiceHint(serviceHint)">打开</button>
        <button class="wx-btn wx-secondary" style="min-height: 64rpx; padding: 8rpx 26rpx; font-size: 26rpx;" @tap="go('/pages/services/index')">服务面板</button>
      </view>

      <view v-if="reference" class="wx-ref-bar">
        <text>引用：{{ reference.title }}</text>
        <button @tap="removeReference">移除</button>
      </view>

      <view v-if="queue.length" class="wx-card" style="margin: 0 0 14rpx; padding: 22rpx 28rpx;">
        <text class="wx-small">待发碎语 · 刷新页面会清空</text>
        <view v-for="item in queue" :key="item.id" style="display: flex; gap: 12rpx; align-items: center; margin-top: 14rpx;">
          <text style="flex: 1; min-width: 0; font-size: 26rpx; color: var(--wx-text); word-break: break-all;">{{ item.text }}</text>
          <button class="wx-bubble-btn" style="color: var(--wx-gold);" :disabled="busy || !!failed" @tap="sendQueued([item])">发送</button>
          <button class="wx-bubble-btn" style="color: var(--wx-gold);" :disabled="busy || !!failed || !!editingId || !!draft.trim()" @tap="editQueued(item)">编辑</button>
          <button class="wx-bubble-btn" style="color: var(--wx-gold);" :disabled="busy || !!failed || !!editingId" @tap="removeQueued(item)">删除</button>
        </view>
        <button v-if="queue.length > 1" class="wx-btn wx-ghost" style="min-height: 64rpx; margin-top: 16rpx; font-size: 26rpx; width: 100%;" :disabled="busy || !!failed || !!editingId" @tap="sendQueued(queue)">合并发送</button>
      </view>

      <view v-if="firstTime" class="wx-chip-row">
        <button
          v-for="[label, text] in characterSuggestions"
          :key="label"
          class="wx-chip"
          @tap="draft = text"
        >{{ label }}</button>
      </view>

      <view class="wx-input-pill">
        <textarea
          v-model="draft"
          :maxlength="1000"
          auto-height
          placeholder="说说你想聊的事"
          placeholder-class="wx-ph"
          @input="draft = $event.detail.value"
          @confirm="enqueue"
          confirm-type="done"
        />
        <button v-if="isH5" class="wx-bubble-btn" style="color: var(--wx-gold); align-self: center;" :disabled="busy" @tap="startVoice">{{ listening ? '■ 停止' : '语音' }}</button>
        <button class="wx-bubble-btn" style="color: var(--wx-gold); align-self: center;" :disabled="busy || !draft.trim() || !!failed" @tap="enqueue">{{ editingId ? '保存' : '待发' }}</button>
        <button v-if="editingId" class="wx-bubble-btn" style="color: var(--wx-muted); align-self: center;" @tap="cancelEdit">取消</button>
        <button class="wx-send-btn" :disabled="busy || !draft.trim() || !!failed" @tap="submit">
          <text>➤</text>
        </button>
      </view>

      <text v-if="errorText" class="wx-error">{{ errorText }}</text>
      <text v-if="notice" class="wx-notice">{{ notice }}</text>
      <button v-if="needAdmission" class="wx-btn" style="width: 100%; margin-top: 10rpx;" @tap="goGate">重新确认邀请</button>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import { api, nextRequestId } from '../../api/client.js'
import { characterById } from '../../data/characters.js'
import { circleAvatar, renderPackSnapshot } from '../../common/avatar.js'
import { coerceV3, defaultConfigV3, isCharacterId } from '../../data/avatar-packs.js'
import { pageVars } from '../../common/theme.js'

const isH5 = typeof window !== 'undefined' && typeof document !== 'undefined'

const characterId = ref('lin-zhou')
const characterName = ref('林舟')
const characterScene = ref('')
const characterSuggestions = ref([])
const vars = ref(pageVars())

const messages = ref([])
const draft = ref('')
const busy = ref(false)
const sending = ref(false)
const failed = ref(null)
const queue = ref([])
const editingId = ref(null)
const reference = ref(null)
const errorText = ref('')
const notice = ref('')
const avatarUrl = ref('')
const reactions = ref({})
const services = ref([])
const searchOpen = ref(false)
const searchQuery = ref('')
const highlightId = ref('')
const scrollAnchor = ref('')
const listening = ref(false)
const needAdmission = ref(false)
const sentCount = ref(0)
const servicesLoaded = ref(false)
const avatarRaw = ref(undefined)
const pendingJump = ref('')
let voiceRecognition = null

const firstTime = computed(() => !messages.value.some((m) => m.role === 'user'))
const statusLine = computed(() => {
  if (failed.value) return '回复失败'
  if (busy.value) return ''
  if (messages.value.length && messages.value[messages.value.length - 1].role === 'assistant') return '回复已收到'
  return ''
})
const searchEntries = computed(() => {
  const term = searchQuery.value.trim().toLowerCase()
  if (!term) return messages.value.filter((m) => m.status === 'complete' && m.pinned).slice(-30).reverse().map((message) => ({ message, preview: message.content.slice(0, 60) }))
  return messages.value
    .filter((m) => m.status === 'complete' && m.content.toLowerCase().includes(term))
    .slice(-30)
    .reverse()
    .map((message) => ({ message, preview: markAround(message.content, term) }))
})
const serviceHint = computed(() => {
  if (busy.value || !draft.value) return null
  return detectServiceHint(draft.value, services.value)
})

function markAround(content, term) {
  const index = content.toLowerCase().indexOf(term)
  if (index < 0) return content.slice(0, 60)
  const start = Math.max(0, index - 20)
  return (start > 0 ? '…' : '') + content.slice(start, index + term.length + 40)
}

/* ---------- 生活服务快捷提示（关键词纯客户端匹配，与根工程 services.tsx 同源）---------- */
const HINT_RULES = [
  [/外卖|饿了|夜宵|点餐|吃饭|吃点/, 'meituan-food'],
  [/淘宝|京东|购物|买东西|下单/, 'taobao'],
  [/看剧|追剧|电影|视频|电视/, 'tencent-video'],
  [/小说|看书|读书|听书/, 'tomato'],
  [/听歌|音乐|歌单|电台歌/, 'netease-music'],
  [/地图|导航|打车|路线|怎么走/, 'amap'],
]
function detectServiceHint(text, list) {
  for (const [pattern, id] of HINT_RULES) {
    if (pattern.test(text)) return list.find((service) => service.id === id) || null
  }
  return null
}
function openServiceHint(service) {
  if (isH5) {
    uni.showModal({
      title: '打开「' + service.name + '」',
      content: '已安装会尝试唤起 App，否则打开网页版。晚信不会替你操作任何账号。',
      success: (res) => {
        if (!res.confirm) return
        api.serviceClick(service.id).catch(() => {})
        window.location.href = service.scheme
        setTimeout(() => { if (!document.hidden) window.location.href = service.web }, 900)
      },
    })
  } else {
    uni.setClipboardData({ data: service.web, success: () => uni.showToast({ title: '已复制网页版链接', icon: 'none' }) })
    api.serviceClick(service.id).catch(() => {})
  }
}

/* ---------- 初始化 ---------- */
onLoad((options) => {
  const id = isCharacterId(options && options.characterId) ? options.characterId : 'lin-zhou'
  characterId.value = id
  applyCharacter(id, options && options.name ? decodeURIComponent(options.name) : null)
})

function applyCharacter(id, name) {
  const snapshot = characterById(id)
  if (name) characterName.value = name
  else characterName.value = snapshot ? snapshot.name : 'TA'
  characterScene.value = snapshot ? snapshot.scene : ''
  characterSuggestions.value = snapshot ? snapshot.suggestions : []
}

onShow(async () => {
  vars.value = pageVars()
  // 从经历卡 / 互动页跳转带着引用或草稿
  const refCard = uni.getStorageSync('wx-chat-ref')
  if (refCard && refCard.id) { reference.value = refCard; uni.removeStorageSync('wx-chat-ref') }
  const refDraft = uni.getStorageSync('wx-chat-draft')
  if (refDraft) { draft.value = draft.value || refDraft; uni.removeStorageSync('wx-chat-draft') }
  const jumpId = uni.getStorageSync('wx-chat-jump')
  if (jumpId) { pendingJump.value = jumpId; uni.removeStorageSync('wx-chat-jump') }
  await init()
})

onUnload(() => {
  if (voiceRecognition) { try { voiceRecognition.stop && voiceRecognition.stop() } catch { /* 忽略 */ } }
})

async function init() {
  try {
    const info = await api.getSession()
    if (info.character) {
      const found = info.characters && info.characters.find((c) => c.name === info.character)
      if (found) applyCharacter(found.id, found.name)
    }
    if (!info.threadId) { uni.reLaunch({ url: '/pages/foyer/index' }) ; return }
    await loadThread()
    loadAvatar()
    if (!servicesLoaded.value) {
      api.getServices().then((r) => { services.value = r.services || []; servicesLoaded.value = true }).catch(() => {})
    }
    api.getInteractions().then((state) => { reactions.value = (state && state.reactions) || {} }).catch(() => {})
  } catch (error) {
    errorText.value = error.message || '暂时无法打开聊天。'
  }
}

async function loadThread() {
  const history = await api.getThread()
  let restored = (history && history.messages) || []
  if (failed.value) {
    const existing = restored.find((m) => m.role === 'user' && m.requestId === failed.value.requestId)
    if (existing && existing.status === 'complete') {
      queue.value = queue.value.filter((item) => !failed.value.queuedIds || !failed.value.queuedIds.includes(item.id))
      failed.value = null
    } else if (!existing) {
      restored.push({ id: failed.value.requestId, role: 'user', content: failed.value.text, requestId: failed.value.requestId, status: 'failed' })
    }
  }
  messages.value = restored
  if (pendingJump.value) {
    const target = pendingJump.value
    pendingJump.value = ''
    jumpTo({ id: target, pinned: 0 })
  } else {
    scrollBottom()
  }
}

function loadAvatar() {
  api.getAvatar().then(({ config }) => {
    avatarRaw.value = config || null
    const cid = isCharacterId(characterId.value) ? characterId.value : 'lin-zhou'
    const conf = config && config.version === 3 ? coerceV3(config, cid) : defaultConfigV3(cid)
    if (isH5) renderPackSnapshot(cid, conf.packId, conf, 144).then((url) => { if (url) avatarUrl.value = url })
  }).catch(() => { avatarRaw.value = null })
}

function scrollBottom() {
  const last = messages.value[messages.value.length - 1]
  scrollAnchor.value = ''
  setTimeout(() => { scrollAnchor.value = last ? 'msg-' + last.id : 'msg-bottom' }, 60)
}

watch(messages, () => { if (!highlightId.value) scrollBottom() })

/* ---------- 发送逻辑（requestId 幂等，与根工程 main.tsx 对齐）---------- */
async function send(submission) {
  if (sending.value) return
  sending.value = true
  busy.value = true
  errorText.value = ''
  failed.value = null
  if (!messages.value.some((m) => m.requestId === submission.requestId)) {
    messages.value = [...messages.value, { id: submission.requestId, role: 'user', content: submission.text, requestId: submission.requestId, sourceCardId: submission.sourceCardId || null, status: 'pending' }]
  }
  try {
    const result = await api.sendMessages({ requestId: submission.requestId, text: submission.text, ...(submission.sourceCardId ? { sourceCardId: submission.sourceCardId } : {}) })
    queue.value = queue.value.filter((item) => !submission.queuedIds || !submission.queuedIds.includes(item.id))
    messages.value = (result && result.messages) || messages.value
    reference.value = null
    if (draft.value === submission.text) draft.value = ''
    sentCount.value += 1
  } catch (error) {
    if (submission.sourceCardId && error.status === 404) {
      messages.value = messages.value.filter((m) => m.id !== submission.requestId)
      errorText.value = '经历卡已不可用，移除引用后可以继续发送。'
      if (!submission.queuedIds) draft.value = submission.text
      return
    }
    messages.value = messages.value.map((m) => (m.role === 'user' && m.requestId === submission.requestId ? { ...m, status: 'failed' } : m))
    failed.value = submission
    if (!submission.queuedIds) draft.value = submission.text
    if (error.code === 'invitation_required') needAdmission.value = true
    const retry = error.retryAfter ? `（请至少等待 ${error.retryAfter} 秒）` : ''
    errorText.value = (error.code ? error.message + retry : '回复暂未送达，可以手动重试这条消息。')
  } finally {
    busy.value = false
    sending.value = false
  }
}

function submit() {
  const text = draft.value.trim()
  if (!text || editingId.value || Array.from(text).length > 1000 || failed.value || sending.value) return
  draft.value = ''
  send({ requestId: nextRequestId(), text, sourceCardId: reference.value ? reference.value.id : null })
}

function enqueue() {
  const text = draft.value.trim()
  if (!text || busy.value || failed.value) return
  const id = editingId.value || nextRequestId()
  if (editingId.value) queue.value = queue.value.map((item) => (item.id === editingId.value ? { id, text } : item))
  else queue.value = [...queue.value, { id, text }]
  editingId.value = null
  draft.value = ''
}

function editQueued(item) { editingId.value = item.id; draft.value = item.text }
function cancelEdit() { editingId.value = null; draft.value = '' }
function removeQueued(item) { queue.value = queue.value.filter((entry) => entry.id !== item.id) }
function sendQueued(items) {
  if (!items.length || busy.value || failed.value || editingId.value) return
  const text = items.map((item) => item.text).join('\n')
  if (Array.from(text).length > 1000) { errorText.value = '合并后的消息超过 1000 字，请分开发送。'; return }
  send({ requestId: nextRequestId(), text, sourceCardId: reference.value ? reference.value.id : null, queuedIds: items.map((item) => item.id) })
}
function retryFailed(message) {
  const submission = failed.value && failed.value.requestId === message.requestId ? failed.value : { requestId: message.requestId, text: message.content, sourceCardId: message.sourceCardId }
  send(submission)
}
function removeReference() {
  reference.value = null
  if (failed.value && failed.value.sourceCardId) {
    if (!failed.value.queuedIds) draft.value = failed.value.text
    failed.value = null
  }
  errorText.value = ''
}

/* ---------- 语音输入（H5 · Web Speech API，与根工程 startVoice 同源）---------- */
function startVoice() {
  if (listening.value) { try { voiceRecognition.stop() } catch { /* 忽略 */ } return }
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!window.isSecureContext) { errorText.value = '当前通过 HTTP 访问，浏览器不允许使用麦克风。正式域名（HTTPS）上线后即可语音，暂时请打字输入。'; return }
  if (!Ctor) { errorText.value = '当前浏览器不支持语音输入，可以手动输入。'; return }
  errorText.value = ''
  listening.value = true
  const recognition = new Ctor()
  voiceRecognition = recognition
  recognition.lang = 'zh-CN'
  recognition.continuous = true
  recognition.interimResults = true
  recognition.maxAlternatives = 1
  let base = draft.value
  const finish = () => { listening.value = false; voiceRecognition = null; clearTimeout(watchdog) }
  const watchdog = setTimeout(() => { try { recognition.abort() } catch { /* 忽略 */ } listening.value = false; voiceRecognition = null; errorText.value = '语音输入没有响应，可以再试一次。' }, 20000)
  recognition.onresult = (event) => {
    clearTimeout(watchdog)
    let finalText = ''
    let interim = ''
    for (let index = event.resultIndex || 0; index < (event.results ? event.results.length : 0); index++) {
      const result = event.results[index]
      const piece = (result && result[0] && result[0].transcript ? result[0].transcript : '').trim()
      if (!piece) continue
      if (result.isFinal) finalText += piece
      else interim += piece
    }
    if (finalText) base = (base ? base + ' ' : '') + finalText
    const shown = [base, interim].filter(Boolean).join(' ')
    draft.value = shown ? Array.from(shown).slice(0, 1000).join('') : ''
  }
  recognition.onerror = (event) => {
    const code = event.error || ''
    const hint = code === 'not-allowed' || code === 'service-not-allowed' ? '浏览器拒绝了麦克风权限，可在权限设置里允许后重试。'
      : code === 'no-speech' ? '没有听到声音，靠近一点再说一次试试。'
      : code === 'audio-capture' ? '没有找到可用的麦克风设备。'
      : code === 'network' ? '语音服务网络异常，稍后再试。'
      : code === 'aborted' ? '' : '语音输入遇到问题，可以再试一次。'
    if (hint) errorText.value = hint
    if (code !== 'aborted') listening.value = false
    voiceRecognition = null
    clearTimeout(watchdog)
  }
  recognition.onend = finish
  try { recognition.start() } catch { finish(); errorText.value = '语音输入未能启动，可以手动输入。' }
}

/* ---------- 消息操作：做成经历卡 / 回应 ---------- */
function openMessageMenu(message) {
  uni.showActionSheet({
    itemList: ['做成经历卡', '查看回复过程', '回应这句话'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0) previewCard(message)
      else if (tapIndex === 1) uni.showModal({ title: '回复过程', content: replyActivityText(message), showCancel: false })
      else openReaction(message)
    },
  })
}

function replyActivityText(message) {
  const lines = ['读取本次消息及 ' + (message.contextCount == null ? '近期' : message.contextCount) + ' 条近期消息']
  if (message.sourceCardId) lines.push('加入你选中的经历卡')
  lines.push('生成并保存' + characterName.value + '的回复')
  return lines.join('\n')
}

function openReaction(message) {
  const current = reactions.value[message.id]
  const items = ['喜欢', '被懂到了', '想聊下去']
  if (current) items.push('撤回')
  uni.showActionSheet({
    itemList: items,
    success: async ({ tapIndex }) => {
      const label = items[tapIndex]
      if (label === '撤回') return applyReaction(message.id, null)
      const map = { 喜欢: 'like', 被懂到了: 'seen', 想聊下去: 'continue' }
      await applyReaction(message.id, map[label])
      if (label === '想聊下去') uni.showToast({ title: '回到输入框接着聊', icon: 'none' })
    },
  })
}

async function applyReaction(id, reaction) {
  try {
    await api.interact({ action: 'react', id, reaction })
    const next = { ...reactions.value }
    if (reaction) next[id] = reaction
    else delete next[id]
    reactions.value = next
  } catch (error) { errorText.value = error.message || '暂时无法回应，请重试。' }
}

async function previewCard(message) {
  const fallback = {
    sourceMessageId: message.id,
    title: Array.from(message.content.trim()).slice(0, 24).join(''),
    body: Array.from(message.content).slice(0, 1000).join(''),
    createdAt: new Date().toISOString(),
    sourceContent: message.content,
  }
  uni.setStorageSync('wx-card-draft', { ...fallback, editing: true })
  uni.navigateTo({ url: '/pages/cards/detail' })
  try {
    const preview = await api.cardPreview(message.id)
    const stored = uni.getStorageSync('wx-card-draft')
    if (stored && stored.sourceMessageId === message.id) {
      uni.setStorageSync('wx-card-draft', { ...fallback, ...preview, sourceContent: message.content, editing: true })
    }
  } catch (error) {
    uni.showToast({ title: '预览生成失败，可用原文编辑后收藏', icon: 'none' })
  }
}

/* ---------- 菜单：搜索 / 清除会话 ---------- */
function openMenu() {
  uni.showActionSheet({
    itemList: ['查找聊天记录', '清除会话'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0) openSearch()
      else if (tapIndex === 1) clearSession()
    },
  })
}

function openSearch() { searchOpen.value = true }
function closeSearch() { searchOpen.value = false; searchQuery.value = '' }

async function togglePin(message) {
  if (busy.value || sending.value) return
  try {
    await (message.pinned ? api.unpinMessage(message.id) : api.pinMessage(message.id))
    message.pinned = message.pinned ? 0 : 1
    messages.value = [...messages.value]
    uni.showToast({ title: message.pinned ? '已置顶' : '已取消置顶', icon: 'none' })
  } catch (error) { errorText.value = error.message || '暂时无法更新置顶。' }
}

function jumpTo(message) {
  closeSearch()
  highlightId.value = message.id
  scrollAnchor.value = ''
  setTimeout(() => { scrollAnchor.value = 'msg-' + message.id }, 60)
  setTimeout(() => { highlightId.value = '' }, 3200)
}

function clearSession() {
  uni.showModal({
    title: '清除会话',
    content: '清除与' + characterName.value + '的聊天记录和全部共同经历？',
    confirmText: '清除',
    confirmColor: '#c0392b',
    success: (first) => {
      if (!first.confirm) return
      uni.showModal({
        title: '确认清除',
        content: '清除后无法恢复。确认清除？',
        confirmText: '确认',
        confirmColor: '#c0392b',
        success: async (second) => {
          if (!second.confirm) return
          try {
            await api.clearSession()
            uni.reLaunch({ url: '/pages/foyer/index' })
          } catch (error) { errorText.value = error.message || '暂时无法清除，请重试。' }
        },
      })
    },
  })
}

function back() { uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/foyer/index' }) }) }
function go(url) { uni.navigateTo({ url }) }
function goCards() { uni.navigateTo({ url: '/pages/cards/index' }) }
function goInteractions() { uni.navigateTo({ url: '/pages/interactions/index?from=chat' }) }
function goGate() { uni.reLaunch({ url: '/pages/foyer/index' }) }
</script>

<style scoped>
.wx-ph { color: var(--wx-faint); }
.wx-history { padding: 0 32rpx; box-sizing: border-box; }
</style>
