<template>
  <view class="wx-shell" :style="vars" style="padding: 0 32rpx;">
    <view class="wx-album-actions" style="padding-left: 0; padding-right: 0;">
      <text class="wx-eyebrow">航海日志</text>
      <text class="wx-album-title">我的夜航</text>
      <view style="width: 120rpx;" />
    </view>

    <!-- 形象入口 -->
    <button class="wx-me-avatar-card" @tap="goAvatar">
      <view class="wx-bubble-avatar" style="width: 120rpx; height: 120rpx;">
        <image :src="avatarUrl || circleAvatar(characterId)" mode="aspectFill" />
      </view>
      <view style="text-align: left;">
        <text class="wx-pick-name" style="display: block;">{{ characterName }}现在的样子</text>
        <text class="wx-pick-scene" style="display: block; margin-top: 8rpx;">捏一捏，给TA换套新搭配</text>
      </view>
      <text style="margin-left: auto; color: var(--wx-faint);">›</text>
    </button>

    <!-- 相遇概览 -->
    <view v-if="home" class="wx-me-met">
      <text style="font-size: 28rpx; color: var(--wx-text);">与{{ characterName }}相遇 <text class="wx-me-met-em">{{ home.met.days }}</text> 天</text>
      <small>羁绊 · {{ home.bond.title }} Lv.{{ home.bond.level }}</small>
    </view>

    <!-- 今晚的小纸条 -->
    <view v-if="home && home.care && home.care.today && !memoryPaused" class="wx-card wx-me-care">
      <text class="wx-card-title">TA 今晚的小纸条</text>
      <text style="font-size: 28rpx; line-height: 1.9; color: var(--wx-text); font-family: 'Songti SC', 'Noto Serif SC', serif;">{{ home.care.today }}</text>
    </view>

    <!-- TA 还记得 -->
    <view class="wx-card">
      <view style="display: flex; align-items: baseline; gap: 12rpx;">
        <text class="wx-card-title" style="margin: 0;">TA 还记得</text>
        <text v-if="memories && memories.length" class="wx-small">· {{ memories.length }} 件</text>
      </view>
      <view v-if="memoryPaused !== null" style="display: flex; align-items: center; gap: 16rpx; margin-top: 18rpx;">
        <button class="wx-btn wx-secondary" style="min-height: 64rpx; padding: 8rpx 28rpx; font-size: 25rpx;" :disabled="busy" @tap="toggleMemory">暂停记忆</button>
        <text class="wx-hint" style="margin: 0; flex: 1;">{{ memoryPaused ? '记忆已暂停。之前的记忆仍可查看和删除。' : '记忆已开启。TA 会在聊天和小纸条里自然提起记得的事。' }}</text>
      </view>
      <view v-if="memories && memories.length" class="wx-memory-list">
        <view v-for="item in memories" :key="item.id" class="wx-memory-cell">
          <text class="wx-memory-fact">◦ {{ item.fact }}</text>
          <button class="wx-memory-del" :disabled="busy" @tap="forget(item)">忘掉</button>
        </view>
      </view>
      <text v-else-if="memories" class="wx-hint">{{ memoryPaused ? '当前没有已保存的记忆。' : 'TA 还在慢慢认识你。多说说自己的事，TA 会记在心里。' }}</text>
    </view>

    <!-- 心情打卡 + 羁绊 -->
    <view class="wx-card">
      <text class="wx-card-title">今日心情</text>
      <template v-if="todayMood">
        <text style="display: block; font-size: 40rpx;">{{ MOOD_FACE[todayMood.mood] || '(・_・;)' }}</text>
        <text style="display: block; font-size: 34rpx; color: var(--wx-gold); margin-top: 10rpx;">{{ todayMood.mood }}</text>
        <text v-if="todayMood.note" style="display: block; font-size: 26rpx; color: var(--wx-muted); margin-top: 10rpx;">{{ todayMood.note }}</text>
        <text v-if="todayMood.reply" style="display: block; font-size: 27rpx; color: var(--wx-text); margin-top: 16rpx; line-height: 1.9; border-left: 2rpx solid var(--wx-gold); padding-left: 20rpx;">{{ todayMood.reply }}</text>
      </template>
      <template v-else>
        <view class="wx-mood-grid">
          <button
            v-for="item in moodOptions"
            :key="item"
            class="wx-mood-item"
            :class="{ 'wx-chip-active': mood === item }"
            @tap="mood = item"
          >
            <text class="wx-mood-face">{{ MOOD_FACE[item] || '(・_・;)' }}</text>
            <text class="wx-mood-label">{{ item }}</text>
          </button>
        </view>
        <input
          v-model="note"
          class="wx-form-input"
          style="background: var(--wx-field); color: var(--wx-text); border-color: var(--wx-line);"
          placeholder="想多说一句？（可选）"
          placeholder-class="wx-ph"
          :maxlength="200"
          @input="note = $event.detail.value"
        />
        <button class="wx-btn" style="width: 100%; margin-top: 20rpx;" :disabled="!mood || busy" @tap="submitMood">记下今天</button>
      </template>
      <text class="wx-hint">连续打卡 <text style="color: var(--wx-gold);">{{ streak || 0 }}</text> 天{{ moodHistory.length ? ' · 最近 ' + moodHistory[0].mood : '' }}</text>
      <view class="wx-lantern-run">
        <view v-for="index in 7" :key="index" class="wx-lantern" :class="{ dim: index > (streak || 0) }" />
      </view>
    </view>

    <view class="wx-card">
      <text class="wx-card-title">与{{ characterName }}的羁绊</text>
      <view class="wx-bond">
        <view class="wx-bond-head">
          <text class="wx-bond-title">羁绊 · {{ bond.title }}</text>
          <text class="wx-bond-meta">{{ bond.points }} 点 · Lv.{{ bond.level }}</text>
        </view>
        <view class="wx-bond-track">
          <view class="wx-bond-bar" :style="{ width: bond.progress + '%' }" />
        </view>
        <text v-if="bond.next" class="wx-hint" style="display: block; margin-top: 12rpx;">再 {{ bond.next - bond.points }} 点升为{{ LEVEL_TITLES[bond.level + 1] || '下一级' }}</text>
      </view>
      <text class="wx-hint">聊天、收藏经历、打卡与互动都会让羁绊慢慢生长。</text>
    </view>

    <!-- 反馈 -->
    <view class="wx-card">
      <text class="wx-card-title">留一句反馈</text>
      <template v-if="feedbackOpen">
        <textarea
          v-model="feedbackDraft"
          class="wx-form-textarea"
          style="min-height: 140rpx;"
          :maxlength="500"
          placeholder="哪里用着不舒服，或者想要什么？写给我们，会认真看。"
          placeholder-class="wx-ph"
          @input="feedbackDraft = $event.detail.value"
        />
        <view style="display: flex; gap: 16rpx; margin-top: 16rpx;">
          <button class="wx-btn" style="flex: 1;" :disabled="busy || !feedbackDraft.trim()" @tap="sendFeedback">送上这句</button>
          <button class="wx-btn wx-secondary" style="flex: 1;" @tap="feedbackOpen = false">收起</button>
        </view>
      </template>
      <button v-else class="wx-btn wx-secondary" style="width: 100%;" @tap="feedbackOpen = true; notice = ''">留一句反馈</button>
    </view>

    <text v-if="notice" class="wx-notice" style="text-align: center;">{{ notice }}</text>
    <text v-if="errorText" class="wx-error" style="text-align: center;">{{ errorText }}</text>
  </view>

  <tab-bar current="me" />
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { circleAvatar, renderPackSnapshot } from '../../common/avatar.js'
import { coerceV3, defaultConfigV3, isCharacterId } from '../../data/avatar-packs.js'
import { pageVars, getTheme } from '../../common/theme.js'

