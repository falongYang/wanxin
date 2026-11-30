import {
  BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Mesh, OrthographicCamera, Scene,
  ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
} from 'three'
import { hslToHex, type AvatarConfigV2 } from './avatar-catalog'

const H = 160
const N = 96
const VIEW_ANGLES = [0, -Math.PI / 4, -Math.PI / 2, -Math.PI]
type Span = [number, number]

function matteAtlas(image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.drawImage(image, 0, 0)
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { width, height, data } = frame
  const queue = new Int32Array(width * height)
  for (let view = 0; view < 4; view++) {
    const start = Math.round(view * width / 4)
    const end = Math.round((view + 1) * width / 4)
    const base = (start + 4) * 4
    const red = data[base], green = data[base + 1], blue = data[base + 2]
    let head = 0, tail = 0
    const enqueue = (pixel: number) => {
      const i = pixel * 4
      if (data[i + 3] === 0 || Math.max(Math.abs(data[i] - red), Math.abs(data[i + 1] - green),
        Math.abs(data[i + 2] - blue)) > 34) return
      data[i + 3] = 0
      queue[tail++] = pixel
    }
    for (let x = start; x < end; x++) enqueue(x)
    for (let y = 1; y < height; y++) {
      enqueue(y * width + start)
      enqueue(y * width + end - 1)
    }
    while (head < tail) {
      const pixel = queue[head++]
      const x = pixel % width
      if (x > start) enqueue(pixel - 1)
      if (x + 1 < end) enqueue(pixel + 1)
      if (pixel >= width) enqueue(pixel - width)
      if (pixel + width < width * height) enqueue(pixel + width)
    }
  }
  ctx.putImageData(frame, 0, 0)
  return canvas
}

function spansFromImage(image: HTMLCanvasElement): Span[][] {
  const width = 128
  const canvas = document.createElement('canvas')
  canvas.width = width * 4
  canvas.height = H + 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  return VIEW_ANGLES.map((_, view) => {
    const rows: Span[] = []
    for (let y = 0; y <= H; y++) {
      const hits = []
      for (let x = 0; x < width; x++) {
        const alpha = pixels[(y * canvas.width + view * width + x) * 4 + 3]
        if (alpha > 120) hits.push(x)
      }
      if (hits.length < 5) rows.push([0, 0])
      else rows.push([(hits[1] / (width - 1) - .5) * 2, (hits[hits.length - 2] / (width - 1) - .5) * 2])
    }
    return rows.map(([left, right], y) => {
      if (left === right) return [left, right]
      const neighbors = rows.slice(Math.max(0, y - 2), y + 3).filter(([l, r]) => l !== r)
      return [neighbors.reduce((sum, row) => sum + row[0], 0) / neighbors.length,
        neighbors.reduce((sum, row) => sum + row[1], 0) / neighbors.length]
    })
  })
}

