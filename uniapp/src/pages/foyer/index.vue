<template>
  <view class="wx-shell" :style="vars">
    <!-- 门页：未建立会话 -->
    <gate
      v-if="stage === 'gate'"
      :access-required="accessRequired"
      :busy="busy"
      :error-text="errorText"
      @confirm="confirmAge"
    />

    <!-- 加载 / 错误 -->
    <view v-else-if="stage === 'loading'" class="wx-sky" style="padding-top: 320rpx;">
      <text class="wx-tagline">{{ errorText ? '暂时连不上电台' : '正在打开晚信…' }}</text>
      <view style="margin-top: 40rpx; display: flex; justify-content: center;">
        <button v-if="errorText" class="wx-btn" @tap="load">重试</button>
      </view>
    </view>

    <!-- 玄关 -->
    <template v-else>
      <view class="wx-sky">
        <view class="wx-arc" />
        <view class="wx-stars" :style="starStyle" />
        <text class="wx-brand">晚 信</text>
        <text class="wx-tagline">{{ greet }} · 今晚节目单</text>
      </view>

      <view class="wx-foyer">
        <view class="wx-foyer-article">
          <view class="wx-radio-text">
            <text class="wx-greet">{{ character.scene.split('·')[0].trim() }}</text>
            <view class="wx-foyer-name-row">
              <text class="wx-foyer-name">{{ character.name }}</text>
              <text class="wx-chat-sub" style="margin: 14rpx 0 0 14rpx;">AI 虚构角色</text>
            </view>
            <text class="wx-foyer-opening">“{{ character.opening }}”</text>
            <view v-if="home && home.care && home.care.today" class="wx-care-note">
              <text>✦ TA 今晚的小纸条：{{ home.care.today }}</text>
            </view>
            <view class="wx-bond">
              <view class="wx-bond-head">
                <text class="wx-bond-title">羁绊 · {{ bond.title }}</text>
                <text class="wx-bond-meta">{{ bond.points }} 点 · Lv.{{ bond.level }}</text>
              </view>
              <view class="wx-bond-track">
                <view class="wx-bond-bar" :style="{ width: bond.progress + '%' }" />
              </view>
            </view>
            <button class="wx-btn" :style="{ width: '100%' }" :disabled="busy" @tap="goChat">和{{ character.name }}聊天</button>
          </view>
          <view class="wx-arch">
            <view class="wx-arch-avatar">
              <image class="wx-arch-img" :src="circleAvatar(character.id)" mode="aspectFill" />
            </view>
          </view>
        </view>

        <view class="wx-foyer-grid">
          <view class="wx-foyer-tile">
            <button class="wx-foyer-tile-btn" @tap="go('/pages/cards/index')">
              <text class="wx-tile-emoji">✉</text>
              <text class="wx-tile-title">共同经历</text>
              <text class="wx-tile-sub">那些深夜，我们一起走过</text>
            </button>
          </view>
          <view class="wx-foyer-tile">
            <button class="wx-foyer-tile-btn" @tap="go('/pages/interactions/index')">
              <text class="wx-tile-emoji">☕</text>
              <text class="wx-tile-title">今晚做什么</text>
              <text class="wx-tile-sub">选一件小事一起做</text>
            </button>
          </view>
          <view class="wx-foyer-tile">
            <button class="wx-foyer-tile-btn" @tap="go('/pages/rituals/index')">
              <text v-if="unreadLetters > 0" class="wx-tile-badge">{{ unreadLetters > 9 ? '9+' : unreadLetters }}</text>
              <text class="wx-tile-emoji">🏮</text>
              <text class="wx-tile-title">小小仪式</text>
              <text class="wx-tile-sub">收一封信，放一盏河灯</text>
            </button>
          </view>
          <view class="wx-foyer-tile">
            <button class="wx-foyer-tile-btn" @tap="go('/pages/services/index')">
              <text class="wx-tile-emoji">🎵</text>
              <text class="wx-tile-title">生活服务</text>
              <text class="wx-tile-sub">顺手打开外卖、剧集与歌单</text>
            </button>
          </view>
          <view class="wx-foyer-tile">
            <button class="wx-foyer-tile-btn" @tap="go('/pages/avatar/index')">
              <text class="wx-tile-emoji">🪞</text>
              <text class="wx-tile-title">捏捏形象</text>
              <text class="wx-tile-sub">给TA换一套今晚的样子</text>
            </button>
          </view>
        </view>
      </view>

      <!-- 主题小铺 -->
      <view class="wx-theme-entry" style="position: relative; width: 100%; display: flex; justify-content: center; margin-top: 44rpx;">
        <button class="wx-btn wx-ghost" @tap="showThemes = !showThemes">主题小铺</button>
        <view v-if="showThemes" class="wx-theme-panel">
          <text class="wx-card-title" style="margin-bottom: 10rpx;">主题小铺</text>
          <text class="wx-hint" style="margin: 0 0 12rpx;">挑一个今晚的心情</text>
          <button
            v-for="item in THEMES"
            :key="item.id"
            class="wx-theme-option"
            :class="{ 'wx-chip-active': theme === item.id }"
            @tap="pickTheme(item.id)"
          >
            <view class="wx-swatch" :style="{ background: 'linear-gradient(135deg, ' + item.swatch[0] + ', ' + item.swatch[1] + ')' }" />
            <view style="flex: 1; text-align: left;">
              <text style="display: block; font-size: 28rpx; color: var(--wx-text);">{{ item.name }}</text>
              <text style="display: block; font-size: 22rpx; color: var(--wx-muted);">{{ item.hint }}</text>
            </view>
            <text v-if="theme === item.id" style="color: var(--wx-gold);">✓</text>
          </button>
        </view>
      </view>
    </template>

    <tab-bar v-if="stage === 'ready'" current="foyer" />
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { characters, characterById } from '../../data/characters.js'
import { circleAvatar } from '../../common/avatar.js'
import { THEMES, getTheme, setTheme, pageVars } from '../../common/theme.js'
import tabBar from '../../components/tab-bar.vue'
import gate from '../../components/gate.vue'

