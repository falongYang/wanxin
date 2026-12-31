<template>
  <view class="wx-shell" :style="vars" style="padding: 0 32rpx;">
    <view class="wx-album-actions" style="padding-left: 0; padding-right: 0;">
      <text class="wx-eyebrow">灯塔小屋</text>
      <text class="wx-album-title">小小仪式</text>
      <view style="width: 120rpx;" />
    </view>

    <text class="wx-hint" style="margin: 0 0 30rpx;">在细碎的日子里，收集温柔的光。</text>

    <!-- 每日信箱 -->
    <view class="wx-card" style="position: relative; border-color: var(--wx-hairline);">
      <text v-if="unread > 0" class="wx-tile-badge wx-hero-badge">{{ unread > 9 ? '9+' : unread }}</text>
      <text class="wx-card-title">每日信箱</text>
      <text class="wx-hint" style="margin: 0 0 18rpx;">{{ unread > 0 ? '有 ' + unread + ' 封' + characterName + '写给你的信，还没拆开。' : characterName + '每天会给你写一封信，安静抵达。' }}</text>
      <button class="wx-btn" style="width: 100%;" :disabled="busy" @tap="receive">{{ unread > 0 ? '拆开这封信' : '收今天的信' }}</button>
      <text v-if="notice" class="wx-note">{{ notice }}</text>
      <view v-if="letters.length" style="margin-top: 24rpx;">
        <button
          v-for="letter in letters"
          :key="letter.id"
          class="wx-letter-item"
          :class="{ 'wx-unread': !letter.readAt }"
          @tap="markRead(letter)"
        >
          <text style="display: block; font-size: 22rpx; color: var(--wx-faint);">{{ formatDayCN(letter.day) }}</text>
          <text v-if="openingId === letter.id" class="wx-letter-letter-body">{{ letter.content }}</text>
          <text v-else style="display: block; font-size: 26rpx; color: var(--wx-muted); margin-top: 10rpx;">{{ letter.readAt ? letter.content.slice(0, 24) + (letter.content.length > 24 ? '…' : '') : '未读 · 点开这封信' }}</text>
        </button>
      </view>
    </view>

    <!-- 河灯许愿 + 小礼物 -->
    <view style="display: flex; gap: 20rpx; align-items: stretch;">
      <view class="wx-card" style="flex: 1;">
        <text class="wx-card-title">河灯许愿</text>
        <text class="wx-hint" style="margin: 0 0 14rpx;">把心事放进今晚的海里。</text>
        <input
          v-model="wishDraft"
          class="wx-mini-input"
          placeholder="今晚想许一个什么愿？"
          placeholder-class="wx-ph"
          :maxlength="120"
          @input="wishDraft = $event.detail.value"
        />
        <button class="wx-btn" style="width: 100%; min-height: 72rpx; margin-top: 14rpx; font-size: 26rpx;" :disabled="busy || !wishDraft.trim()" @tap="release">放一盏</button>
        <view v-if="wishes.length" style="margin-top: 20rpx;">
          <view v-for="wish in wishes" :key="wish.id" class="wx-wish-item">
            <view class="wx-lantern" style="margin-top: 8rpx;" />
            <view>
              <text style="display: block;">{{ wish.content }}</text>
              <text v-if="wish.blessing" style="display: block; font-size: 22rpx; color: var(--wx-goldDim); margin-top: 4rpx;">{{ wish.blessing }}</text>
            </view>
          </view>
        </view>
      </view>

      <view class="wx-card" style="flex: 1;">
        <text class="wx-card-title">小礼物</text>
        <text class="wx-hint" style="margin: 0 0 14rpx;">今天还能送 {{ Math.max(0, giftLimit - giftToday) }} 份。</text>
        <view style="display: flex; flex-wrap: wrap; gap: 10rpx;">
          <button
            v-for="kind in giftKinds"
            :key="kind.id"
            class="wx-chip"
            :disabled="busy || giftToday >= giftLimit"
            @tap="sendGift(kind)"
          >{{ kind.name }}</button>
        </view>
        <text class="wx-hint" style="display: block; margin: 16rpx 0 0;">今天已送 {{ giftToday }}/{{ giftLimit }} 份</text>
        <text v-if="giftReply" class="wx-gift-reply">—— {{ giftReply }}</text>
      </view>
    </view>

    <!-- 纪念日 -->
    <view class="wx-card">
      <text class="wx-card-title">纪念日</text>
      <text class="wx-hint" style="margin: 0 0 14rpx;">记一个重要的日子，让TA帮你一起倒数。</text>
      <input
        v-model="anniTitle"
        class="wx-mini-input"
        placeholder="比如：第一次聊天"
        placeholder-class="wx-ph"
        :maxlength="24"
        @input="anniTitle = $event.detail.value"
      />
      <view style="display: flex; gap: 14rpx; margin-top: 14rpx; align-items: center;">
        <picker mode="date" :value="anniDate" @change="anniDate = $event.detail.value">
          <view class="wx-mini-input" style="display: flex; align-items: center; min-width: 260rpx;">{{ anniDate || '选择日期' }}</view>
        </picker>
        <button class="wx-btn" style="min-height: 72rpx; padding: 8rpx 30rpx; font-size: 26rpx;" :disabled="busy || !anniTitle.trim() || !anniDate" @tap="addAnniversary">记下</button>
      </view>
      <view style="display: flex; align-items: center; gap: 10rpx; margin-top: 14rpx;">
        <switch :checked="anniYearly" color="#d9bc84" style="transform: scale(.7);" @change="anniYearly = $event.detail.value" />
        <text class="wx-small">每年重复</text>
      </view>
      <view v-if="anniversaries.length" style="margin-top: 20rpx;">
        <view v-for="row in anniversaries" :key="row.id" class="wx-anni-item">
          <view class="wx-anni-item-text">
            <text style="display: block; font-size: 28rpx; color: var(--wx-text);">{{ row.title }}</text>
            <text style="display: block; font-size: 22rpx; color: var(--wx-faint); margin-top: 4rpx;">{{ row.date }}{{ row.repeatYearly ? ' · 每年' : '' }}</text>
          </view>
          <text style="color: var(--wx-gold); font-size: 26rpx; white-space: nowrap;">{{ row.daysLeft === 0 ? '就是今天' : '还有 ' + row.daysLeft + ' 天' }}</text>
          <button class="wx-bubble-btn" style="color: var(--wx-faint);" @tap="removeAnniversary(row)">删除</button>
        </view>
      </view>
    </view>

    <text v-if="errorText" class="wx-error" style="text-align: center;">{{ errorText }}</text>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { formatDayCN } from '../../common/card-library.js'
