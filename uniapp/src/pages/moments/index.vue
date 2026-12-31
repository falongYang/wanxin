<template>
  <view class="wx-shell" :style="vars" style="padding: 0 32rpx;">
    <view class="wx-album-actions" style="padding-left: 0; padding-right: 0;">
      <text class="wx-eyebrow">此刻</text>
      <text class="wx-album-title">{{ characterName }}与我的朋友圈</text>
      <view style="width: 120rpx;" />
    </view>

    <view class="wx-card">
      <textarea
        v-model="draft"
        class="wx-form-textarea"
        :maxlength="500"
        style="min-height: 140rpx; background: var(--wx-field); color: var(--wx-text);"
        placeholder="此刻想留下一句…"
        placeholder-class="wx-ph"
        @input="draft = $event.detail.value"
      />
      <view class="wx-tags">
        <button
          v-for="tag in TAGS"
          :key="tag"
          class="wx-tag-chip"
          :class="{ 'wx-chip-active': moodTag === tag }"
          @tap="moodTag = moodTag === tag ? '' : tag"
        >{{ tag }}</button>
      </view>
      <view style="display: flex; gap: 16rpx;">
        <button class="wx-btn" style="flex: 1;" :disabled="busy || !draft.trim()" @tap="post">发布</button>
        <button class="wx-btn wx-secondary" style="flex: 1;" :disabled="busy || characterToday" @tap="refreshByCharacter">
          {{ characterToday ? characterName + '今天发过了' : '让' + characterName + '也发一条' }}
        </button>
      </view>
    </view>

    <text v-if="notice" class="wx-notice">{{ notice }}</text>

    <view v-if="!moments.length" class="wx-empty" style="padding: 100rpx 40rpx;">
      <view style="display: flex; gap: 20rpx;">
        <view class="wx-lantern dim" /><view class="wx-lantern dim" /><view class="wx-lantern dim" />
      </view>
      <text>还没有动态。留下一句，或者让TA先说。</text>
    </view>

    <view v-for="group in groupedMoments" :key="group.day">
      <view class="wx-moment-day">{{ group.day }}</view>
      <view
        v-for="moment in group.items"
        :key="moment.id"
        class="wx-moment"
        :class="{ 'wx-character': moment.author === 'character' }"
      >
        <view class="wx-moment-head">
          <text class="wx-moment-author">{{ moment.author === 'character' ? characterName : '我' }}</text>
          <text v-if="moment.moodTag" class="wx-moment-tag">· {{ moment.moodTag }}</text>
          <text class="wx-moment-time">{{ momentTime(moment.createdAt) }}</text>
        </view>
        <text class="wx-moment-body">{{ moment.content }}</text>
        <view class="wx-moment-tools">
          <button class="wx-pill-btn" :class="{ 'wx-liked': moment.liked }" @tap="like(moment)">
            {{ moment.liked ? '♥' : '♡' }} {{ moment.likes || '' }}
          </button>
          <button class="wx-pill-btn" @tap="toggleComment(moment)">评论</button>
        </view>
        <view v-if="moment.comments.length" class="wx-moment-comments">
          <view v-for="comment in moment.comments" :key="comment.id" class="wx-comment-line">
            <text class="wx-strong">{{ comment.author === 'character' ? characterName : '我' }}</text>
            <text> {{ comment.content }}</text>
          </view>
        </view>
        <view v-if="commenting === moment.id" style="display: flex; gap: 12rpx; margin-top: 20rpx;">
          <input
            v-model="commentDraft"
            class="wx-comment-input"
            placeholder="想说一句…"
            placeholder-class="wx-ph"
            style="flex: 1;"
            :maxlength="300"
            @input="commentDraft = $event.detail.value"
          />
          <button class="wx-btn" style="min-height: 88rpx; padding: 0 32rpx;" :disabled="!commentDraft.trim()" @tap="comment(moment)">发送</button>
        </view>
      </view>
    </view>
  </view>

  <tab-bar current="moments" />
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { pageVars } from '../../common/theme.js'
import tabBar from '../../components/tab-bar.vue'

