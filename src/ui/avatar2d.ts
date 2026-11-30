// S11 · Layer2D —— 2.5D 插画形象引擎（无 WebGL 依赖）
// 帧动效：眨眼（open/closed 随机切换）/ 呼吸 / 指针视差 / 说话联动（talk 帧）
// 全站头像快照：canvas 方形裁切合成 dataURL
import type { PackFrame, AvatarPack, AvatarConfigV3 } from './avatar-packs'
import { expressionFrame } from './avatar-packs'

export type AtmosphereKey = 'night' | 'morning' | 'sakura' | 'cream' | 'mint'

/** 主题氛围滤镜（作用于人物层，不影响页面底色） */
const ATMOSPHERES: Record<AtmosphereKey, string> = {
  night: 'none',
  morning: 'sepia(.14) saturate(1.05)',
  sakura: 'saturate(1.04) hue-rotate(-4deg)',
  cream: 'sepia(.1) saturate(1.06)',
  mint: 'hue-rotate(3deg) saturate(1.02)',
}

export interface Layer2DOptions {
  pack: AvatarPack
  config: AvatarConfigV3
  atmosphere?: AtmosphereKey
  reducedMotion?: boolean
  talking?: boolean
  onFrameReady?: () => void
  /** 指针视差幅度（px），0 关闭 */
  parallax?: number
}

export class Layer2D {
  private container: HTMLElement
  private options: Layer2DOptions
  private frameImg: HTMLImageElement | null = null
  private closedImg: HTMLImageElement | null = null
  private figure!: HTMLDivElement
  private blinkTimer: ReturnType<typeof setTimeout> | null = null
  private talking = false
  private disposed = false
  private currentFrame: PackFrame | null = null
  private displayedFrame: PackFrame | null = null
  private frameReady = Promise.resolve()

  constructor(container: HTMLElement, options: Layer2DOptions) {
    this.container = container
    this.options = options
    this.talking = options.talking ?? false
    container.classList.add('av25-stage')
    this.build()
  }

  private build() {
    this.figure = document.createElement('div')
    this.figure.className = 'av25-figure' + (this.options.reducedMotion ? '' : ' av25-breathe')
    this.container.append(this.figure)
    this.applyAtmosphere(this.options.atmosphere ?? 'night')
    this.show(this.talking ? 'talk' : expressionFrame(this.options.config))
    if (!this.options.reducedMotion && this.options.parallax !== 0) this.attachParallax()
  }

  private makeFrame() {
    const img = document.createElement('img')
    img.className = 'av25-frame'
    img.alt = ''
    img.draggable = false
    return img
  }

  private scheduleBlink() {
    this.blinkTimer = setTimeout(() => {
      if (this.disposed) return
      if (this.closedImg) {
        this.blink()
        return
      }
      const img = this.makeFrame()
      img.classList.add('av25-blink-frame')
      img.onload = () => {
        if (this.disposed) return
        this.closedImg = img
        this.figure.append(img)
        this.blink()
      }
      // Ignore a missing optional blink frame while retaining the active portrait.
      img.src = this.options.pack.frames.closed
    }, 2200 + Math.random() * 3600)
  }

  private blink() {
    this.container.classList.add('av25-blinking')
    this.blinkTimer = setTimeout(() => {
      this.container.classList.remove('av25-blinking')
      this.scheduleBlink()
    }, 130)
  }

  private attachParallax() {
    const range = this.options.parallax ?? 8
    const onMove = (event: PointerEvent) => {
      const rect = this.container.getBoundingClientRect()
      const dx = (event.clientX - rect.left) / rect.width - .5
      const dy = (event.clientY - rect.top) / rect.height - .5
      this.figure.style.translate = `${(dx * -range).toFixed(1)}px ${(dy * -range * .55).toFixed(1)}px`
      this.figure.style.rotate = `${(dx * 1.2).toFixed(2)}deg`
    }
    const onLeave = () => {
      this.figure.style.translate = '0 0'
      this.figure.style.rotate = '0deg'
    }
    this.container.addEventListener('pointermove', onMove)
    this.container.addEventListener('pointerleave', onLeave)
    this.cleanupParallax = () => {
      this.container.removeEventListener('pointermove', onMove)
      this.container.removeEventListener('pointerleave', onLeave)
    }
  }
  private cleanupParallax: () => void = () => {}

