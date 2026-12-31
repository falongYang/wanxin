<template>
  <view class="wx-shell" :style="vars">
    <view class="wx-album-actions">
      <button class="wx-btn wx-secondary" style="min-height: 68rpx; padding: 10rpx 28rpx; font-size: 26rpx;" @tap="back">
        {{ isPreview ? '取消预览' : '返回' }}
      </button>
      <text class="wx-eyebrow">共同经历</text>
      <text class="wx-album-title">{{ isPreview ? '预览经历卡' : '经历卡' }}</text>
      <view style="width: 120rpx;" />
    </view>

    <view v-if="draft" style="padding: 0 32rpx;">
      <view class="wx-letter-paper">
        <text class="wx-paper-date">与你 · 共同经历</text>
        <template v-if="editing">
          <text class="wx-form-label">标题</text>
          <input v-model="draft.title" class="wx-form-input" :maxlength="60" placeholder="给这段经历起个名字" placeholder-class="wx-ph" @input="draft.title = $event.detail.value" />
          <text class="wx-form-label">正文</text>
          <textarea v-model="draft.body" class="wx-form-textarea" :maxlength="1000" placeholder="记下这段经历" placeholder-class="wx-ph" @input="draft.body = $event.detail.value" />
        </template>
        <template v-else>
          <text class="wx-paper-title" style="display: block;">{{ draft.title }}</text>
          <text class="wx-paper-body" style="margin-top: 8rpx;">{{ draft.body }}</text>
        </template>
        <text class="wx-paper-date" style="display: block; margin-top: 22rpx;">{{ formatDateCN(draft.createdAt) }}</text>
      </view>

      <view style="margin: 14rpx 0 8rpx;">
        <button class="wx-btn wx-secondary" style="width: 100%;" @tap="showSource = !showSource">{{ showSource ? '收起来源原文' : '查看来源原文' }}</button>
      </view>
      <view v-if="showSource" class="wx-card">
        <text style="font-size: 27rpx; color: var(--wx-muted); line-height: 1.9; word-break: break-all;">{{ draft.sourceContent || '来源原文暂不可用。' }}</text>
      </view>

      <view style="display: flex; flex-wrap: wrap; gap: 16rpx; margin-top: 20rpx;">
        <button v-if="editing" class="wx-btn" style="flex: 1; min-width: 280rpx;" :disabled="busy || !draft.title.trim() || !draft.body.trim()" @tap="save">
          {{ draft.id ? '保存修改' : '收藏' }}
        </button>
        <button v-if="editing && draft.id" class="wx-btn wx-secondary" style="flex: 1; min-width: 280rpx;" @tap="cancelEdit">取消修改</button>
        <button v-if="!editing" class="wx-btn wx-secondary" style="flex: 1; min-width: 280rpx;" @tap="continueFrom">从这里继续聊</button>
        <button v-if="!editing" class="wx-btn wx-secondary" style="flex: 1; min-width: 280rpx;" @tap="viewSource">查看来源</button>
        <button v-if="!editing && draft.id" class="wx-btn wx-ghost" style="flex: 1; min-width: 280rpx;" @tap="startEdit">编辑</button>
        <button v-if="draft.id && !editing" class="wx-btn wx-ghost" style="flex: 1; min-width: 280rpx; color: #ff9d8a; border-color: #ff9d8a66;" @tap="removeCard">删除卡片</button>
      </view>

      <text v-if="notice" class="wx-notice" style="text-align: center;">{{ notice }}</text>
      <text v-if="errorText" class="wx-error" style="text-align: center;">{{ errorText }}</text>
    </view>

    <view v-else-if="!loading" class="wx-empty" style="margin: 80rpx 48rpx; padding: 60rpx 30rpx;">
      <text>这张经历卡不在了。</text>
      <button class="wx-btn wx-secondary" @tap="backToList">回到列表</button>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { formatDateCN } from '../../common/card-library.js'
import { pageVars } from '../../common/theme.js'

const vars = ref(pageVars())
const draft = ref(null)
const editing = ref(false)
const busy = ref(false)
const notice = ref('')
const errorText = ref('')
const showSource = ref(false)
const sourceId = ref('')
const loading = ref(true)
const original = ref(null)

const isPreview = computed(() => !draft.value || (!draft.value.id && editing.value))

onLoad((options) => {
  // 路径 A：从聊天页带来待编辑的预览草稿（storage）
  const pending = uni.getStorageSync('wx-card-draft')
  if (pending && pending.sourceMessageId) {
    uni.removeStorageSync('wx-card-draft')
    draft.value = pending
    editing.value = !!pending.editing
    original.value = { ...pending }
    loading.value = false
    return
  }
  // 路径 B：从列表打开已收藏的卡（id）
  sourceId.value = (options && options.id) || ''
})

onShow(() => {
  vars.value = pageVars()
  if (sourceId.value && loading.value) loadCard()
})

async function loadCard() {
  try {
    const result = await api.getCard(sourceId.value)
    draft.value = { ...result.card, sourceContent: result.card.sourceContent || '' }
    editing.value = false
    original.value = { ...draft.value }
  } catch (error) {
    errorText.value = ''
    draft.value = null
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!draft.value || busy.value) return
  busy.value = true
  errorText.value = ''
  try {
    const { id, title, body, sourceMessageId } = draft.value
    const result = id
      ? await api.updateCard(id, { title, body })
      : await api.saveCard({ title, body, sourceMessageId })
    draft.value = { ...result.card, sourceContent: draft.value.sourceContent || '' }
    editing.value = false
    notice.value = id ? '已保存修改' : '已存入共同经历'
  } catch (error) {
    errorText.value = error.message || '操作暂时无法完成，请重试。'
  } finally {
    busy.value = false
  }
}

function startEdit() { original.value = { ...draft.value }; editing.value = true }
function cancelEdit() { draft.value = { ...original.value, sourceContent: draft.value.sourceContent }; editing.value = false }

function continueFrom() {
  uni.setStorageSync('wx-chat-ref', draft.value)
  uni.redirectTo({ url: '/pages/chat/index' })
}

function viewSource() {
  uni.setStorageSync('wx-chat-jump', draft.value.sourceMessageId)
  uni.redirectTo({ url: '/pages/chat/index' })
}

function removeCard() {
  uni.showModal({
    title: '删除经历卡',
    content: '删除这张经历卡？删除后无法恢复。',
    confirmText: '删除',
    confirmColor: '#c0392b',
    success: async ({ confirm }) => {
      if (!confirm) return
      try {
        await api.deleteCard(draft.value.id)
        uni.redirectTo({ url: '/pages/cards/index' })
      } catch (error) {
        errorText.value = error.message || '暂时无法删除，请重试。'
      }
    },
  })
}

function back() {
  if (isPreview.value) backToList()
  else uni.navigateBack({ fail: () => backToList() })
}
function backToList() { uni.redirectTo({ url: '/pages/cards/index' }) }
</script>

<style scoped>
.wx-ph { color: #9c8c72; }
</style>