const MOOD_FACE = {
  开心: '(ᗒᗨᗕ)', 平静: '(˘︶˘)', 疲惫: '(´-ω-｀)', 难过: '(;﹏;)', 焦虑: '(；′⌒`)', 生气: '(`へ´)', 期待: '(✧ω✧)', 其他: '(・_・;)',
}
const LEVEL_TITLES = ['初识', '点头之交', '熟悉', '陪伴', '牵挂', '灵魂共振']

const vars = ref(pageVars())
const home = ref(null)
const moodState = ref(null)
const mood = ref('')
const note = ref('')
const busy = ref(false)
const notice = ref('')
const errorText = ref('')
const memories = ref(null)
const memoryPaused = ref(null)
const feedbackOpen = ref(false)
const feedbackDraft = ref('')
const characterId = ref('lin-zhou')
const avatarUrl = ref('')

const characterName = computed(() => uni.getStorageSync('wx-character-name') || 'TA')
const moodOptions = computed(() => (moodState.value && moodState.value.moods) || [])
const todayMood = computed(() => (moodState.value && moodState.value.today) || null)
const streak = computed(() => (moodState.value && moodState.value.streak) || 0)
const moodHistory = computed(() => (moodState.value && moodState.value.history) || [])
const bond = computed(() => (home.value && home.value.bond) || { points: 0, level: 1, title: '初识', progress: 2, next: null })

