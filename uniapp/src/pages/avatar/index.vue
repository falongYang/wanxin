<template>
  <view class="wx-shell" :style="vars" style="padding: 0 32rpx;">
    <view class="wx-album-actions" style="padding-left: 0; padding-right: 0;">
      <button class="wx-btn wx-secondary" style="min-height: 68rpx; padding: 10rpx 28rpx; font-size: 26rpx;" @tap="close">返回</button>
      <text class="wx-album-title">造型小屋 · {{ characterName }}</text>
      <view style="width: 120rpx;" />
    </view>

    <!-- 2.5D 形象舞台 -->
    <view class="wx-house-stage">
      <view :id="stageId" class="stage-figure" />
      <!-- 非 H5 降级：直接展示静态帧 -->
      <view v-if="!isH5" class="wx-fallback">
        <image class="wx-stage-img" :src="staticFrame" mode="aspectFit" />
      </view>
      <text class="wx-hint-pill">TA 会眨眼、呼吸 · 移动指针轻轻摆动 · 换主题换心情滤镜</text>
    </view>

    <view class="wx-actions-row">
      <button class="wx-btn wx-secondary" @tap="shareOpen = true">形象码</button>
      <text v-if="dirty" style="color: var(--wx-gold); font-size: 26rpx;">有未保存的调整</text>
    </view>

    <view class="wx-card">
      <text class="wx-card-title">今晚的心情</text>
      <view class="wx-chip-row" style="margin-bottom: 0;">
        <button class="wx-chip" :class="{ 'wx-chip-active': config.expression === 'calm' }" @tap="setExpression('calm')">平静</button>
        <button class="wx-chip" :class="{ 'wx-chip-active': config.expression === 'smile' }" @tap="setExpression('smile')">微笑</button>
      </view>
    </view>

    <view class="wx-card">
      <text class="wx-card-title">造型</text>
      <button
        v-for="pack in packs"
        :key="pack.id"
        class="wx-pack"
        :class="{ 'wx-chip-active': config.packId === pack.id, 'wx-locked': pack.level > bondLevel }"
        @tap="pickPack(pack)"
      >
        <text style="display: block; font-size: 32rpx; font-family: 'Songti SC', 'Noto Serif SC', serif; letter-spacing: 8rpx;">{{ pack.name }}</text>
        <text style="display: block; font-size: 24rpx; color: var(--wx-faint); margin-top: 6rpx;">{{ pack.level > bondLevel ? 'Lv.' + pack.level + ' 解锁 · ' : '' }}{{ pack.hint }}</text>
        <text v-if="pack.level > bondLevel" class="wx-lock">Lv.{{ pack.level }}</text>
      </button>
    </view>

    <button class="wx-btn" style="width: 100%; min-height: 96rpx; letter-spacing: 24rpx;" :disabled="busy || !hydrated || (!dirty && !!loaded)" @tap="save">
      {{ busy ? '保存中…' : '保存今晚的样子' }}
    </button>
    <text v-if="notice" class="wx-note" style="text-align: center;">{{ notice }}</text>

    <!-- 形象码 -->
    <view v-if="shareOpen" class="wx-share-mask" @tap="shareOpen = false">
      <view class="wx-card" style="width: 100%; max-width: 640rpx; margin: 0;" @tap.stop>
        <text class="wx-card-title">{{ characterName }}的形象码</text>
        <text class="wx-hint" style="margin: 0 0 14rpx;">把这串码发给朋友，TA 输入后可以看到你给 TA 换的造型。</text>
        <text style="display: block; font-size: 22rpx; color: var(--wx-text); word-break: break-all; padding: 20rpx; background: var(--wx-field); border-radius: 20rpx; line-height: 1.5;">{{ shareCode }}</text>
        <view style="display: flex; gap: 14rpx; margin: 18rpx 0 26rpx;">
          <button class="wx-btn" style="flex: 1;" @tap="copyCode">复制</button>
          <button class="wx-btn wx-secondary" style="flex: 1;" @tap="shareOpen = false">关闭</button>
        </view>
        <view class="wx-hint" style="height: 1rpx; background: var(--wx-line); margin: 0 0 24rpx;" />
        <text class="wx-card-title">输入朋友的码</text>
        <textarea
          v-model="shareInput"
          class="wx-form-textarea"
          style="min-height: 120rpx; font-size: 24rpx;"
          placeholder="粘贴 WX3- 开头的形象码"
          placeholder-class="wx-ph"
          @input="shareInput = $event.detail.value"
        />
        <view style="display: flex; gap: 14rpx; margin-top: 18rpx;">
          <button class="wx-btn" style="flex: 1;" @tap="applyShare">应用</button>
          <button class="wx-btn wx-secondary" style="flex: 1;" @tap="shareOpen = false; shareInput = ''">取消</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api } from '../../api/client.js'
