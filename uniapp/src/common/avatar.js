// uni-app 端形象引擎
// 1) circleShots：预生成的 144px 圆形头像（node 脚本裁自根工程 pack1-open 原图，仅 15KB×3），
//    用于门页角色选择与素材未就绪时的兜底展示；
// 2) makeSquareAvatar / renderPackSnapshot：H5 运行时从造型包原图裁方形头像（与根工程逻辑一致），
//    供聊天头部/朋友圈/我的页使用；
// 3) LiveStage：H5 DOM 版 2.5D 帧动效（眨眼/呼吸/说话联动），挂载于 canvas-free 容器。
// 视觉规范与根工程 avatar2d.ts 同源：裁切窗 cropY=4%H、高=原宽。
import { expressionFrame, frameUrl } from '../data/avatar-packs.js'

export const CIRCLE_AVATARS = {
  'lin-zhou': '/static/avatar/linzhou-144.png',
  'gu-chuan': '/static/avatar/guchuan-144.png',
  'su-mian': '/static/avatar/sunwan-144.png',
}

export function circleAvatar(characterId) {
  return CIRCLE_AVATARS[characterId] || CIRCLE_AVATARS['lin-zhou']
}

const isH5 = typeof window !== 'undefined' && typeof document !== 'undefined'
const snapshotCache = new Map()

/** H5：从造型包素材合成方形头像（裁上半身居中，替代根工程 canvas 快照） */
export function renderPackSnapshot(characterId, packId, config, size = 256) {
  if (!isH5) return Promise.resolve('')
  const frame = expressionFrame(config)
  const src = frameUrl(characterId, packId, frame)
  const key = src + ':' + size
  if (snapshotCache.has(key)) return snapshotCache.get(key)
  const task = new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) return resolve('')
      const w = img.naturalWidth
      const h = img.naturalHeight
      const cropY = Math.round(h * 0.04)
      const cropH = Math.min(h - cropY, w)
      // 人物重心在上半：纵向拉伸裁切窗上半 → 方形（与根工程 crop 语义一致）
      const sx = 0
      ctx.drawImage(img, sx, cropY, w, cropH, 0, 0, size, size)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => resolve('')
    img.src = src
  })
  snapshotCache.set(key, task)
  return task
}

/** 主题氛围滤镜（根工程 ATMOSPHERES 照搬；人物层 filter） */
export const ATMOSPHERES = {
  night: 'none',
  morning: 'sepia(.14) saturate(1.05)',
  sakura: 'saturate(1.04) hue-rotate(-4deg)',
  cream: 'sepia(.1) saturate(1.06)',
  mint: 'hue-rotate(3deg) saturate(1.02)',
}

let reducedMotion = false
if (isH5 && window.matchMedia) {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** H5 DOM 版 Layer2D：帧切换（open/smile/talk/closed 眨眼）+ 呼吸 + 说话联动 */
export class Layer2D {
  constructor(container, options) {
    this.container = container
    this.options = options
    this.talking = options.talking || false
    this.disposed = false
    this.currentFrame = null
    this.displayedFrame = null
    this.blinkTimer = null
    this.build()
  }

  build() {
    const figure = document.createElement('div')
    figure.className = 'wx-av25-figure'
    if (!reducedMotion) figure.classList.add('wx-av25-breathe')
    this.figure = figure
    this.container.appendChild(figure)
    this.applyAtmosphere(this.options.atmosphere || 'night')
    this.show(this.talking ? 'talk' : expressionFrame(this.options.config))
    if (!reducedMotion) this.scheduleBlink()
  }

  scheduleBlink() {
    this.blinkTimer = setTimeout(() => {
      if (this.disposed) return
      if (!this.closedImg) {
        const img = document.createElement('img')
        img.className = 'wx-av25-frame wx-av25-blink-frame'
        img.onload = () => {
          if (this.disposed) return
          this.closedImg = img
          this.figure.appendChild(img)
          this.blink()
        }
        img.onerror = () => { /* 眨眼帧缺失时保留主帧 */ }
        img.src = this.options.frames.closed
        return
      }
      this.blink()
    }, 2200 + Math.random() * 3600)
  }

  blink() {
    this.container.classList.add('wx-av25-blinking')
    this.blinkTimer = setTimeout(() => {
      this.container.classList.remove('wx-av25-blinking')
      this.scheduleBlink()
    }, 130)
  }

  setTalking(talking) {
    this.talking = talking
    this.show(talking ? 'talk' : expressionFrame(this.options.config))
  }

  setExpression(config) {
    this.options.config = config
    if (!this.talking) this.show(expressionFrame(config))
  }

  applyAtmosphere(key) {
    if (this.figure) this.figure.style.filter = ATMOSPHERES[key] || 'none'
  }

  show(frame) {
    if (this.currentFrame === frame) return
    this.currentFrame = frame
    if (this.displayedFrame === frame) return
    const img = document.createElement('img')
    img.className = 'wx-av25-frame'
    img.onload = () => {
      if (this.disposed || this.currentFrame !== frame) return
      if (this.mainImg) this.mainImg.remove()
      this.mainImg = img
      this.displayedFrame = frame
      this.figure.insertBefore(img, this.figure.firstChild)
      if (this.options.onFrameReady) this.options.onFrameReady()
    }
    img.onerror = () => { /* 静默降级圆头像 */ }
    img.src = this.options.frames[frame]
  }

  dispose() {
    this.disposed = true
    if (this.blinkTimer) clearTimeout(this.blinkTimer)
    if (this.figure) this.figure.remove()
  }
}
