<template>
  <view class="wx-shell" :style="vars" style="padding: 0 32rpx;">
    <view class="wx-album-actions" style="padding-left: 0; padding-right: 0;">
      <button class="wx-btn wx-secondary" style="min-height: 68rpx; padding: 10rpx 28rpx; font-size: 26rpx;" @tap="close">返回</button>
      <text class="wx-album-title">一起做点什么</text>
      <view style="width: 120rpx;" />
    </view>

    <text v-if="errorText" class="wx-error">{{ errorText }}</text>

    <!-- 菜单 -->
    <view v-if="state && !activity && !timerSetup" class="wx-card">
      <text class="wx-card-title">今晚做一件小事</text>
      <view class="wx-inter-menu">
        <button class="wx-chip" @tap="onPrompt">聊一个小问题</button>
        <button class="wx-chip" :disabled="busy" @tap="start('choices')">三轮二选一</button>
        <button class="wx-chip" :disabled="busy" @tap="start('story')">一起走一段</button>
        <button class="wx-chip" :disabled="busy" @tap="tryTimer">同频十分钟</button>
        <button v-if="state.seasonal" class="wx-chip" :disabled="busy" @tap="start('seasonal')">跨年零点电台</button>
      </view>

      <text class="wx-card-title" style="margin-top: 34rpx;">共养一盏灯</text>
      <text class="wx-hint" style="margin: 0 0 14rpx;">已点亮 {{ state.lamp.progress }} / 3 段夜色</text>
      <view class="wx-inter-menu" style="margin: 0;">
        <button
          v-for="[id, label] in SHADES"
          :key="id"
          class="wx-chip"
          :class="{ 'wx-chip-active': state.lamp.shade === id }"
          :disabled="busy"
          @tap="pickShade(id)"
        >{{ label }}</button>
      </view>
      <text v-if="state.lamp.progress === 3" class="wx-hint">{{ catalog && catalog.lamp }}</text>

      <view v-if="finishedActivities.length" style="margin-top: 26rpx;">
        <text class="wx-hint">完成过的互动</text>
        <view class="wx-inter-menu" style="margin-top: 12rpx;">
          <button
            v-for="item in finishedActivities"
            :key="item.id"
            class="wx-chip"
            @tap="viewFinished(item)"
          >{{ TITLES[item.kind] }}</button>
        </view>
      </view>
    </view>

    <!-- 计时设置 -->
    <view v-if="timerSetup" class="wx-card">
      <text class="wx-card-title">同频十分钟</text>
      <text class="wx-form-label" style="color: var(--wx-muted);">做一件什么事</text>
      <input v-model="note" class="wx-form-input" style="background: var(--wx-field); color: var(--wx-text); border-color: var(--wx-line);" :maxlength="120" placeholder="比如：一起听完一张专辑" @input="note = $event.detail.value" />
      <text class="wx-form-label" style="color: var(--wx-muted);">时长</text>
      <view class="wx-inter-menu" style="margin: 0 0 20rpx;">
        <button v-for="value in [5, 10, 25]" :key="value" class="wx-chip" :class="{ 'wx-chip-active': minutes === value }" @tap="minutes = value">{{ value }} 分钟</button>
      </view>
      <view style="display: flex; gap: 16rpx;">
        <button class="wx-btn" style="flex: 1;" :disabled="busy || !note.trim()" @tap="start('timer')">开始计时</button>
        <button class="wx-btn wx-secondary" style="flex: 1;" @tap="backToMenu">返回互动列表</button>
      </view>
    </view>

    <!-- 进行中的互动 -->
    <view v-if="activity" class="wx-card">
      <text class="wx-card-title">{{ TITLES[activity.kind] }}</text>

      <!-- 计时中 -->
      <template v-if="activity.kind === 'timer' && !activity.finished">
        <text style="display: block; font-size: 28rpx; color: var(--wx-text); margin-bottom: 12rpx;">{{ activity.note }}</text>
        <text style="display: block; font-size: 72rpx; color: var(--wx-gold); text-align: center; margin: 24rpx 0; font-variant-numeric: tabular-nums;">{{ timerText }}</text>
        <button class="wx-btn" style="width: 100%;" :disabled="busy" @tap="update('finish')">{{ seconds ? '提前结束' : '完成回顾' }}</button>
      </template>

      <!-- 二选一回顾帧 -->
      <view v-if="activity.kind === 'choices' && activity.steps.length" style="margin-bottom: 18rpx;">
        <view v-for="(choice, index) in activity.steps" :key="index" style="margin-bottom: 14rpx;">
          <text style="display: block; font-size: 26rpx; color: var(--wx-text);">{{ rows[index] && rows[index][0] }}</text>
          <text style="display: block; font-size: 24rpx; color: var(--wx-muted); margin-top: 6rpx;">你选了{{ choice ? rows[index][2] : rows[index][1] }}，{{ characterName }}选了{{ rows[index][3] ? rows[index][2] : rows[index][1] }}。{{ rows[index][4] }}</text>
        </view>
      </view>

      <!-- 未完成：当前幕 -->
      <template v-if="!activity.finished && current && activity.kind !== 'timer'">
        <text class="wx-hint" style="margin: 0 0 6rpx;">第 {{ activity.steps.length + 1 }} / 3 幕</text>
        <text style="display: block; font-size: 29rpx; color: var(--wx-text); line-height: 1.9; margin-bottom: 20rpx;">{{ current[0] }}</text>
        <view class="wx-inter-menu">
          <button class="wx-chip" :disabled="busy" @tap="update('step', 0)">{{ current[1] }}</button>
          <button class="wx-chip" :disabled="busy" @tap="update('step', 1)">{{ current[2] }}</button>
        </view>
      </template>

      <!-- 完成：回顾与留卡 -->
      <template v-if="activity.finished">
        <text v-if="activity.kind !== 'choices'" style="display: block; font-size: 27rpx; color: var(--wx-muted); line-height: 1.9; margin-bottom: 20rpx;">{{ summary }}</text>
        <template v-if="!recap && !savedCard">
          <button class="wx-btn" style="width: 100%;" @tap="beginRecap">留成经历卡</button>
        </template>
        <template v-if="recap">
          <text class="wx-form-label" style="color: var(--wx-muted);">标题</text>
          <input v-model="recap.title" class="wx-form-input" style="background: var(--wx-field); color: var(--wx-text); border-color: var(--wx-line);" :maxlength="60" @input="recap.title = $event.detail.value" />
          <text class="wx-form-label" style="color: var(--wx-muted);">正文</text>
          <textarea v-model="recap.body" class="wx-form-textarea" :maxlength="1000" @input="recap.body = $event.detail.value" />
          <text class="wx-hint">保存后，聊天里也会留下一条互动回顾。</text>
          <view style="display: flex; gap: 16rpx; margin-top: 16rpx;">
            <button class="wx-btn" style="flex: 1;" :disabled="busy" @tap="saveRecap">收藏</button>
            <button class="wx-btn wx-secondary" style="flex: 1;" @tap="recap = null">取消</button>
          </view>
        </template>
        <view v-if="savedCard">
          <text class="wx-note" style="color: var(--wx-gold); text-align: center;">已存入共同经历</text>
          <button class="wx-btn wx-secondary" style="width: 100%;" @tap="continueWithCard(savedCard)">从经历卡续聊</button>
        </view>
      </template>

      <button class="wx-btn wx-secondary" style="width: 100%; margin-top: 20rpx;" :disabled="busy" @tap="backToMenu">返回互动列表</button>
    </view>

    <!-- 给未来写一封信 -->
    <future-letters />
  </view>