const TAGS = ['开心', '平静', '想念', '感触', '夜航', '随想']

const vars = ref(pageVars())
const moments = ref([])
const draft = ref('')
const moodTag = ref('')
const characterToday = ref(false)
const busy = ref(false)
const notice = ref('')
const commenting = ref(null)
const commentDraft = ref('')

const characterName = computed(() => uni.getStorageSync('wx-character-name') || 'TA')

const groupedMoments = computed(() => {
  const groups = []
  let last = null
  for (const moment of moments.value) {
    const day = dayLabel(moment.createdAt)
    if (last && last.day === day) last.items.push(moment)
    else { last = { day, items: [moment] }; groups.push(last) }
  }
  return groups
})

function dayLabel(iso) {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return '某一天'
  const shifted = new Date(time + 8 * 3600000)
  const now = new Date(Date.now() + 8 * 3600000)
  if (shifted.getUTCFullYear() === now.getUTCFullYear() && shifted.getUTCMonth() === now.getUTCMonth() && shifted.getUTCDate() === now.getUTCDate()) return '今天'
  return (shifted.getUTCMonth() + 1) + '月' + shifted.getUTCDate() + '日'
}
function momentTime(iso) {
  const shifted = new Date(Date.parse(iso) + 8 * 3600000)
  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  return (shifted.getUTCMonth() + 1) + '/' + shifted.getUTCDate() + ' ' + pad(shifted.getUTCHours()) + ':' + pad(shifted.getUTCMinutes())
}

onShow(() => {
  vars.value = pageVars()
  load()
})

async function load() {
  try {
    const result = await api.getMoments()
    moments.value = result.moments || []
    characterToday.value = !!result.characterToday
  } catch (error) {
    notice.value = error.message || '暂时无法加载朋友圈。'
  }
}

async function post() {
  const content = draft.value.trim()
  if (!content || busy.value) return
  busy.value = true
  try {
    await api.postMoment(content, moodTag.value || undefined)
    draft.value = ''
    moodTag.value = ''
    await load()
    notice.value = '已发布。'
  } catch (error) {
    notice.value = error.message || '发布失败，请重试。'
  } finally {
    busy.value = false
  }
}

async function refreshByCharacter() {
  if (busy.value || characterToday.value) return
  busy.value = true
  try {
    const result = await api.refreshMoment()
    if (!result.already) { await load(); notice.value = characterName.value + '发了一条新动态。' }
    else { characterToday.value = true; notice.value = 'TA今天已经发过一条了，明天再来。' }
  } catch (error) {
    notice.value = error.message || 'TA暂时发不出来，稍后再试。'
  } finally {
    busy.value = false
  }
}

async function like(moment) {
  try {
    const result = await api.likeMoment(moment.id)
    moment.likes = result.moment.likes
    moment.liked = result.moment.liked
    moments.value = [...moments.value]
  } catch { notice.value = '点赞失败。' }
}

function toggleComment(moment) {
  commenting.value = commenting.value === moment.id ? null : moment.id
  commentDraft.value = ''
}

async function comment(moment) {
  const content = commentDraft.value.trim()
  if (!content) return
  try {
    const result = await api.commentMoment(moment.id, content)
    moment.comments = [...moment.comments, result.comment]
    moments.value = [...moments.value]
    commentDraft.value = ''
    commenting.value = null
  } catch { notice.value = '评论失败。' }
}
</script>

<style scoped>
.wx-ph { color: var(--wx-faint); }
.wx-moment-day {
  text-align: center; color: var(--wx-gold); font-size: 26rpx; letter-spacing: 20rpx;
  margin: 30rpx 0 24rpx;
}
.wx-comment-input {
  height: 88rpx; line-height: 88rpx; padding: 0 36rpx; border-radius: 999rpx;
  border: 1rpx solid var(--wx-line); background: var(--wx-field); color: var(--wx-text); font-size: 28rpx;
}
</style>
