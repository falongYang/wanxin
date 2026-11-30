// 捏捏形象 Schema v2 —— 数据层：类型、款式目录、角色默认、随机、分享码与降级投影。
// 全部形象为程序化原创 3D 构建（见 avatar3d.ts），不使用任何外部素材。
export type HSL = { h: number; s: number; l: number }
export type FaceParams = { faceWidth: number; jawWidth: number; jawAngle: number; chinLength: number; cheekBone: number; cheekFat: number }
export type EyeParams = {
  eyeDistance: number; eyeHeight: number; eyeSize: number; eyeTilt: number; lidCrease: number; smileBand: number
  browHeight: number; browSpace: number; browCurve: number; browThick: number; iris: string
}
export type NoseParams = { bridge: number; bridgeWidth: number; tip: number; ala: number; noseLength: number }
export type LipParams = { upperLip: number; lowerLip: number; mouthWidth: number; corner: number; cupidsBow: number }
export type SkinParams = { tone: HSL; blush: number; lipTint: HSL; freckles: 'none' | 'light' | 'dense' }
export type HairParams = { style: string; bangs: string; color: HSL; highlight: number; length: number; volume: number; curl: number }
export type BodyParams = { shoulderWidth: number; neckLength: number; chestDepth: number }
export type OutfitParams = { top: string; topColor: HSL; outer: string; outerColor: HSL }
export type AvatarConfigV2 = {
  version: 2
  face: FaceParams
  eyes: EyeParams
  nose: NoseParams
  lips: LipParams
  skin: SkinParams
  hair: HairParams
  body: BodyParams
  outfit: OutfitParams
  accessories: string[]
}

/* ---------- 款式目录（UI 直接消费） ---------- */
export type Option = { id: string; name: string }

export const HAIR_STYLES: Option[] = [
  { id: 'radio-waves', name: '电台层次中发' },
  { id: 'wavy-mid', name: '微卷中发' }, { id: 'short-clean', name: '利落短发' }, { id: 'wavy-short', name: '蓬松短发' },
  { id: 'long-straight', name: '长直发' }, { id: 'ponytail', name: '低马尾' }, { id: 'half-up', name: '半扎发' },
  { id: 'bob', name: '波波头' }, { id: 'curly', name: '羊毛卷' },
]
export const BANGS: Option[] = [
  { id: 'none', name: '露额' }, { id: 'airy', name: '空气刘海' }, { id: 'curtain', name: '八字刘海' }, { id: 'full', name: '齐刘海' },
]
export const IRIS_COLORS: Option[] = [
  { id: 'dark-brown', name: '黑棕' }, { id: 'brown', name: '深褐' }, { id: 'hazel', name: '琥珀' },
  { id: 'green', name: '碧绿' }, { id: 'grey-blue', name: '雾蓝' }, { id: 'violet', name: '雾紫' },
]
export const TOPS: Option[] = [
  { id: 'knit-round', name: '圆领针织' }, { id: 'turtleneck', name: '高领毛衣' }, { id: 'shirt', name: '立领衬衫' },
  { id: 'hoodie', name: '连帽卫衣' }, { id: 'tee', name: '圆领T恤' }, { id: 'sweater', name: '麻花针织' },
]
export const OUTERS: Option[] = [
  { id: 'none', name: '无外套' }, { id: 'cardigan', name: '开衫' }, { id: 'vest', name: '针织马甲' },
  { id: 'jacket', name: '工装外套' }, { id: 'coat', name: '长风衣' }, { id: 'blazer', name: '小西装' },
]
export const ACCESSORY_ITEMS: Option[] = [
  { id: 'glasses-round', name: '圆框眼镜' }, { id: 'glasses-square', name: '方框眼镜' }, { id: 'earrings', name: '耳钉' },
  { id: 'star-pin', name: '星形发夹' }, { id: 'ribbon', name: '缎带' }, { id: 'headphones', name: '头戴耳机' },
  { id: 'scarf', name: '围巾' }, { id: 'camera', name: '挂饰相机' },
]
export const FRECKLE_STYLES: Option[] = [{ id: 'none', name: '无' }, { id: 'light', name: '浅浅' }, { id: 'dense', name: '明显' }]

