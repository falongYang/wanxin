<template>
  <view class="wx-shell" :style="vars" style="padding: 0 32rpx;">
    <view class="wx-album-actions" style="padding-left: 0; padding-right: 0;">
      <text class="wx-eyebrow">顺手的事</text>
      <text class="wx-album-title">生活服务</text>
      <view style="width: 120rpx;" />
    </view>

    <text class="wx-hint" style="margin: 0 0 30rpx;">由你的设备决定打开 App 还是网页；晚信不接入平台接口，也不代你操作任何账号。</text>

    <view v-if="!catalog.length" style="text-align: center; padding: 80rpx 0;">
      <text class="wx-muted">正在加载服务目录…</text>
    </view>

    <view v-for="group in groups" :key="group.label" class="wx-service-group">
      <view class="wx-service-group-h">{{ group.label }}<text style="font-size: 22rpx; color: var(--wx-faint);"> · {{ group.note }}</text></view>
      <view class="wx-service-grid">
        <button v-for="service in group.items" :key="service.id" class="wx-service-item" @tap="openService(service)">
          <text style="display: block; font-size: 28rpx; color: var(--wx-text); font-family: 'Songti SC', 'Noto Serif SC', serif;">{{ service.name }}</text>
          <text style="display: block; font-size: 22rpx; color: var(--wx-faint); margin-top: 8rpx;">打开 App / 网页</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { pageVars } from '../../common/theme.js'

const isH5 = typeof window !== 'undefined' && typeof document !== 'undefined'

// 分组场景注释（与根工程 SCENE_NOTES 同源）
const SCENE_NOTES = {
  eat: '深夜饿了，不用硬扛',
  buy: '想要的东西，睡前就能到',
  watch: '一起看的深夜档',
  read: '睡前翻几页就好',
  listen: '把耳机分你一只',
  go: '出门的路，交给地图',
}
const AUTH_KEY = 'wanxin.services.authorized'

const vars = ref(pageVars())
const catalog = ref([])

const groups = ref([])
function regroup() {
  const out = []
  for (const service of catalog.value) {
    const found = out.find((g) => g.label === service.categoryLabel)
    if (found) found.items.push(service)
    else out.push({ label: service.categoryLabel, note: SCENE_NOTES[service.category] || '', items: [service] })
  }
  groups.value = out
}

onMounted(async () => {
  try {
    const result = await api.getServices()
    catalog.value = result.services || []
    regroup()
  } catch (error) {
    uni.showToast({ title: error.message || '暂时无法加载生活服务', icon: 'none' })
  }
})
onShow(() => { vars.value = pageVars() })

function openService(service) {
  const auth = uni.getStorageSync(AUTH_KEY)
  const go = () => {
    api.serviceClick(service.id).catch(() => {})
    if (isH5) {
      window.location.href = service.scheme
      setTimeout(() => { if (!document.hidden) window.location.href = service.web }, 900)
    } else {
      // 小程序端无法直接唤起其他 App：复制网页版链接，用户自行在浏览器打开
      uni.setClipboardData({ data: service.web, success: () => uni.showToast({ title: '已复制网页版链接，请在浏览器打开', icon: 'none' }) })
    }
  }
  if (auth === '1') return go()
  uni.showModal({
    title: '打开「' + service.name + '」',
    content: '晚信将在你的设备上打开「' + service.name + '」：已安装会尝试唤起 App，否则打开网页版。外部应用完全由你自行操作，晚信不会替你下单，也不会触碰你的账号。允许继续吗？',
    success: ({ confirm }) => {
      if (!confirm) return
      uni.setStorageSync(AUTH_KEY, '1')
      go()
    },
  })
}
</script>
