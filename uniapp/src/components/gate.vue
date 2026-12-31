<template>
  <view class="wx-gate">
    <view class="wx-sky">
      <view class="wx-arc" />
      <view class="wx-stars" :style="starStyle" />
      <text class="wx-brand">晚 信</text>
      <text class="wx-tagline">把今晚，慢慢说给我听</text>
    </view>

    <view class="wx-gate-lead">
      <text>欢迎来到晚信。晚信面向成年人，你将与 AI 虚构角色对话。</text>
    </view>

    <view class="wx-cards">
      <view
        v-for="item in characters"
        :key="item.id"
        class="wx-character-card"
        :class="{ 'wx-active': pickedId === item.id }"
        @tap="pickedId = item.id"
      >
        <view class="wx-pick-avatar">
          <image :src="circleAvatar(item.id)" mode="aspectFill" />
        </view>
        <view class="wx-pick-text">
          <text class="wx-pick-name">{{ item.name }}</text>
          <text class="wx-pick-scene">{{ item.scene }}</text>
          <text class="wx-pick-intro">{{ item.intro }}</text>
          <text class="wx-pick-opening">“{{ item.opening }}”</text>
        </view>
        <view class="wx-pick-dot" />
      </view>
    </view>

    <view v-if="accessRequired" class="wx-invite">
      <view class="wx-invite-label">邀请码 · 只可兑换一次</view>
      <view class="wx-invite-input">
        <input
          v-model="inviteToken"
          password
          placeholder="粘贴你收到的邀请码"
          placeholder-class="wx-ph"
          maxlength="256"
          @input="inviteToken = $event.detail.value"
        />
      </view>
      <text class="wx-footnote">邀请码仅可兑换一次。清除会话或丢失身份后，请联系邀请人补发。</text>
    </view>

    <view style="padding: 30rpx 48rpx 20rpx;">
      <button
        class="wx-btn"
        :style="{ width: '100%' }"
        :disabled="busy || (accessRequired && !inviteToken.trim())"
        @tap="confirm"
      >我已年满 18 岁</button>
      <text v-if="errorText" class="wx-error">{{ errorText }}</text>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { characters } from '../data/characters.js'
import { circleAvatar } from '../common/avatar.js'

defineProps({
  accessRequired: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  errorText: { type: String, default: '' },
})
const emit = defineEmits(['confirm'])

const pickedId = ref(characters[0].id)
const inviteToken = ref('')

const starStyle = {
  backgroundImage:
    'radial-gradient(3rpx 3rpx at 12% 22%, #e8dcb8, transparent 100%),' +
    'radial-gradient(2rpx 2rpx at 28% 68%, #cfd6e6, transparent 100%),' +
    'radial-gradient(3rpx 3rpx at 42% 34%, #e8dcb8, transparent 100%),' +
    'radial-gradient(2rpx 2rpx at 55% 12%, #aeb8cf, transparent 100%),' +
    'radial-gradient(3rpx 3rpx at 68% 52%, #e8dcb8, transparent 100%),' +
    'radial-gradient(2rpx 2rpx at 79% 80%, #cfd6e6, transparent 100%),' +
    'radial-gradient(3rpx 3rpx at 88% 28%, #e8dcb8, transparent 100%),' +
    'radial-gradient(2rpx 2rpx at 33% 88%, #aeb8cf, transparent 100%)',
  opacity: '.55',
  pointerEvents: 'none',
}

function confirm() {
  emit('confirm', { characterId: pickedId.value, inviteToken: inviteToken.value.trim() })
}
</script>

<style scoped>
.wx-gate { display: block; }
.wx-ph { color: var(--wx-faint); }
</style>