/* 预设色板（{名称, HSL}），比 HSL 滑杆更符合移动端首屏体验 */
export type Swatch = { name: string; hsl: HSL }
export const HAIR_SWATCHES: Swatch[] = [
  { name: '墨夜', hsl: { h: 228, s: 26, l: 13 } }, { name: '黑茶', hsl: { h: 210, s: 18, l: 17 } }, { name: '栗棕', hsl: { h: 24, s: 40, l: 23 } },
  { name: '焦糖', hsl: { h: 30, s: 52, l: 38 } }, { name: '枫木', hsl: { h: 18, s: 48, l: 34 } }, { name: '蜜茶', hsl: { h: 36, s: 46, l: 46 } },
  { name: '雾灰', hsl: { h: 228, s: 6, l: 58 } }, { name: '银月', hsl: { h: 220, s: 8, l: 76 } }, { name: '雾紫', hsl: { h: 268, s: 28, l: 40 } },
  { name: '樱粉', hsl: { h: 336, s: 48, l: 62 } }, { name: '海盐青', hsl: { h: 184, s: 36, l: 42 } }, { name: '薄藤', hsl: { h: 300, s: 22, l: 55 } },
]
export const SKIN_SWATCHES: Swatch[] = [
  { name: '暖白', hsl: { h: 28, s: 42, l: 86 } }, { name: '浅麦', hsl: { h: 26, s: 44, l: 78 } }, { name: '蜜杏', hsl: { h: 24, s: 46, l: 70 } },
  { name: '冷白', hsl: { h: 210, s: 22, l: 85 } }, { name: '自然棕', hsl: { h: 22, s: 42, l: 58 } }, { name: '深棕', hsl: { h: 20, s: 40, l: 44 } },
]
export const LIP_SWATCHES: Swatch[] = [
  { name: '豆沙', hsl: { h: 6, s: 42, l: 52 } }, { name: '水红', hsl: { h: 352, s: 52, l: 62 } }, { name: '蜜桃', hsl: { h: 18, s: 56, l: 66 } },
  { name: '裸粉', hsl: { h: 20, s: 36, l: 74 } }, { name: '枫叶', hsl: { h: 12, s: 48, l: 42 } }, { name: '无色', hsl: { h: 14, s: 30, l: 70 } },
]
export const OUTFIT_SWATCHES: Swatch[] = [
  { name: '云白', hsl: { h: 42, s: 24, l: 92 } }, { name: '暖杏', hsl: { h: 30, s: 46, l: 80 } }, { name: '蜜金', hsl: { h: 38, s: 46, l: 64 } },
  { name: '藏蓝', hsl: { h: 222, s: 38, l: 30 } }, { name: '月白', hsl: { h: 210, s: 20, l: 90 } }, { name: '灰蓝', hsl: { h: 204, s: 22, l: 62 } },
  { name: '墨绿', hsl: { h: 158, s: 28, l: 26 } }, { name: '深棕', hsl: { h: 24, s: 38, l: 28 } }, { name: '绛紫', hsl: { h: 276, s: 24, l: 32 } },
  { name: '酒红', hsl: { h: 350, s: 42, l: 34 } }, { name: '樱粉', hsl: { h: 340, s: 44, l: 74 } }, { name: '夜黑', hsl: { h: 228, s: 16, l: 14 } },
]
export const IRIS_HEX: Record<string, string> = {
  'dark-brown': '#3a2c26', brown: '#5b3d28', hazel: '#8a6a3a', green: '#4a6a4e', 'grey-blue': '#6d88a4', violet: '#7a6899',
}