import { CHARACTER_PACKS, coerceV3, defaultConfigV3, isCharacterId, expressionFrame, frameUrl, encodeShareV3, decodeShareV3 } from '../../data/avatar-packs.js'
import { Layer2D, ATMOSPHERES } from '../../common/avatar.js'
import { pageVars, getTheme } from '../../common/theme.js'

const isH5 = typeof window !== 'undefined' && typeof document !== 'undefined'

const vars = ref(pageVars())
const characterId = ref('lin-zhou')
const characterName = ref('TA')
const config = ref(defaultConfigV3('lin-zhou'))
const loaded = ref(null)
const hydrated = ref(false)
const notice = ref('')
const busy = ref(false)
const bondLevel = ref(1)
const shareOpen = ref(false)
const shareInput = ref('')

const stageId = 'wx-stage-' + Math.random().toString(36).slice(2, 8)
let engine = null

const packs = computed(() => CHARACTER_PACKS[characterId.value] || [])
const dirty = computed(() => !!loaded.value && (loaded.value.packId !== config.value.packId || loaded.value.expression !== config.value.expression))
const staticFrame = computed(() => frameUrl(characterId.value, config.value.packId, expressionFrame(config.value)))
const shareCode = computed(() => encodeShareV3(config.value))

onShow(() => { vars.value = pageVars() })

onMounted(async () => {
  try {
    const session = await api.getSession()
    if (session.character && session.characters) {
      const found = session.characters.find((c) => c.name === session.character)
      if (found) {
        characterId.value = found.id
        characterName.value = found.name
        uni.setStorageSync('wx-character-name', found.name)
      }
    }
  } catch { /* 静默 */ }
  api.getHome().then((home) => { bondLevel.value = (home && home.bond && home.bond.level) || 1 }).catch(() => {})

  const cid = isCharacterId(characterId.value) ? characterId.value : 'lin-zhou'
  let stored = null
  try {
    const result = await api.getAvatar()
    stored = result.config
  } catch { stored = null }
  config.value = stored && stored.version === 3 ? coerceV3(stored, cid) : defaultConfigV3(cid)
  loaded.value = stored ? config.value : null
  hydrated.value = true
  mountStage(cid)
})

function mountStage(cid) {
  if (!isH5) return
  const el = document.getElementById(stageId)
  if (!el) return
  if (engine) { engine.dispose(); engine = null }
  const pack = packs.value.find((p) => p.id === config.value.packId) || packs.value[0]
  const frames = {}
  for (const frame of ['open', 'closed', 'smile', 'talk']) frames[frame] = frameUrl(cid, pack.id, frame)
  engine = new Layer2D(el, { frames, config: config.value, atmosphere: getTheme() })
}

watch(config, (value) => {
  if (engine) engine.setExpression(value)
}, { deep: true })

onBeforeUnmount(() => { if (engine) engine.dispose() })

function setExpression(expression) { config.value = { ...config.value, expression } }

function pickPack(pack) {
  if (pack.level > bondLevel.value) {
    notice.value = `羁绊到 Lv.${pack.level} 就解锁「${pack.name}」，多陪 TA 聊聊天吧。`
    return
  }
  config.value = { ...config.value, packId: pack.id }
  mountStage(isCharacterId(characterId.value) ? characterId.value : 'lin-zhou')
}

async function save() {
  if (busy.value) return
  busy.value = true
  try {
    await api.saveAvatar(config.value)
    loaded.value = { ...config.value }
    notice.value = '已保存今晚的样子。'
  } catch (error) {
    notice.value = error.message || '保存失败'
  } finally {
    busy.value = false
  }
}

function copyCode() {
  uni.setClipboardData({
    data: shareCode.value,
    success: () => { notice.value = '形象码已复制。'; shareOpen.value = false },
  })
}

function applyShare() {
  const cid = isCharacterId(characterId.value) ? characterId.value : 'lin-zhou'
  const parsed = decodeShareV3(shareInput.value.trim(), cid)
  if (!parsed) { notice.value = '这串形象码好像不对，检查一下再试试。'; return }
  config.value = parsed
  mountStage(cid)
  shareOpen.value = false
  shareInput.value = ''
  notice.value = '已应用朋友分享的造型。'
}

function close() { uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/foyer/index' }) }) }
</script>

<style scoped>
.wx-actions-row { display: flex; gap: 24rpx; align-items: center; justify-content: center; margin: 28rpx 0; }
.wx-ph { color: var(--wx-faint); }
</style>
