import { useEffect, useRef, useState } from 'react'
import {
  ACCESSORY_ITEMS, HAIR_STYLES, HAIR_SWATCHES, OUTFIT_SWATCHES, TOPS, OUTERS, coerceV2, defaultConfigFor, hslToHex,
  type AvatarConfigV2, type HSL,
} from './avatar-catalog'
import type { TurnaroundModel } from './avatar-turnaround'
import type { SculptModel } from './avatar-glb'
import type { AlignedPortrait } from './avatar-alignment'
import type { AvatarEngine, EngineTheme } from './avatar3d'
import type { AvatarPack, CharacterId } from './avatar-packs'

type Api = <T>(path: string, body?: unknown, method?: string) => Promise<T>
type OutfitPreset = [style: string, top: string, topColor: HSL, outer: string, outerColor: HSL, accessories: string[]]
const color = (h: number, s: number, l: number) => ({ h, s, l })
const presets: Record<CharacterId, OutfitPreset[]> = {
  'lin-zhou': [
    ['wavy-mid', 'hoodie', color(42, 24, 92), 'none', color(42, 24, 92), []],
    ['wavy-mid', 'sweater', color(36, 33, 81), 'none', color(36, 33, 81), ['scarf']],
    ['wavy-mid', 'tee', color(198, 25, 77), 'none', color(198, 25, 77), ['earrings']],
    ['short-clean', 'shirt', color(42, 15, 96), 'none', color(42, 15, 96), []],
  ],
  'gu-chuan': [
    ['short-clean', 'tee', color(38, 14, 85), 'cardigan', color(220, 8, 53), []],
    ['short-clean', 'turtleneck', color(38, 24, 84), 'coat', color(26, 43, 51), ['scarf']],
    ['short-clean', 'shirt', color(40, 20, 94), 'none', color(40, 20, 94), []],
    ['short-clean', 'hoodie', color(218, 12, 70), 'none', color(218, 12, 70), []],
  ],
  'su-mian': [
    ['long-straight', 'hoodie', color(36, 30, 91), 'jacket', color(28, 48, 78), []],
    ['long-straight', 'hoodie', color(34, 22, 76), 'none', color(34, 22, 76), ['glasses-round']],
    ['long-straight', 'sweater', color(42, 19, 94), 'jacket', color(229, 22, 70), ['star-pin']],
    ['ponytail', 'tee', color(40, 16, 94), 'jacket', color(156, 33, 79), []],
  ],
}

function sculptPreset(characterId: CharacterId, packId: string) {
  const config = defaultConfigFor(characterId)
  const preset = presets[characterId][Number(packId.slice(4)) - 2]
  if (preset) {
    const [style, top, topColor, outer, outerColor, accessories] = preset
    config.hair = { ...config.hair, style, bangs: style === 'short-clean' ? 'none' : config.hair.bangs }
    config.outfit = { top, topColor, outer, outerColor }
    config.accessories = [...accessories]
  }
  return config
}

function fromHex(hex: string): HSL {
  const [r, g, b] = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
  const high = Math.max(r, g, b), low = Math.min(r, g, b)
  const l = (high + low) / 2
  const delta = high - low
  if (!delta) return { h: 0, s: 0, l: Math.round(l * 100) }
  const hue = high === r ? (g - b) / delta : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4
  return { h: Math.round((hue * 60 + 360) % 360), s: Math.round(delta / (1 - Math.abs(2 * l - 1)) * 100), l: Math.round(l * 100) }
}