import { pageVars } from '../../common/theme.js'

const vars = ref(pageVars())
const busy = ref(false)
const notice = ref('')
const errorText = ref('')
const characterName = ref('TA')

const letters = ref([])
const openingId = ref('')
const wishes = ref([])
const wishDraft = ref('')
const anniversaries = ref([])
const anniTitle = ref('')
const anniDate = ref('')
const anniYearly = ref(true)
const giftKinds = ref([])
const giftToday = ref(0)
const giftLimit = ref(2)
const giftReply = ref('')

const unread = computed(() => letters.value.filter((letter) => !letter.readAt).length)

onShow(() => {
  vars.value = pageVars()
  characterName.value = uni.getStorageSync('wx-character-name') || 'TA'
  load()
})

async function load() {
  api.getLetters().then((r) => { letters.value = r.letters || [] }).catch(() => {})
  api.getWishes().then((r) => { wishes.value = r.wishes || [] }).catch(() => {})
  api.getAnniversaries().then((r) => { anniversaries.value = r.anniversaries || [] }).catch(() => {})
  api.getGifts().then((r) => {
    giftKinds.value = r.kinds || []
    giftToday.value = r.today || 0
    giftLimit.value = r.limit || 2
  }).catch(() => {})
}

async function receive() {
  if (busy.value) return
  busy.value = true
  notice.value = ''
  try {
    const result = await api.receiveLetter()
    openingId.value = result.letter.id
    notice.value = result.already ? '今天的信已经收到了，往上翻翻。' : characterName.value + '给你写了一封信。'
    await api.getLetters().then((r) => { letters.value = r.letters || [] })
  } catch { errorText.value = '信笺暂时没送到，稍后再试。' } finally { busy.value = false }
}

async function markRead(letter) {
  openingId.value = letter.id
  if (letter.readAt) return
  try {
    await api.readLetter(letter.id)
    letter.readAt = new Date().toISOString()
    letters.value = [...letters.value]
  } catch { /* 已读标记失败不阻断阅读 */ }
}

async function release() {
  const content = wishDraft.value.trim()
  if (!content || busy.value) return
  busy.value = true
  try {
    const result = await api.makeWish(content)
    wishes.value = [result.wish, ...wishes.value]
    wishDraft.value = ''
    notice.value = '河灯放出去了。'
  } catch { errorText.value = '这盏灯暂时放不出去，再试一次。' } finally { busy.value = false }
}

async function addAnniversary() {
  if (busy.value) return
  busy.value = true
  try {
    await api.addAnniversary({ title: anniTitle.value.trim(), date: anniDate.value, repeatYearly: anniYearly.value })
    anniTitle.value = ''
    anniDate.value = ''
    await api.getAnniversaries().then((r) => { anniversaries.value = r.anniversaries || [] })
  } catch { errorText.value = '纪念日暂时没记上，请检查标题和日期。' } finally { busy.value = false }
}

function removeAnniversary(row) {
  uni.showModal({
    title: '删除纪念日',
    content: '删除「' + row.title + '」？',
    confirmColor: '#c0392b',
    success: async ({ confirm }) => {
      if (!confirm) return
      try {
        await api.removeAnniversary(row.id)
        anniversaries.value = anniversaries.value.filter((item) => item.id !== row.id)
      } catch { errorText.value = '暂时删不掉这条纪念日。' }
    },
  })
}

async function sendGift(kind) {
  if (busy.value) return
  busy.value = true
  try {
    const result = await api.sendGift(kind.id)
    giftToday.value = result.today
    giftReply.value = result.gift.reply
  } catch (error) {
    errorText.value = (error.message && error.message.includes('送完')) ? '今天的两份礼物已经送完了，明天再来。' : '礼物暂时没送出去，再试一次。'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.wx-ph { color: var(--wx-faint); }
.wx-mini-input {
  height: 76rpx; line-height: 76rpx; padding: 0 28rpx; border-radius: 999rpx;
  border: 1rpx solid var(--wx-line); background: var(--wx-field); color: var(--wx-text);
  font-size: 26rpx; box-sizing: border-box;
}
</style>