</template>

<script setup>
import { ref, computed, watch, defineComponent, h } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { pageVars } from '../../common/theme.js'

const TITLES = { choices: '三轮二选一', story: '一起走一段', timer: '同频十分钟', seasonal: '跨年零点电台' }
const SHADES = [['amber', '暖杏'], ['blue', '夜蓝'], ['rose', '浅玫瑰']]

const vars = ref(pageVars())
const state = ref(null)
const activity = ref(null)
const timerSetup = ref(false)
const minutes = ref(10)
const note = ref('')
const recap = ref(null)
const savedCard = ref(null)
const errorText = ref('')
const busy = ref(false)
const characterName = ref('TA')
const from = ref('chat')
const now = ref(Date.now())
let timer = null

const catalog = computed(() => (state.value && state.value.catalog) || null)
const finishedActivities = computed(() => (state.value && state.value.activities.filter((item) => item.finished)) || [])
const rows = computed(() => {
  if (!activity.value || !catalog.value) return []
  if (activity.value.kind === 'choices') return catalog.value.choices
  if (activity.value.kind === 'seasonal') return catalog.value.seasonalStory
  return catalog.value.story
})
const current = computed(() => rows.value[activity.value.steps.length] || null)
const seconds = computed(() => Math.max(0, Math.ceil((((activity.value && activity.value.endsAt) || now.value) - now.value) / 1000)))
const timerText = computed(() => Math.floor(seconds.value / 60) + ':' + String(seconds.value % 60).padStart(2, '0'))
const summary = computed(() => {
  const act = activity.value
  if (!act) return ''
  if (act.kind === 'timer') return '和' + characterName.value + '一起做了这件事：' + act.note
  const ending = act.kind === 'seasonal' ? catalog.value.seasonalEndings : catalog.value.endings
  return act.steps.map((step, index) => rows.value[index][0] + ' ' + rows.value[index][step + 1]).join('\n') + '\n' + (ending[act.steps[act.steps.length - 1]] || '')
})