/* ---------- 参数元数据（分区、滑杆） ---------- */
export type SliderMeta = { key: string; label: string; hint: string }
export const FACE_SLIDERS: SliderMeta[] = [
  { key: 'faceWidth', label: '脸宽', hint: '鹅蛋到圆润' }, { key: 'jawWidth', label: '下颌宽', hint: '收窄到舒展' },
  { key: 'jawAngle', label: '下颌角', hint: '尖巧到方正' }, { key: 'chinLength', label: '下巴长度', hint: '短巧到清隽' },
  { key: 'cheekBone', label: '颧骨', hint: '柔和到立体' }, { key: 'cheekFat', label: '脸颊', hint: '清瘦到饱满' },
]
export const EYE_SLIDERS: SliderMeta[] = [
  { key: 'eyeDistance', label: '眼距', hint: '聚拢到舒分' }, { key: 'eyeHeight', label: '眼位高低', hint: '低垂到高挑' },
  { key: 'eyeSize', label: '眼睛大小', hint: '细长到圆润' }, { key: 'eyeTilt', label: '眼尾', hint: '下垂到上扬' },
  { key: 'lidCrease', label: '双眼皮', hint: '内双到明显' }, { key: 'smileBand', label: '卧蚕', hint: '无到笑眼' },
  { key: 'browHeight', label: '眉骨高低', hint: '低平到英气' }, { key: 'browSpace', label: '眉间距', hint: '紧凑到疏朗' },
  { key: 'browCurve', label: '眉形弯度', hint: '平直到弯月' }, { key: 'browThick', label: '眉浓淡', hint: '淡雅到浓密' },
]
export const NOSE_SLIDERS: SliderMeta[] = [
  { key: 'bridge', label: '鼻梁', hint: '低平到挺拔' }, { key: 'bridgeWidth', label: '鼻梁宽窄', hint: '纤细到大气' },
  { key: 'tip', label: '鼻头', hint: '精巧到饱满' }, { key: 'ala', label: '鼻翼', hint: '收紧到舒展' },
  { key: 'noseLength', label: '鼻长', hint: '娇短到修长' },
]
export const LIP_SLIDERS: SliderMeta[] = [
  { key: 'upperLip', label: '上唇厚', hint: '纤薄到丰盈' }, { key: 'lowerLip', label: '下唇厚', hint: '纤薄到丰盈' },
  { key: 'mouthWidth', label: '嘴宽', hint: '樱桃到大方' }, { key: 'corner', label: '嘴角', hint: '清冷到含笑' },
  { key: 'cupidsBow', label: '唇峰', hint: '柔和到立体' },
]
export const HAIR_SLIDERS: SliderMeta[] = [
  { key: 'length', label: '发长', hint: '利落到及肩下' }, { key: 'volume', label: '蓬松度', hint: '服帖到蓬松' },
  { key: 'curl', label: '卷度', hint: '直发到卷曲' }, { key: 'highlight', label: '挑染', hint: '无到浅一度' },
]
export const BODY_SLIDERS: SliderMeta[] = [
  { key: 'shoulderWidth', label: '肩宽', hint: '窄肩到舒展' }, { key: 'neckLength', label: '颈长', hint: '短颈到天鹅颈' },
  { key: 'chestDepth', label: '身量', hint: '轻薄到厚实' },
]

/* ---------- 三角色默认形象（按已定稿设计稿：林舟A / 顾川A / 孙晚B） ---------- */
const merge = <T extends object>(defaults: T, override: Partial<T> | undefined): T =>
  ({ ...defaults, ...(override ?? {}) }) as T
const DEFAULT_SKIN: SkinParams = { tone: { h: 28, s: 42, l: 86 }, blush: 30, lipTint: { h: 6, s: 32, l: 58 }, freckles: 'none' }
const DEFAULT_HAIR: HairParams = { style: 'wavy-mid', bangs: 'airy', color: { h: 228, s: 26, l: 13 }, highlight: 0, length: 0, volume: 0, curl: 0 }
const DEFAULT_OUTFIT: OutfitParams = { top: 'knit-round', topColor: { h: 42, s: 24, l: 92 }, outer: 'none', outerColor: { h: 222, s: 38, l: 30 } }

const base = (over: {
  face?: Partial<FaceParams>; eyes?: Partial<EyeParams>; nose?: Partial<NoseParams>; lips?: Partial<LipParams>
  skin?: Partial<SkinParams>; hair?: Partial<HairParams>; body?: Partial<BodyParams>; outfit?: Partial<OutfitParams>; accessories?: string[]
}): AvatarConfigV2 => ({
  version: 2,
  face: merge<FaceParams>({ faceWidth: 0, jawWidth: 0, jawAngle: 0, chinLength: 0, cheekBone: 0, cheekFat: 0 }, over.face),
  eyes: merge<EyeParams>({
    eyeDistance: 0, eyeHeight: 0, eyeSize: 0, eyeTilt: 0, lidCrease: 0, smileBand: 0,
    browHeight: 0, browSpace: 0, browCurve: 0, browThick: 0, iris: 'dark-brown',
  }, over.eyes),
  nose: merge<NoseParams>({ bridge: 0, bridgeWidth: 0, tip: 0, ala: 0, noseLength: 0 }, over.nose),
  lips: merge<LipParams>({ upperLip: 0, lowerLip: 0, mouthWidth: 0, corner: 0, cupidsBow: 0 }, over.lips),
  skin: merge<SkinParams>({ ...DEFAULT_SKIN, tone: { ...DEFAULT_SKIN.tone }, lipTint: { ...DEFAULT_SKIN.lipTint } },
    { ...over.skin, tone: over.skin?.tone && { ...over.skin.tone }, lipTint: over.skin?.lipTint && { ...over.skin.lipTint } } as Partial<SkinParams>),
  hair: merge<HairParams>({ ...DEFAULT_HAIR, color: { ...DEFAULT_HAIR.color } },
    { ...over.hair, color: over.hair?.color && { ...over.hair.color } } as Partial<HairParams>),
  body: merge<BodyParams>({ shoulderWidth: 0, neckLength: 0, chestDepth: 0 }, over.body),
  outfit: merge<OutfitParams>({ ...DEFAULT_OUTFIT, topColor: { ...DEFAULT_OUTFIT.topColor }, outerColor: { ...DEFAULT_OUTFIT.outerColor } },
    { ...over.outfit, topColor: over.outfit?.topColor && { ...over.outfit.topColor }, outerColor: over.outfit?.outerColor && { ...over.outfit.outerColor } } as Partial<OutfitParams>),
  accessories: over.accessories ?? [],
})