const stage = ref('loading') // loading | gate | ready
const busy = ref(false)
const errorText = ref('')
const accessRequired = ref(false)
const character = ref(characters[0])
const home = ref(null)
const showThemes = ref(false)
const theme = ref(getTheme())
const vars = ref(pageVars())

const bond = computed(() => (home.value && home.value.bond) || { points: 0, level: 1, title: '初识', progress: 2 })
const unreadLetters = computed(() => (home.value && home.value.letters && home.value.letters.unread) || 0)
const greet = computed(() => {
  const h = new Date().getHours()
  return h < 6 ? '夜深了' : h < 12 ? '早上好' : h < 18 ? '下午好' : '晚上好'
})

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

async function load() {
  stage.value = 'loading'
  errorText.value = ''
  try {
    const session = await api.getSession()
    accessRequired.value = !!session.accessRequired
    if (session.threadId) {
      if (session.characters && session.characters.length) {
        const name = session.character
        const found = session.characters.find((c) => c.name === name)
        character.value = found ? found : characterById('lin-zhou')
      }
      stage.value = 'ready'
      loadHome()
    } else {
      stage.value = 'gate'
    }
  } catch (error) {
    errorText.value = '暂时无法连接，请重试。'
    stage.value = 'loading'
  }
}

function loadHome() {
  api.getHome().then((result) => { home.value = result }).catch(() => {})
}

async function confirmAge({ characterId, inviteToken }) {
  busy.value = true
  errorText.value = ''
  try {
    const session = await api.createSession({
      adult: true,
      characterId,
      ...(inviteToken ? { inviteToken } : {}),
    })
    const chosen = characters.find((c) => c.id === characterId)
    character.value = chosen || characterById('lin-zhou')
    accessRequired.value = !!session.accessRequired
    stage.value = 'ready'
    loadHome()
  } catch (error) {
    errorText.value = error.message || '暂时无法确认，请重试。'
  } finally {
    busy.value = false
  }
}

function pickTheme(id) {
  setTheme(id)
  theme.value = id
  vars.value = pageVars()
  showThemes.value = false
}

function go(url) { uni.navigateTo({ url }) }
function goChat() {
  uni.navigateTo({ url: '/pages/chat/index?characterId=' + character.value.id + '&name=' + encodeURIComponent(character.value.name) })
}

onShow(() => {
  vars.value = pageVars()
  if (stage.value === 'ready') loadHome()
  else if (stage.value !== 'gate' || !errorText.value) load()
})
</script>

<style scoped>
.wx-foyer-name-row { display: flex; align-items: baseline; flex-wrap: wrap; }
.wx-arch {
  flex: none; width: 210rpx; position: relative; overflow: hidden;
  border-radius: 44rpx 50% 50% 44rpx;
  background: linear-gradient(180deg, var(--wx-sky) 0, var(--wx-sky) 42%, var(--wx-horizon) 56% 66%, var(--wx-bg1) 74% 100%);
  border: 1rpx solid var(--wx-line);
}
.wx-arch-avatar {
  position: absolute; left: 50%; bottom: 16rpx; transform: translateX(-50%);
  width: 150rpx; height: 150rpx; border-radius: 75rpx; overflow: hidden;
  border: 1rpx solid var(--wx-hairline); background: var(--wx-field);
}
.wx-arch-img { width: 100%; height: 100%; }
.wx-tile-emoji { font-size: 40rpx; line-height: 1.2; }
</style>
