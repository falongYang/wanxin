import {
  AmbientLight, Box3, DirectionalLight, Group, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera,
  Scene, SRGBColorSpace, Texture, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { hslToHex, type AvatarConfigV2 } from './avatar-catalog'

type Expression = 'calm' | 'smile' | 'blink'
const channelValues = (config: AvatarConfigV2) => ({
  faceWidth: config.face.faceWidth, jawWidth: config.face.jawWidth,
  eyeSize: config.eyes.eyeSize, eyeDistance: config.eyes.eyeDistance,
  bridge: config.nose.bridge, corner: config.lips.corner,
})

export class SculptModel {
  private scene = new Scene()
  private rig = new Group()
  private camera = new PerspectiveCamera(32, 1, .1, 100)
  private meshes: Mesh[] = []
  private renderer: WebGLRenderer
  private angle = 0
  private center = new Vector3()
  private size = new Vector3()

  static async mount(container: HTMLElement, url: string) {
    const { scene } = await new GLTFLoader().loadAsync(url)
    try { return new SculptModel(container, scene) }
    catch (error) { SculptModel.disposeScene(scene); throw error }
  }

  private constructor(private host: HTMLElement, private model: Group) {
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.domElement.style.touchAction = 'none'
    this.renderer.domElement.dataset.preview = 'glb'
    this.host.append(this.renderer.domElement)

    const bounds = new Box3().setFromObject(model)
    bounds.getCenter(this.center)
    bounds.getSize(this.size)
    model.position.sub(this.center)
    this.rig.add(model)
    this.scene.add(this.rig, new AmbientLight('#fff1e6', .87))
    const key = new DirectionalLight('#fff1e4', 2.1)
    key.position.set(-3, 4, 6)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = -2
    key.shadow.camera.right = 2
    key.shadow.camera.bottom = -2
    key.shadow.camera.top = 2
    key.shadow.bias = -.00035
    key.shadow.normalBias = .025
    key.shadow.intensity = .40
    const fill = new DirectionalLight('#e4eaff', .55)
    fill.position.set(4, 0, 4)
    const rim = new DirectionalLight('#fff0df', .8)
    rim.position.set(2, 3, -4)
    this.scene.add(key, fill, rim)
    model.traverse(child => {
      if (!(child instanceof Mesh)) return
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      child.castShadow = materials.every(material => !material.transparent && material.name !== 'painted_eye')
      child.receiveShadow = materials.every(material => material.name !== 'painted_eye')
      this.meshes.push(child)
    })
    this.resize()
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    this.camera.aspect = width / height
    const tangent = Math.tan(this.camera.fov * Math.PI / 360)
    const frame = this.size.y
    this.camera.position.set(0, 0, frame * .52 / tangent + this.size.z * .12)
    this.camera.lookAt(0, 0, 0)
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
    this.render()
  }

  setAngle(radians: number) {
    this.angle = radians % (Math.PI * 2)
    this.rig.rotation.y = this.angle
    this.render()
  }

  shiftAngle(delta: number) {
    this.setAngle(this.angle + delta)
    return Math.abs(Math.atan2(Math.sin(this.angle), Math.cos(this.angle)))
  }

  setConfig(config: AvatarConfigV2, base: AvatarConfigV2, expression: Expression) {
    const selectedHair = config.hair.style === 'short-clean' ? 'short-clean' : 'radio-waves'
    const selectedOutfit = config.outfit.outer === 'jacket' ? 'jacket' : 'cardigan'
    for (const [prefix, selected, variants] of [
      ['hair', selectedHair, ['radio-waves', 'short-clean']],
      ['outfit', selectedOutfit, ['cardigan', 'jacket']],
    ] as const) {
      for (const id of variants) {
        const node = this.model.getObjectByName(prefix + '_' + id)
        if (node) node.visible = id === selected
      }
    }
    const headphones = this.model.getObjectByName('accessory_headphones')
    if (headphones) headphones.visible = config.accessories.includes('headphones')
    const colors = { hair: config.hair.color, top: config.outfit.topColor, outer: config.outfit.outerColor }
    const origin = channelValues(base)
    const values = channelValues(config)
    for (const mesh of this.meshes) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const material of materials) {
        if (!(material instanceof MeshStandardMaterial) || !Object.hasOwn(colors, material.name)) continue
        material.color.set(hslToHex(colors[material.name as keyof typeof colors]))
      }
      const { morphTargetDictionary: targets, morphTargetInfluences: weights } = mesh
      if (!targets || !weights) continue
      const update = (name: string, value: number) => {
        if (targets[name] !== undefined) weights[targets[name]] = value
      }
      for (const key of Object.keys(values) as (keyof typeof values)[]) {
        const delta = values[key] - origin[key]
        update(key + '_pos', Math.min(1, Math.max(0, delta / (60 - origin[key]))))
        update(key + '_neg', Math.min(1, Math.max(0, -delta / (60 + origin[key]))))
      }
      update('blink', Number(expression === 'blink'))
      update('smile', Number(expression === 'smile'))
    }
    this.render()
  }

  private render() { this.renderer.render(this.scene, this.camera) }

  dispose() {
    SculptModel.disposeScene(this.model)
    for (const light of this.scene.children) if (light instanceof DirectionalLight) light.shadow.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private static disposeScene(root: Group) {
    const materials = new Set<Mesh['material']>()
    root.traverse(child => {
      if (!(child instanceof Mesh)) return
      child.geometry.dispose()
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material)
    })
    const textures = new Set<Texture>()
    for (const material of materials) {
      if (Array.isArray(material)) continue
      for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value)
      material.dispose()
    }
    for (const texture of textures) texture.dispose()
  }
}