onShow(() => {
  vars.value = pageVars()
  load()
})

async function load() {
  try {
    const session = await api.getSession()
    if (session.character && session.characters) {
      const found = session.characters.find((c) => c.name === session.character)
      if (found) {
        characterId.value = found.id
        uni.setStorageSync('wx-character-name', found.name)
      }
    }
    loadAvatar()
  } catch { /* 静默：下方各卡独立降级 */ }
  api.getHome().then((result) => { home.value = result }).catch(() => {})
  api.getMood().then((result) => { moodState.value = result }).catch(() => {})
  api.getMemories().then((result) => {
    memories.value = result.memories || []
    memoryPaused.value = !!result.paused
  }).catch(() => {})
}

function loadAvatar() {
  api.getAvatar().then(({ config }) => {
    const cid = isCharacterId(characterId.value) ? characterId.value : 'lin-zhou'
    const conf = config && config.version === 3 ? coerceV3(config, cid) : defaultConfigV3(cid)
    if (typeof window !== 'undefined') {
      renderPackSnapshot(cid, conf.packId, conf, 144).then((url) => { if (url) avatarUrl.value = url })
    }
  }).catch(() => {})
}

async function toggleMemory() {
  if (busy.value || memoryPaused.value === null) return
  busy.value = true
  try {
    const result = await api.setMemoryPaused(!memoryPaused.value)
    memoryPaused.value = result.paused
    if (home.value && home.value.care) home.value.care.memoryPaused = result.paused
  } catch { errorText.value = '记忆设置暂未保存，稍后再试。' } finally { busy.value = false }
}

function forget(item) {
  uni.showModal({
    title: '让TA忘掉这件事？',
    content: item.fact,
    success: async ({ confirm }) => {
      if (!confirm) return
      busy.value = true
      try {
        await api.forgetMemory(item.id)
        memories.value = memories.value.filter((entry) => entry.id !== item.id)
      } catch { errorText.value = '没删掉，稍后再试。' } finally { busy.value = false }
    },
  })
}

async function sendFeedback() {
  const content = feedbackDraft.value.trim()
  if (!content || busy.value) return
  busy.value = true
  notice.value = ''
  try {
    await api.sendFeedback(content)
    feedbackDraft.value = ''
    feedbackOpen.value = false
    notice.value = '收到，谢谢你。'
  } catch { errorText.value = '反馈暂时没送达，稍后再试。' } finally { busy.value = false }
}

async function submitMood() {
  if (!mood.value || busy.value) return
  busy.value = true
  notice.value = ''
  try {
    const result = await api.postMood(mood.value, note.value.trim() || undefined)
    note.value = ''
    await api.getMood().then((r) => { moodState.value = r })
    api.getHome().then((r) => { home.value = r }).catch(() => {})
    notice.value = result.already ? '今天已经打过卡了，TA记着呢。' : '打卡完成，TA回应了你。'
  } catch { errorText.value = '打卡暂时失败，请重试。' } finally { busy.value = false }
}

function goAvatar() { uni.navigateTo({ url: '/pages/avatar/index' }) }
</script>

<style scoped>
.wx-ph { color: var(--wx-faint); }
</style>