export function AvatarSculpt({ characterId, pack, theme, api, onClose }: {
  characterId: CharacterId; pack: AvatarPack; theme?: EngineTheme; api: Api; onClose: () => void
}) {
  const endpoint = 'avatar/sculpt/' + pack.id
  const mount = useRef<HTMLDivElement>(null)
  const engine = useRef<AvatarEngine | null>(null)
  const aligned = useRef<AlignedPortrait | null>(null)
  const turnaround = useRef<TurnaroundModel | null>(null)
  const sculptModel = useRef<SculptModel | null>(null)
  const lastPointer = useRef<number | null>(null)
  const turnaroundAngle = useRef(0)
  const alignmentAvailable = characterId === 'lin-zhou' && pack.id === 'pack1'
  const modelVersion = alignmentAvailable ? 'lin-zhou-radio-v3' : undefined
  const [mode, setMode] = useState<'aligned' | 'model' | 'asset' | 'turnaround'>(alignmentAvailable ? 'turnaround' : 'model')
  const [studio, setStudio] = useState<'reference' | 'role' | 'wardrobe'>('reference')
  const detailedView = mode === 'asset' || mode === 'turnaround'
  const [reference, setReference] = useState(0)
  const [expression, setExpression] = useState<'calm' | 'smile' | 'blink'>('calm')
  const [showReference, setShowReference] = useState(true)

  const initial = useRef(sculptPreset(characterId, pack.id))
  const [config, setConfig] = useState(initial.current)
  const referenceAtlas = 'avatar-models/lin-zhou-radio-reference-v1.png'
  const shortHair = config.hair.style === 'short-clean'
  const jacket = config.outfit.outer === 'jacket'
  const turnaroundAtlas = mode !== 'turnaround' ? referenceAtlas :
    jacket ? (shortHair ? 'avatar-models/lin-zhou-radio-short-jacket-v1.png' : 'avatar-models/lin-zhou-radio-jacket-v1.png') :
      shortHair ? 'avatar-models/lin-zhou-radio-short-v1.png' : referenceAtlas
  const [history, setHistory] = useState<{ undo: AvatarConfigV2[]; redo: AvatarConfigV2[] }>({ undo: [], redo: [] })
  const [hydrated, setHydrated] = useState(false)
  const [preview, setPreview] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    void api<{ config: unknown }>(endpoint).then(data => {
      if (!active) return
      setConfig(coerceV2(data.config) ?? initial.current)
      setHydrated(true)
    }).catch(() => { if (active) setError('暂时无法读取已保存的 3D 造型，请重新打开。') })
    return () => { active = false }
  }, [api, endpoint])

  useEffect(() => {
    const container = mount.current
    if (!container) return
    let active = true
    let observer: ResizeObserver | undefined
    const onLoss = () => { if (active) setPreview('fallback') }
    setPreview('loading')
    async function createPreview(host: HTMLElement) {
      if (mode === 'turnaround') {
        const { TurnaroundModel } = await import('./avatar-turnaround')
        if (!active) return
        const instance = await TurnaroundModel.mount(host, turnaroundAtlas)
        if (!active) { instance.dispose(); return }
        turnaround.current = instance
        instance.setAngle(turnaroundAngle.current)
      } else if (mode === 'asset' && modelVersion) {
        const { SculptModel } = await import('./avatar-glb')
        if (!active) return
        const instance = await SculptModel.mount(host, 'avatar-models/' + modelVersion + '.glb')
        if (!active) { instance.dispose(); return }
        sculptModel.current = instance
      } else if (mode === 'aligned') {
        const { AlignedPortrait } = await import('./avatar-alignment')
        if (!active) return
        const instance = await AlignedPortrait.mount(host, pack.frames.open)
        if (!active) { instance.dispose(); return }
        aligned.current = instance
      } else {
        const { AvatarEngine, loadRadioPortrait } = await import('./avatar3d')
        const portraitReference = alignmentAvailable ? await loadRadioPortrait(referenceAtlas).catch(() => undefined) : undefined
        if (!active) return
        engine.current = new AvatarEngine(host, initial.current, {
          radioPortrait: alignmentAvailable, portraitReference,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        })
      }
      const instance = turnaround.current ?? sculptModel.current ?? aligned.current ?? engine.current
      if (!instance) return
      host.addEventListener('webglcontextlost', onLoss, true)
      observer = new ResizeObserver(() => instance.resize())
      observer.observe(host)
      setPreview('ready')
    }
    void createPreview(container).catch(() => { if (active) setPreview('fallback') })
    return () => {
      active = false
      observer?.disconnect()
      container.removeEventListener('webglcontextlost', onLoss, true)
      engine.current?.dispose()
      aligned.current?.dispose()
      turnaround.current?.dispose()
      turnaround.current = null
      sculptModel.current?.dispose()
      sculptModel.current = null
      engine.current = null
      aligned.current = null
      lastPointer.current = null
    }
  }, [mode, modelVersion, pack.frames.open, turnaroundAtlas, alignmentAvailable])

  useEffect(() => {
    if (preview !== 'ready') return
    engine.current?.setConfig(config)
    aligned.current?.setConfig(config, initial.current)
    turnaround.current?.setConfig(config, initial.current)
    sculptModel.current?.setConfig(config, initial.current, expression)
  }, [config, preview, expression])
  useEffect(() => {
    if (preview === 'ready' && theme) engine.current?.setTheme(theme)
  }, [theme, preview])

  function change(next: AvatarConfigV2) {
    setHistory(previous => ({ undo: [...previous.undo.slice(-39), config], redo: [] }))
    setConfig(next)
    setStatus('')
    setError('')
  }

  function openIllustratedStudio(tab: typeof studio) {
    setStudio(tab)
    if (mode === 'turnaround') return
    turnaroundAngle.current = 0
    setReference(0)
    setMode('turnaround')
  }

  function stepHistory(direction: 'undo' | 'redo') {
    const next = history[direction].at(-1)
    if (!next) return
    setHistory(direction === 'undo'
      ? { undo: history.undo.slice(0, -1), redo: [...history.redo, config] }
      : { undo: [...history.undo, config], redo: history.redo.slice(0, -1) })
    setConfig(next)
    setError('')
    setStatus('')
  }

  async function save() {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      await api(endpoint, { config, ...(modelVersion && { assetVersion: modelVersion }) }, 'PUT')
      setStatus('3D 造型已保存。')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '3D 造型暂时无法保存。')
    } finally { setSaving(false) }
  }

  const disabled = !hydrated || preview !== 'ready' || saving
  const sliders = [
    { label: '脸宽', value: config.face.faceWidth, apply: (value: number) => ({ ...config, face: { ...config.face, faceWidth: value } }) },
    { label: '下颌宽度', value: config.face.jawWidth, apply: (value: number) => ({ ...config, face: { ...config.face, jawWidth: value } }) },
    { label: '眼睛大小', value: config.eyes.eyeSize, apply: (value: number) => ({ ...config, eyes: { ...config.eyes, eyeSize: value } }) },
    { label: '眼距', value: config.eyes.eyeDistance, apply: (value: number) => ({ ...config, eyes: { ...config.eyes, eyeDistance: value } }) },
    { label: '鼻梁', value: config.nose.bridge, apply: (value: number) => ({ ...config, nose: { ...config.nose, bridge: value } }) },
    { label: '嘴角', value: config.lips.corner, apply: (value: number) => ({ ...config, lips: { ...config.lips, corner: value } }) },
  ]
  const detailedFace = mode === 'turnaround' || mode === 'model'
  if (detailedFace) sliders.push(
    { label: '脸颊饱满度', value: config.face.cheekFat, apply: (value: number) => ({ ...config, face: { ...config.face, cheekFat: value } }) },
    { label: '下巴长度', value: config.face.chinLength, apply: (value: number) => ({ ...config, face: { ...config.face, chinLength: value } }) },
    { label: '鼻长', value: config.nose.noseLength, apply: (value: number) => ({ ...config, nose: { ...config.nose, noseLength: value } }) },
    { label: '嘴宽', value: config.lips.mouthWidth, apply: (value: number) => ({ ...config, lips: { ...config.lips, mouthWidth: value } }) },
  )
  const angles = detailedView
    ? [['正面', 0], ['45°', -.78], ['侧面', -Math.PI / 2], ['背面', -Math.PI]] as const
    : [['左侧', -.82], ['正面', 0], ['右侧', .82]] as const

  return <section className="sculpt-studio" aria-label="3D 捏捏工作台">
    <header><h2>3D 捏捏</h2><button type="button" className="secondary" onClick={onClose}>返回插画</button></header>
    {alignmentAvailable && <>
      <div className="av25-chip-row" role="group" aria-label="形象预览模式">
        <button type="button" className="secondary" aria-pressed={mode === 'turnaround' && studio === 'reference'}
          onClick={() => openIllustratedStudio('reference')}>多视角 3D</button>
        <button type="button" className="secondary" aria-pressed={mode === 'turnaround' && studio === 'role'}
          onClick={() => openIllustratedStudio('role')}>角色 3D</button>
        <button type="button" className="secondary" aria-pressed={mode === 'turnaround' && studio === 'wardrobe'}
          onClick={() => openIllustratedStudio('wardrobe')}>自由换装</button>
      </div>
      <details className="sculpt-advanced">
        <summary>其他预览与部件</summary>
        <div className="av25-chip-row">
          <button type="button" className="secondary" aria-pressed={mode === 'aligned'} onClick={() => setMode('aligned')}>插画贴合</button>
          <button type="button" className="secondary" aria-pressed={mode === 'asset'} onClick={() => {
            if (mode !== 'asset') { setReference(0); setMode('asset') }
          }}>完整角色网格</button>
          <button type="button" className="secondary" aria-pressed={mode === 'model'} onClick={() => setMode('model')}>全组件换装</button>
        </div>
      </details>
    </>}
    {detailedView && <button type="button" className="secondary" aria-expanded={showReference}
      onClick={() => setShowReference(!showReference)}>{showReference ? '收起参考图' : '显示参考图'}</button>}
    <div className={'sculpt-stage' + (mode === 'aligned' ? ' sculpt-stage-aligned' : '') +
      (detailedView ? ' sculpt-stage-asset' + (!showReference ? ' sculpt-stage-full' : '') : '')}>
      <figure><div className="sculpt-canvas" ref={mount} aria-label={mode === 'aligned' ? '插画变形预览' : '可旋转的 3D 半身像'} hidden={preview === 'fallback'}
        onPointerDown={event => {
          if (!(aligned.current || sculptModel.current || turnaround.current) || !event.isPrimary) return
          lastPointer.current = event.clientX
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={event => {
          if (lastPointer.current === null || !event.isPrimary) return
          const delta = (event.clientX - lastPointer.current) * .006
          const fullRotation = turnaround.current ?? sculptModel.current
          if (fullRotation) {
            const rotation = fullRotation.shiftAngle(delta)
            if (turnaround.current) turnaroundAngle.current = rotation
            const angle = Math.abs(rotation)
            setReference(angle < .38 ? 0 : angle < 1.16 ? 1 : angle < 2.36 ? 2 : 3)
          } else aligned.current?.shiftAngle(delta)
          lastPointer.current = event.clientX
        }}
        onLostPointerCapture={() => { lastPointer.current = null }} />
        {preview !== 'ready' && <p role="status">{preview === 'loading' ? '正在加载 3D 预览…' : '当前浏览器无法预览 3D。'}</p>}
        {preview === 'ready' && <figcaption>{mode === 'aligned' ? '拖动可小幅转向' : '拖动查看不同角度'}</figcaption>}
      </figure>
      {(!detailedView || showReference || preview === 'fallback') && <figure>
        {detailedView && preview !== 'fallback'
          ? <div className="sculpt-turnaround" role="img" aria-label={angles[reference][0] + '设定参考'}
              style={{ backgroundImage: 'url(' + turnaroundAtlas + ')', backgroundPosition: (reference * 100 / 3) + '% center' }} />
          : <img src={pack.frames.open} alt={pack.name + '的原始插画'} />}
        <figcaption>{detailedView ? angles[reference][0] + ' · ' : ''}{pack.name} · 插画参考</figcaption>
      </figure>}
    </div>
    {preview === 'ready' && <div className="av25-chip-row" role="group" aria-label="预览角度">
      {angles.map(([label, angle], index) => <button key={label} className="secondary" type="button" onClick={() => {
        if (turnaround.current) turnaroundAngle.current = angle
        const previewEngine = turnaround.current ?? sculptModel.current ?? aligned.current ?? engine.current
        previewEngine?.setAngle(angle)
        setReference(index)
      }}>{label}</button>)}
    </div>}
    {mode === 'asset' && <div className="av25-chip-row" role="group" aria-label="表情预览">
      {([['calm', '平静'], ['smile', '微笑'], ['blink', '闭眼']] as const).map(([id, label]) =>
        <button type="button" key={id} className="secondary" disabled={disabled} aria-pressed={expression === id}
          onClick={() => setExpression(id)}>{label}</button>)}
    </div>}
    <fieldset disabled={disabled}>
      <legend>脸型与五官</legend>
      <div className="sculpt-sliders">{sliders.map(({ label, value, apply }) => <label key={label}>
        <span>{label} <output>{value}</output></span>
        <input type="range" aria-label={label} min={-60} max={60} value={value} onChange={event => change(apply(event.target.valueAsNumber))} />
      </label>)}</div>
    </fieldset>
    {mode === 'turnaround' && <fieldset disabled={disabled}>
      <legend>{studio === 'wardrobe' ? '换装与配色' : '发型、衣着与配色'}</legend>
      <label>发型 <select value={config.hair.style === 'short-clean' ? 'short-clean' : 'radio-waves'} onChange={event =>
        change({ ...config, hair: { ...config.hair, style: event.currentTarget.value } })}>
        <option value="radio-waves">电台层次中发</option><option value="short-clean">利落短发</option>
      </select></label>
      <label>外套款式 <select value={jacket ? 'jacket' : 'cardigan'} onChange={event =>
        change({ ...config, outfit: { ...config.outfit, outer: event.currentTarget.value } })}>
        <option value="cardigan">针织开衫</option><option value="jacket">工装夹克</option>
      </select></label>
      <div className="sculpt-sliders">
        <label>发量
          <input type="range" aria-label="发量" min={-60} max={60} value={config.hair.volume}
            onChange={event => change({ ...config, hair: { ...config.hair, volume: event.currentTarget.valueAsNumber } })} />
        </label>
        <label>发尾长度
          <input type="range" aria-label="发尾长度" min={-60} max={60} value={config.hair.length}
            onChange={event => change({ ...config, hair: { ...config.hair, length: event.currentTarget.valueAsNumber } })} />
        </label>
      </div>
      <div className="sculpt-color-row">
        <label>自选发色 <input type="color" value={hslToHex(config.hair.color)} onChange={event =>
          change({ ...config, hair: { ...config.hair, color: fromHex(event.currentTarget.value) } })} /></label>
        <label>内搭颜色 <input type="color" value={hslToHex(config.outfit.topColor)} onChange={event =>
          change({ ...config, outfit: { ...config.outfit, topColor: fromHex(event.currentTarget.value) } })} /></label>
        <label>外套颜色 <input type="color" value={hslToHex(config.outfit.outerColor)} onChange={event =>
          change({ ...config, outfit: { ...config.outfit, outerColor: fromHex(event.currentTarget.value) } })} /></label>
      </div>
      <p className="sculpt-mode-note">可在「其他预览与部件」里调整更多配饰、发型和表情。</p>
    </fieldset>}
    {mode === 'aligned' && <p className="sculpt-mode-note">贴合模式支持调整五官。可切回角色 3D 换发型和衣着。</p>}
    {mode === 'asset' && <fieldset disabled={disabled}>
      <legend>发型与衣着</legend>
      <label>发型 <select value={config.hair.style === 'short-clean' ? 'short-clean' : 'radio-waves'} onChange={event =>
        change({ ...config, hair: { ...config.hair, style: event.target.value } })}>
        <option value="radio-waves">电台层次中发</option><option value="short-clean">利落短发</option>
      </select></label>
      <label>外套 <select value={config.outfit.outer === 'jacket' ? 'jacket' : 'cardigan'} onChange={event =>
        change({ ...config, outfit: { ...config.outfit, outer: event.target.value } })}>
        <option value="cardigan">暖杏针织开衫</option><option value="jacket">工作夹克</option>
      </select></label>
      <div className="av25-chip-row" role="group" aria-label="外套颜色">
        {OUTFIT_SWATCHES.map(swatch => <button key={swatch.name} className="secondary" type="button"
          aria-pressed={hslToHex(config.outfit.outerColor) === hslToHex(swatch.hsl)}
          onClick={() => change({ ...config, outfit: { ...config.outfit, outerColor: swatch.hsl } })}>{swatch.name}</button>)}
      </div>
      <button type="button" className="secondary" aria-pressed={config.accessories.includes('headphones')}
        onClick={() => change({ ...config, accessories: config.accessories.includes('headphones')
          ? config.accessories.filter(id => id !== 'headphones')
          : ['headphones', ...config.accessories].slice(0, 3) })}>头戴耳机</button>
    </fieldset>}
    {mode === 'model' && <><fieldset disabled={disabled}>
      <legend>发型与配饰</legend>
      <label>发型 <select value={config.hair.style} onChange={event => change({ ...config, hair: { ...config.hair, style: event.target.value } })}>
        {HAIR_STYLES.map(style => <option key={style.id} value={style.id}>{style.name}</option>)}
      </select></label>
      <div className="av25-chip-row" role="group" aria-label="发色">
        {HAIR_SWATCHES.map(swatch => <button key={swatch.name} className="secondary" type="button"
          aria-pressed={hslToHex(config.hair.color) === hslToHex(swatch.hsl)}
          onClick={() => change({ ...config, hair: { ...config.hair, color: swatch.hsl } })}>{swatch.name}</button>)}
      </div>
      <div className="av25-chip-row" role="group" aria-label="配饰">
        {ACCESSORY_ITEMS.map(item => {
          const selected = config.accessories.includes(item.id)
          return <button key={item.id} type="button" className="secondary" aria-pressed={selected}
            disabled={!selected && config.accessories.length >= 3} onClick={() => change({
              ...config, accessories: selected ? config.accessories.filter(id => id !== item.id) : [...config.accessories, item.id],
            })}>{item.name}</button>
        })}
      </div>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>衣着</legend>
      <label>内搭 <select value={config.outfit.top} onChange={event => change({ ...config, outfit: { ...config.outfit, top: event.target.value } })}>
        {TOPS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>外套 <select value={config.outfit.outer} onChange={event => change({ ...config, outfit: { ...config.outfit, outer: event.target.value } })}>
        {OUTERS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <div className="av25-chip-row" role="group" aria-label={config.outfit.outer === 'none' ? '内搭颜色' : '外套颜色'}>
        {OUTFIT_SWATCHES.map(swatch => {
          const key = config.outfit.outer === 'none' ? 'topColor' : 'outerColor'
          return <button key={swatch.name} className="secondary" type="button"
            aria-pressed={hslToHex(config.outfit[key]) === hslToHex(swatch.hsl)}
            onClick={() => change({ ...config, outfit: { ...config.outfit, [key]: swatch.hsl } })}>{swatch.name}</button>
        })}
      </div>
    </fieldset>
    </>}
    <div className="av25-chip-row">
      <button type="button" className="secondary" disabled={disabled || !history.undo.length} onClick={() => stepHistory('undo')}>撤销</button>
      <button type="button" className="secondary" disabled={disabled || !history.redo.length} onClick={() => stepHistory('redo')}>重做</button>
      <button type="button" className="secondary" disabled={disabled} onClick={() => change(sculptPreset(characterId, pack.id))}>还原造型预设</button>
      <button type="button" disabled={disabled} onClick={() => void save()}>{saving ? '保存中…' : '保存 3D 造型'}</button>
    </div>
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