function buildSurface(spans: Span[][], aspect: number) {
  const positions: number[] = []
  const indices: number[] = []
  for (let row = 0; row <= H; row++) {
    const bounds = spans.map(view => view[row])
    // Profile projection is -z. The front/back drawings bound x independently.
    const front = bounds[0], side = bounds[2]
    const cx = (front[0] + front[1]) / 2
    const cz = -(side[0] + side[1]) / 2
    const valid = bounds.every(([left, right]) => right - left > .045)
    for (let vertex = 0; vertex < N; vertex++) {
      const angle = vertex * 2 * Math.PI / N
      const dx = Math.cos(angle), dz = Math.sin(angle)
      let radius = 2
      if (valid) {
        for (const [index, view] of VIEW_ANGLES.entries()) {
          const normalX = Math.cos(view), normalZ = Math.sin(view)
          const origin = normalX * cx + normalZ * cz
          const direction = normalX * dx + normalZ * dz
          if (Math.abs(direction) < .001) continue
          const edge = bounds[index][direction > 0 ? 1 : 0] + Math.sign(direction) * .12
          radius = Math.min(radius, Math.max(.005, (edge - origin) / direction))
        }
      } else radius = .001
      // Softens sharp edges where neighboring silhouette planes meet.
      radius *= .99 + .012 * Math.cos(angle * 8)
      positions.push((cx + dx * radius) * aspect, 1 - row * 2 / H, (cz + dz * radius) * aspect)
      if (row < H) {
        const here = row * N + vertex
        const next = row * N + (vertex + 1) % N
        indices.push(here, next, here + N, next, next + N, here + N)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  return geometry
}

export class TurnaroundModel {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new OrthographicCamera(-1, 1, 1, -1, .1, 10)
  private mesh: Mesh<BufferGeometry, ShaderMaterial>
  private angle = 0
  private aspect: number

  static async mount(host: HTMLElement, url: string) {
    const texture = await new TextureLoader().loadAsync(url)
    try { return new TurnaroundModel(host, texture, url.includes('jacket-v1')) }
    catch (error) { texture.dispose(); throw error }
  }

  private constructor(private host: HTMLElement, texture: Awaited<ReturnType<TextureLoader['loadAsync']>>, coolJacket: boolean) {
    const cutout = matteAtlas(texture.image)
    this.aspect = cutout.width / (cutout.height * 4)
    const atlas = new CanvasTexture(cutout)
    atlas.colorSpace = SRGBColorSpace
    texture.dispose()
    const geometry = buildSurface(spansFromImage(cutout), this.aspect)
    const material = new ShaderMaterial({
      uniforms: {
        atlas: { value: atlas }, ratio: { value: this.aspect }, view: { value: 0 }, coolJacket: { value: Number(coolJacket) },
        face: { value: 0 }, jaw: { value: 0 }, eyes: { value: 0 },
        distance: { value: 0 }, nose: { value: 0 }, mouth: { value: 0 },
        cheeks: { value: 0 }, chin: { value: 0 }, noseLength: { value: 0 }, mouthWidth: { value: 0 },
        hairVolume: { value: 0 }, hairLength: { value: 0 },
        hairTint: { value: new Vector3(1, 1, 1) }, shirtTint: { value: new Vector3(1, 1, 1) }, jacketTint: { value: new Vector3(1, 1, 1) },
      },
      vertexShader: `
        varying vec3 rest;
        uniform float face, jaw, eyes, distance, nose, mouth;
        uniform float cheeks, chin, noseLength, mouthWidth, hairVolume, hairLength;
        float zone(vec2 p, vec2 center, vec2 size) {
          vec2 d = (p - center) / size;
          return exp(-dot(d, d) * 2.0);
        }
        void main() {
          rest = position;
          vec3 p = position;
          p.x *= 1.0 + face * .14 * zone(p.xy, vec2(0., .24), vec2(.42, .23));
          p.x *= 1.0 + jaw * .17 * zone(p.xy, vec2(0., .05), vec2(.36, .17));
          float eye = zone(vec2(abs(p.x), p.y), vec2(.13, .36), vec2(.12, .085));
          p.x += sign(p.x) * distance * .026 * eye;
          p.y += (p.y - .36) * eyes * .42 * eye;
          p.z += nose * .027 * zone(p.xy, vec2(0., .25), vec2(.12, .16)) * smoothstep(0., .15, p.z);
          p.y += mouth * abs(p.x) * .22 * zone(rest.xy, vec2(0., .13), vec2(.20, .095));
          float faceSide = smoothstep(-.12, .20, p.z);
          p.x += sign(p.x) * cheeks * .052 * zone(vec2(abs(rest.x), rest.y), vec2(.22, .24), vec2(.15, .15)) * faceSide;
          p.y -= chin * .075 * zone(rest.xy, vec2(0., .025), vec2(.24, .12)) * faceSide;
          p.y -= noseLength * .040 * zone(rest.xy, vec2(0., .245), vec2(.11, .12)) * faceSide;
          p.x *= 1. + mouthWidth * .24 * zone(rest.xy, vec2(0., .13), vec2(.20, .085)) * faceSide;
          float crown = smoothstep(.46, .89, rest.y);
          p.xz *= 1. + hairVolume * .17 * crown;
          p.y += hairVolume * .045 * crown;
          float hairSides = smoothstep(.15, .32, abs(rest.x)) * smoothstep(-.35, -.04, rest.y) *
            (1. - smoothstep(.25, .51, rest.y));
          p.y -= hairLength * .075 * hairSides;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D atlas;
        uniform float ratio, view, coolJacket;
        uniform vec3 hairTint, shirtTint, jacketTint;
        varying vec3 rest;
        vec4 sampleView(float panel, float theta, vec3 position) {
          float screenX = (cos(theta) * position.x + sin(theta) * position.z) / ratio;
          if (abs(screenX) > 1.) return vec4(0.);
          vec2 uv = vec2((panel + clamp(screenX * .5 + .5, .002, .998)) * .25, rest.y * .5 + .5);
          vec4 paint = texture2D(atlas, uv);
          float luma = dot(paint.rgb, vec3(.2126, .7152, .0722));
          float warmth = paint.r - paint.b;
          float hair = smoothstep(.03, .18, rest.y) * (1. - smoothstep(.085, .23, luma)) *
            smoothstep(.005, .032, warmth);
          float clothing = 1. - smoothstep(-.31, -.07, rest.y);
          float whiteKnit = mix(1. - smoothstep(.235, .32, warmth), smoothstep(.035, .115, warmth), coolJacket);
          // Keep the neckline and visible skin outside the garment tints.
          float neckline = smoothstep(.15, .47, abs(screenX)) + (1. - smoothstep(-.32, -.13, rest.y));
          clothing *= clamp(neckline, 0., 1.);
          vec3 hairColor = mix(vec3(1.), hairTint, hair);
          vec3 garmentColor = mix(vec3(1.), mix(jacketTint, shirtTint, whiteKnit), clothing);
          paint.rgb = clamp(paint.rgb * hairColor * garmentColor, 0., 1.);
          return paint;
        }
        void main() {
          // The turnaround shows one side. Mirror the projection on the opposite side.
          vec3 p = rest;
          if (view > .0) p.x = -p.x;
          float a = abs(view);
          vec4 texel;
          if (a <= .785398) {
            texel = mix(sampleView(0., 0., p), sampleView(1., -.785398, p), a / .785398);
          } else if (a <= 1.570796) {
            texel = mix(sampleView(1., -.785398, p), sampleView(2., -1.570796, p), (a - .785398) / .785398);
          } else {
            texel = mix(sampleView(2., -1.570796, p), sampleView(3., -3.141593, p), (a - 1.570796) / 1.570797);
          }
          if (texel.a < .52) discard;
          gl_FragColor = vec4(texel.rgb, 1.);
          #include <colorspace_fragment>
        }
      `,
    })
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.domElement.dataset.preview = 'turnaround'
    this.mesh = new Mesh(geometry, material)
    this.scene.add(this.mesh)
    this.camera.position.z = 3
    host.append(this.renderer.domElement)
    this.resize()
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    const aspect = width / height
    const vertical = Math.max(1, this.aspect / aspect)
    this.camera.left = -aspect * vertical
    this.camera.right = aspect * vertical
    this.camera.top = vertical
    this.camera.bottom = -vertical
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
    this.render()
  }

  setAngle(angle: number) {
    this.angle = Math.atan2(Math.sin(angle), Math.cos(angle))
    this.mesh.rotation.y = this.angle
    this.mesh.material.uniforms.view.value = this.angle
    this.render()
  }

  shiftAngle(delta: number) {
    this.setAngle(this.angle + delta)
    return this.angle
  }

  setConfig(config: AvatarConfigV2, base: AvatarConfigV2) {
    const u = this.mesh.material.uniforms
    u.face.value = (config.face.faceWidth - base.face.faceWidth) / 100
    u.jaw.value = (config.face.jawWidth - base.face.jawWidth) / 100
    u.eyes.value = (config.eyes.eyeSize - base.eyes.eyeSize) / 100
    u.distance.value = (config.eyes.eyeDistance - base.eyes.eyeDistance) / 100
    u.nose.value = (config.nose.bridge - base.nose.bridge) / 100
    u.mouth.value = (config.lips.corner - base.lips.corner) / 100
    u.cheeks.value = (config.face.cheekFat - base.face.cheekFat) / 100
    u.chin.value = (config.face.chinLength - base.face.chinLength) / 100
    u.noseLength.value = (config.nose.noseLength - base.nose.noseLength) / 100
    u.mouthWidth.value = (config.lips.mouthWidth - base.lips.mouthWidth) / 100
    u.hairVolume.value = (config.hair.volume - base.hair.volume) / 100
    u.hairLength.value = (config.hair.length - base.hair.length) / 100
    const setTint = (uniform: Vector3, selected: Parameters<typeof hslToHex>[0], original: typeof selected) => {
      const goal = new Color(hslToHex(selected)), source = new Color(hslToHex(original))
      uniform.set((goal.r + .035) / (source.r + .035), (goal.g + .035) / (source.g + .035),
        (goal.b + .035) / (source.b + .035))
    }
    setTint(u.hairTint.value, config.hair.color, base.hair.color)
    setTint(u.shirtTint.value, config.outfit.topColor, base.outfit.topColor)
    setTint(u.jacketTint.value, config.outfit.outerColor, base.outfit.outerColor)
    this.render()
  }

  private render() { this.renderer.render(this.scene, this.camera) }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.uniforms.atlas.value.dispose()
    this.mesh.material.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
