<template>
  <view class="wx-shell" :style="vars">
    <view class="wx-album-actions">
      <button class="wx-btn wx-secondary" style="min-height: 68rpx; padding: 10rpx 28rpx; font-size: 26rpx;" @tap="back">返回</button>
      <text class="wx-eyebrow">河灯航程</text>
      <text class="wx-album-title">共同经历</text>
      <view style="width: 120rpx;" />
    </view>

    <view class="wx-card-search" style="padding: 0 32rpx;">
      <input
        v-model="query"
        placeholder="寻找一个片段（搜索标题或正文）"
        placeholder-class="wx-ph"
        @input="query = $event.detail.value"
      />
      <button v-if="query" class="wx-btn wx-secondary" style="min-height: 88rpx; padding: 0 30rpx; font-size: 26rpx;" @tap="query = ''">清空</button>
    </view>
    <text class="wx-card-count">{{ query.trim() ? '找到 ' + visibleCards.length + ' 段共同经历' : '共 ' + cards.length + ' 段共同经历' }}</text>

    <view v-if="!cards.length" class="wx-empty" style="margin: 60rpx 32rpx; padding: 60rpx 30rpx;">
      <view style="display: flex; gap: 20rpx;">
        <view class="wx-lantern dim" /><view class="wx-lantern dim" /><view class="wx-lantern dim" />
      </view>
      <text>这里会收好你与TA的片段。</text>
      <text>回到聊天，选择想留下的消息做成经历卡。</text>
    </view>
    <view v-else-if="!visibleCards.length" style="padding: 60rpx 48rpx; text-align: center;">
      <text class="wx-muted">没有找到这个片段，换个关键词或清空搜索试试。</text>
    </view>

    <view v-for="group in cardGroups" :key="group.key" class="wx-card-month">
      <view class="wx-card-month-h">{{ group.label }} · {{ group.cards.length }} 段</view>
      <view class="wx-card-river">
        <button v-for="card in group.cards" :key="card.id" class="wx-letter-paper" @tap="openCard(card)">
          <view class="wx-paper-head">
            <view class="wx-lantern" style="margin-right: 16rpx;" />
            <text class="wx-paper-title">{{ card.title }}</text>
          </view>
          <text class="wx-paper-date">{{ formatDateCN(card.createdAt) }}</text>
          <text class="wx-paper-body wx-clamp-3">{{ card.body }}</text>
        </button>
      </view>
    </view>

    <text v-if="errorText" class="wx-error" style="padding: 0 48rpx;">{{ errorText }}</text>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { groupCards, formatDateCN } from '../../common/card-library.js'
import { pageVars } from '../../common/theme.js'

const vars = ref(pageVars())
const cards = ref([])
const query = ref('')
const errorText = ref('')
const from = ref('chat') // chat | foyer
let loaded = false

const cardGroups = computed(() => groupCards(cards.value, query.value))
const visibleCards = computed(() => cardGroups.value.flatMap((group) => group.cards))

onLoad((options) => { if (options && options.from) from.value = options.from })
onShow(() => { vars.value = pageVars(); load() })

async function load() {
  try {
    const result = await api.getCards()
    cards.value = (result && result.cards) || []
    loaded = true
  } catch (error) {
    if (!loaded) errorText.value = error.message || '暂时无法加载，请重试。'
  }
}

function openCard(card) {
  uni.navigateTo({ url: '/pages/cards/detail?id=' + card.id })
}

function back() {
  if (from.value === 'foyer') uni.reLaunch({ url: '/pages/foyer/index' })
  else uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/foyer/index' }) })
}
</script>

<style scoped>
.wx-ph { color: var(--wx-faint); }
.wx-paper-head { display: flex; align-items: center; }
</style>
