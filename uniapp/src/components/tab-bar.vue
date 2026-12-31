<template>
  <view class="wx-tabbar-shell">
    <view class="wx-tabbar" :style="vars">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        class="wx-tab-item"
        :class="{ 'wx-tabbar-active': current === tab.key }"
        @tap="go(tab)"
      >{{ tab.label }}</button>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { pageVars, getTheme } from '../common/theme.js'

const props = defineProps({
  current: { type: String, required: true }, // foyer | moments | me
})
const vars = computed(() => pageVars())
const tabs = [
  { key: 'foyer', label: '玄关', url: '/pages/foyer/index' },
  { key: 'moments', label: '朋友圈', url: '/pages/moments/index' },
  { key: 'me', label: '我的', url: '/pages/me/index' },
]
function go(tab) {
  if (tab.key === props.current) return
  uni.reLaunch({ url: tab.url })
}
</script>