onLoad((options) => { if (options && options.from) from.value = options.from })
onShow(() => {
  vars.value = pageVars()
  characterName.value = uni.getStorageSync('wx-character-name') || 'TA'
  if (!state.value) {
    api.getInteractions().then((value) => { state.value = value }).catch(() => { errorText.value = '互动暂时无法载入。' })
    api.interact({ action: 'visit' }).catch(() => {})
  }
})

watch(activity, (value) => {
  if (timer) { clearInterval(timer); timer = null }
  if (value && value.endsAt && !value.finished) {
    now.value = Date.now()
    timer = setInterval(() => { now.value = Date.now() }, 1000)
  }
}, { deep: true })
onUnload(() => { if (timer) clearInterval(timer) })

async function run(action) {
  busy.value = true
  errorText.value = ''
  try { await action() }
  catch (failure) { errorText.value = failure.message || '互动暂时无法完成。' }
  finally { busy.value = false }
}

function start(kind) {
  recap.value = null
  savedCard.value = null
  void run(async () => {
    const value = await api.interact({ action: 'start', kind, minutes: minutes.value, note: note.value })
    activity.value = value.activity
    timerSetup.value = false
  })
}

function tryTimer() {
  if (state.value.activities.some((item) => item.kind === 'timer' && !item.finished)) start('timer')
  else timerSetup.value = true
}

function update(action, choice) {
  const act = activity.value
  if (!act) return
  void run(async () => {
    const value = await api.interact({ action, id: act.id, round: act.steps.length, choice })
    activity.value = value.activity
  })
}

function viewFinished(item) {
  activity.value = item
  savedCard.value = null
  recap.value = null
}

function pickShade(id) {
  void run(async () => {
    await api.interact({ action: 'shade', shade: id })
    state.value = { ...state.value, lamp: { ...state.value.lamp, shade: id } }
  })
}

function beginRecap() {
  recap.value = { title: TITLES[activity.value.kind], body: summary.value.trim() }
}

function saveRecap() {
  void run(async () => {
    const response = await api.interact({ action: 'card', id: activity.value.id, ...recap.value })
    savedCard.value = response.card
    recap.value = null
  })
}

function continueWithCard(card) {
  uni.setStorageSync('wx-chat-ref', card)
  uni.redirectTo({ url: '/pages/chat/index' })
}

function onPrompt() {
  uni.setStorageSync('wx-chat-draft', (catalog.value && catalog.value.prompt) || '')
  uni.redirectTo({ url: '/pages/chat/index' })
}

async function backToMenu() {
  activity.value = null
  recap.value = null
  savedCard.value = null
  timerSetup.value = false
  state.value = await api.getInteractions()
}

function close() {
  if (from.value === 'foyer') uni.reLaunch({ url: '/pages/foyer/index' })
  else uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/foyer/index' }) })
}