  /** 表情切换：calm → open / smile → smile（说话状态下记忆并稍后应用） */
  setExpression(config: AvatarConfigV3) {
    this.options.config = config
    if (!this.talking) this.show(expressionFrame(config))
  }

  /** 聊天说话联动：true 切 talk 帧，false 回表情帧 */
  setTalking(talking: boolean) {
    this.talking = talking
    this.show(talking ? 'talk' : expressionFrame(this.options.config))
  }

  setAtmosphere(key: AtmosphereKey) {
    this.options.atmosphere = key
    this.applyAtmosphere(key)
  }

  private applyAtmosphere(key: AtmosphereKey) {
    this.figure.style.filter = ATMOSPHERES[key] ?? 'none'
  }

  private show(frame: PackFrame) {
    if (this.currentFrame === frame) return
    this.currentFrame = frame
    if (this.displayedFrame === frame) {
      this.frameReady = Promise.resolve()
      return
    }
    const img = this.makeFrame()
    this.frameReady = new Promise(resolve => {
      img.onload = () => {
        if (!this.disposed && this.currentFrame === frame) {
          const first = !this.frameImg
          this.frameImg?.remove()
          this.frameImg = img
          this.displayedFrame = frame
          this.figure.prepend(img)
          if (first) {
            this.options.onFrameReady?.()
            if (!this.options.reducedMotion) this.scheduleBlink()
          }
        }
        resolve()
      }
      img.onerror = () => {
        if (!this.disposed && this.currentFrame === frame) this.currentFrame = null
        resolve()
      }
      img.src = this.options.pack.frames[frame]
    })
  }

  /** 方形头像快照：取立绘上半身居中裁切 */
  snapshot(size = 256): string | null {
    const source = this.frameImg
    if (!source?.naturalWidth) return null
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const w = source.naturalWidth, h = source.naturalHeight
    // 裁切窗：宽 = 原宽，高 = 原宽（正方形），纵向取头部区域（上留 4%，人物主体在上半）
    const cropY = Math.round(h * 0.04)
    const cropH = Math.min(h - cropY, w)
    ctx.drawImage(source, 0, cropY, w, cropH, 0, 0, size, size)
    return canvas.toDataURL('image/png')
  }

  /** 等待当前帧加载完成（保存/快照前调用） */
  ready(): Promise<void> {
    return this.frameReady
  }

  dispose() {
    this.disposed = true
    if (this.blinkTimer) clearTimeout(this.blinkTimer)
    this.cleanupParallax()
    this.container.classList.remove('av25-stage', 'av25-blinking')
    this.figure.remove()
  }
}

/* ---------- 快照合成（全站头像，无需挂载编辑器实例） ---------- */

const snapshotCache = new Map<string, Promise<string>>()

/** 从造型包素材直接合成方形头像快照（玄关/聊天/朋友圈通用） */
export function renderPackSnapshot(pack: AvatarPack, config: AvatarConfigV3, size = 256, atmosphere: AtmosphereKey = 'night'): Promise<string> {
  const frame = expressionFrame(config)
  const src = pack.frames[frame]
  const key = src + ':' + size + ':' + atmosphere
  const cached = snapshotCache.get(key)
  if (cached) return cached
  const snapshot = new Promise<string>(resolve => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) return resolve('')
      const w = img.naturalWidth, h = img.naturalHeight
      const cropY = Math.round(h * 0.04)
      const cropH = Math.min(h - cropY, w)
      ctx.filter = ATMOSPHERES[atmosphere] !== 'none' ? ATMOSPHERES[atmosphere] : 'none'
      ctx.drawImage(img, 0, cropY, w, cropH, 0, 0, size, size)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => resolve('')
    img.src = src
  }).then(url => {
    if (!url) snapshotCache.delete(key)
    return url
  })
  snapshotCache.set(key, snapshot)
  return snapshot
}
