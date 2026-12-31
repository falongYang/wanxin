<template>
  <view class="wx-card">
    <text class="wx-card-title">给未来写一封信</text>

    <view style="display: flex; gap: 14rpx; align-items: center; margin-bottom: 14rpx; flex-wrap: wrap;">
      <text style="font-size: 25rpx; color: var(--wx-muted);">收信人</text>
      <picker mode="selector" :range="['给自己', '给角色']" :value="recipient === 'self' ? 0 : 1" @change="onRecipient">
        <view class="wx-chip">{{ recipient === 'self' ? '给自己' : '给角色' }}</view>
      </picker>
      <button class="wx-chip" @tap="date = tomorrow">明天</button>
      <button class="wx-chip" @tap="date = week">一周后</button>
    </view>

    <view style="display: flex; gap: 14rpx; align-items: center; margin-bottom: 14rpx;">
      <text style="font-size: 25rpx; color: var(--wx-muted);">开启日期</text>
      <picker mode="date" :value="date" :start="tomorrow" @change="onDate">
        <view class="wx-chip">{{ date || '选择日期' }}</view>
      </picker>
    </view>

    <textarea
      v-model="text"
      class="wx-form-textarea"
      style="min-height: 160rpx; margin-bottom: 16rpx;"
      :maxlength="500"
      placeholder="写点想说的话…"
      placeholder-class="wx-ph"
    />
    <button class="wx-btn" style="width: 100%;" :disabled="busy || !text.trim() || !date" @tap="write">封存信件</button>
    <text v-if="error" class="wx-error">{{ error }}</text>

    <view v-if="letters.length" style="margin-top: 24rpx;">
      <view v-for="letter in letters" :key="letter.id" style="padding: 20rpx 26rpx; border: 1rpx solid var(--wx-line); border-radius: 24rpx; margin-bottom: 14rpx;">
        <text style="display: block; font-size: 25rpx; color: var(--wx-muted); margin-bottom: 10rpx;">{{ letter.day }} · {{ letter.recipient === 'self' ? '写给自己' : '写给角色' }}</text>
        <text v-if="letter.opened" style="display: block; font-size: 26rpx; color: var(--wx-text); line-height: 1.8;">{{ letter.text }}</text>
        <view v-else style="display: flex; gap: 14rpx;">
          <button class="wx-chip" :disabled="busy || !letter.ready" @tap="act('open', letter.id)">开启</button>
          <button class="wx-chip" :disabled="busy" @tap="act('retract', letter.id)">撤回</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
// 给未来写一封信（服务端契约：letter = { id, day, recipient, ready, opened, text? }，未开的信不返回正文）
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'

const letters = ref([])
const recipient = ref('self')
const date = ref('')
const text = ref('')
const error = ref('')
const busy = ref(false)

function shanghaiDate(offsetDays) {
  const shifted = new Date(Date.now() + offsetDays * 86400000 + 8 * 3600000)
  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  return shifted.getUTCFullYear() + '-' + pad(shifted.getUTCMonth() + 1) + '-' + pad(shifted.getUTCDate())
}
const tomorrow = shanghaiDate(1)
const week = shanghaiDate(7)

function onRecipient(e) { recipient.value = Number(e.detail.value) === 0 ? 'self' : 'character' }
function onDate(e) { date.value = e.detail.value }

onShow(() => {
  api.getInteractions().then((value) => { letters.value = (value && value.letters) || [] }).catch(() => { error.value = '未来信件暂时无法载入。' })
})

async function write() {
  const content = text.value.trim()
  if (busy.value || !content || !date.value) return
  busy.value = true
  error.value = ''
  try {
    const response = await api.interact({ action: 'letter', date: date.value, recipient: recipient.value, text: content })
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
    letters.value = action === 'retract'
      ? letters.value.filter((item) => item.id !== id)
      : letters.value.map((item) => (item.id === id && response.letter ? response.letter : item))
  } catch (failure) {
    error.value = failure.message || '暂时无法处理这封信。'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.wx-ph { color: var(--wx-faint); }
</style>