/* ---------- 给未来写一封信（内联子组件，未就绪信件开启/撤回）---------- */
const FutureLetters = defineComponent({
  setup() {
    const letters = ref([])
    const recipient = ref('self')
    const date = ref('')
    const text = ref('')
    const error = ref('')
    const busy = ref(false)
    const shanghaiDate = (offsetDays) => {
      const shifted = new Date(Date.now() + offsetDays * 86400000 + 8 * 3600000)
      const pad = (n) => (n < 10 ? '0' + n : '' + n)
      return shifted.getUTCFullYear() + '-' + pad(shifted.getUTCMonth() + 1) + '-' + pad(shifted.getUTCDate())
    }
    const tomorrow = shanghaiDate(1)
    const week = shanghaiDate(7)

    onShow(() => {
      api.getInteractions().then((value) => { letters.value = (value && value.letters) || [] }).catch(() => { error.value = '未来信件暂时无法载入。' })
    })

    async function write() {
      if (busy.value) return
      busy.value = true
      error.value = ''
      try {
        const response = await api.interact({ action: 'letter', date: date.value, recipient: recipient.value, text: text.value })
        letters.value = letters.value.filter((item) => item.id !== response.letter.id).concat(response.letter)
        text.value = ''
      } catch (failure) {
        error.value = failure.message || '信件暂未保存。'
      } finally {
        busy.value = false
      }
    }

    async function act(action, id) {
      busy.value = true
      error.value = ''
      try {
        const response = await api.interact({ action, id })
        letters.value = action === 'retract' ? letters.value.filter((item) => item.id !== id) : letters.value.map((item) => (item.id === id && response.letter ? response.letter : item))
      } catch (failure) {
        error.value = failure.message || '暂时无法处理这封信。'
      } finally {
        busy.value = false
      }
    }

    return () => h('view', { class: 'wx-card' }, [
      h('text', { class: 'wx-card-title' }, '给未来写一封信'),
      h('view', { style: 'display: flex; gap: 14rpx; align-items: center; margin-bottom: 14rpx;' }, [
        h('text', { style: 'font-size: 25rpx; color: var(--wx-muted);' }, '收信人'),
        h('picker', { mode: 'selector', range: ['给自己', '给角色'], value: recipient.value === 'self' ? 0 : 1, onChange: (e) => { recipient.value = Number(e.detail.value) === 0 ? 'self' : 'character' } }, [
          h('view', { class: 'wx-chip' }, recipient.value === 'self' ? '给自己' : '给角色'),
        ]),
        h('button', { class: 'wx-chip', onClick: () => { date.value = tomorrow } }, '明天'),
        h('button', { class: 'wx-chip', onClick: () => { date.value = week } }, '一周后'),
      ]),
      h('view', { style: 'display: flex; gap: 14rpx; align-items: center; margin-bottom: 14rpx;' }, [
        h('text', { style: 'font-size: 25rpx; color: var(--wx-muted);' }, '开启日期'),
        h('picker', { mode: 'date', value: date.value, start: tomorrow, onChange: (e) => { date.value = e.detail.value } }, [
          h('view', { class: 'wx-chip' }, date.value || '选择日期'),
        ]),
      ]),
      h('textarea', {
        class: 'wx-form-textarea',
        style: 'min-height: 160rpx; margin-bottom: 16rpx;',
        placeholder: '写点想说的话…',
        value: text.value,
        onInput: (e) => { text.value = e.detail.value },
      }),
      h('button', { class: 'wx-btn', style: 'width: 100%;', disabled: busy.value || !text.value.trim() || !date.value, onClick: write }, '封存信件'),
      error.value ? h('text', { class: 'wx-error' }, error.value) : null,
      letters.value.length
        ? h('view', { style: 'margin-top: 24rpx;' }, letters.value.map((letter) =>
            h('view', { key: letter.id, style: 'padding: 20rpx 26rpx; border: 1rpx solid var(--wx-line); border-radius: 24rpx; margin-bottom: 14rpx;' }, [
              h('text', { style: 'display: block; font-size: 25rpx; color: var(--wx-muted); margin-bottom: 10rpx;' }, letter.day + ' · ' + (letter.recipient === 'self' ? '写给自己' : '写给角色')),
              letter.opened
                ? h('text', { style: 'display: block; font-size: 26rpx; color: var(--wx-text); line-height: 1.8;' }, letter.text)
                : h('view', { style: 'display: flex; gap: 14rpx;' }, [
                    h('button', { class: 'wx-chip', disabled: busy.value || !letter.ready, onClick: () => act('open', letter.id) }, '开启'),
                    h('button', { class: 'wx-chip', disabled: busy.value, onClick: () => act('retract', letter.id) }, '撤回'),
                  ]),
            ])))
        : null,
    ])
  },
})
</script>