export const CHARACTER_DEFAULTS_V2: Record<string, AvatarConfigV2> = {
  // 林舟：云白针织 + 暖杏开衫 + 头戴耳机，黑棕微卷中发，温柔弯眉
  'lin-zhou': base({
    face: { faceWidth: -8, jawWidth: -6, jawAngle: 0, chinLength: -2, cheekBone: 2, cheekFat: 8 },
    eyes: { eyeSize: 5, eyeTilt: 10, lidCrease: 12, smileBand: 8, browCurve: 10, browThick: 4, iris: 'brown' },
    nose: { bridge: 14, bridgeWidth: -8, tip: -2, ala: -6, noseLength: 0 },
    lips: { upperLip: -6, lowerLip: 2, mouthWidth: 16, corner: 22, cupidsBow: 2 },
    skin: { tone: { h: 23, s: 62, l: 84 }, blush: 20, lipTint: { h: 9, s: 48, l: 69 } },
    hair: { style: 'radio-waves', bangs: 'curtain', color: { h: 25, s: 24, l: 19 }, length: -12, volume: 6, curl: 16 },
    body: { shoulderWidth: -4, neckLength: 8, chestDepth: -8 },
    outfit: { top: 'knit-round', topColor: { h: 42, s: 24, l: 92 }, outer: 'cardigan', outerColor: { h: 30, s: 46, l: 80 } },
    accessories: ['headphones'],
  }),
  // 顾川：深棕高领 + 墨绿马甲 + 金丝圆眼镜，黑发利落，清冷书卷
  'gu-chuan': base({
    face: { faceWidth: -10, jawWidth: -8, jawAngle: 0, chinLength: -2, cheekBone: 4, cheekFat: 0 },
    eyes: { eyeSize: -8, eyeTilt: 4, lidCrease: 6, smileBand: 0, browHeight: 8, browSpace: -4, browCurve: -14, browThick: 6, iris: 'brown' },
    nose: { bridge: 20, bridgeWidth: -6, tip: -6, ala: -8, noseLength: 14 },
    lips: { upperLip: -4, lowerLip: -2, mouthWidth: 4, corner: -16, cupidsBow: 0 },
    skin: { tone: { h: 210, s: 28, l: 84 }, blush: 12, lipTint: { h: 14, s: 30, l: 70 } },
    hair: { style: 'short-clean', bangs: 'none', color: { h: 228, s: 26, l: 13 }, length: -20, volume: -6, curl: 0 },
    body: { shoulderWidth: 6, neckLength: 10, chestDepth: 0 },
    outfit: { top: 'turtleneck', topColor: { h: 24, s: 38, l: 28 }, outer: 'vest', outerColor: { h: 158, s: 28, l: 26 } },
    accessories: ['glasses-round'],
  }),
  // 孙晚：月白连帽卫衣 + 灰蓝工装 + 星形发夹，长直发八字刘海，清冷灵动
  'su-mian': base({
    face: { faceWidth: -6, jawWidth: -8, jawAngle: -4, chinLength: 0, cheekBone: 2, cheekFat: 8 },
    eyes: { eyeSize: 16, eyeTilt: 8, lidCrease: 18, smileBand: 10, browCurve: 14, browThick: -10, iris: 'dark-brown' },
    nose: { bridge: 12, bridgeWidth: -12, tip: -8, ala: -8, noseLength: 8 },
    lips: { upperLip: 4, lowerLip: 10, mouthWidth: -12, corner: 10, cupidsBow: 10 },
    skin: { tone: { h: 210, s: 30, l: 87 }, blush: 42, lipTint: { h: 352, s: 42, l: 60 } },
    hair: { style: 'long-straight', bangs: 'curtain', color: { h: 228, s: 26, l: 12 }, length: 20, volume: 6, curl: 0 },
    body: { shoulderWidth: -14, neckLength: 6, chestDepth: -8 },
    outfit: { top: 'hoodie', topColor: { h: 210, s: 20, l: 90 }, outer: 'jacket', outerColor: { h: 204, s: 22, l: 62 } },
    accessories: ['star-pin', 'camera'],
  }),
}
export const FALLBACK_V2: AvatarConfigV2 = CHARACTER_DEFAULTS_V2['lin-zhou']

/* ---------- 工具 ---------- */
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function hslToHex({ h, s, l }: HSL): string {
  const hh = ((h % 360) + 360) % 360 / 360, ss = clamp(s, 0, 100) / 100, ll = clamp(l, 0, 100) / 100
  const q = ll < .5 ? ll * (1 + ss) : ll + ss - ll * ss, p = 2 * ll - q
  const channel = (t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const to255 = (v: number) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')
  return '#' + to255(channel(hh + 1 / 3)) + to255(channel(hh)) + to255(channel(hh - 1 / 3))
}

export function defaultConfigFor(characterId: string | undefined): AvatarConfigV2 {
  return structuredClone(CHARACTER_DEFAULTS_V2[characterId ?? ''] ?? FALLBACK_V2)
}

/** 把任意输入整形成合法 v2（未知键丢弃、数值截断），用于导入分享码与读取服务端配置。 */
export function coerceV2(input: unknown): AvatarConfigV2 | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const raw = input as Record<string, unknown>
  if (raw.version !== 2) return null
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(clamp(v, -100, 100)) : 0)
  const hsl = (v: unknown, fb: HSL): HSL =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? {
          h: Math.round(clamp((v as HSL).h ?? fb.h, 0, 360)), s: Math.round(clamp((v as HSL).s ?? fb.s, 0, 100)),
          l: Math.round(clamp((v as HSL).l ?? fb.l, 0, 100)),
        }
      : { ...fb }
  const id = (v: unknown, list: Option[], fb: string) => (typeof v === 'string' && list.some(item => item.id === v) ? v : fb)
  const d = FALLBACK_V2
  const section = (name: string): Record<string, unknown> => {
    const value = raw[name]
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  }
  const face = section('face'), eyes = section('eyes'), nose = section('nose'), lips = section('lips')
  const skin = section('skin'), hair = section('hair'), body = section('body'), outfit = section('outfit')
  const accessories = Array.isArray(raw.accessories)
    ? raw.accessories.filter(item => typeof item === 'string' && ACCESSORY_ITEMS.some(option => option.id === item)).slice(0, 3)
    : []
  return {
    version: 2,
    face: {
      faceWidth: num(face.faceWidth), jawWidth: num(face.jawWidth), jawAngle: num(face.jawAngle),
      chinLength: num(face.chinLength), cheekBone: num(face.cheekBone), cheekFat: num(face.cheekFat),
    },
    eyes: {
      eyeDistance: num(eyes.eyeDistance), eyeHeight: num(eyes.eyeHeight), eyeSize: num(eyes.eyeSize), eyeTilt: num(eyes.eyeTilt),
      lidCrease: num(eyes.lidCrease), smileBand: num(eyes.smileBand), browHeight: num(eyes.browHeight), browSpace: num(eyes.browSpace),
      browCurve: num(eyes.browCurve), browThick: num(eyes.browThick), iris: id(eyes.iris, IRIS_COLORS, 'dark-brown'),
    },
    nose: { bridge: num(nose.bridge), bridgeWidth: num(nose.bridgeWidth), tip: num(nose.tip), ala: num(nose.ala), noseLength: num(nose.noseLength) },
    lips: {
      upperLip: num(lips.upperLip), lowerLip: num(lips.lowerLip), mouthWidth: num(lips.mouthWidth),
      corner: num(lips.corner), cupidsBow: num(lips.cupidsBow),
    },
    skin: {
      tone: hsl(skin.tone, d.skin.tone), blush: Math.round(clamp(num(skin.blush), 0, 100)),
      lipTint: hsl(skin.lipTint, d.skin.lipTint),
      freckles: id(skin.freckles, FRECKLE_STYLES, 'none') as SkinParams['freckles'],
    },
    hair: {
      style: id(hair.style, HAIR_STYLES, 'wavy-mid'), bangs: id(hair.bangs, BANGS, 'none'),
      color: hsl(hair.color, d.hair.color), highlight: num(hair.highlight),
      length: num(hair.length), volume: num(hair.volume), curl: num(hair.curl),
    },
    body: { shoulderWidth: num(body.shoulderWidth), neckLength: num(body.neckLength), chestDepth: num(body.chestDepth) },
    outfit: {
      top: id(outfit.top, TOPS, 'knit-round'), topColor: hsl(outfit.topColor, d.outfit.topColor),
      outer: id(outfit.outer, OUTERS, 'none'), outerColor: hsl(outfit.outerColor, d.outfit.outerColor),
    },
    accessories,
  }
}
