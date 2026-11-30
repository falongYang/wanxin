import {
  Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace,
  TextureLoader, WebGLRenderer,
} from 'three'
import type { AvatarConfigV2 } from './avatar-catalog'

export class AlignedPortrait {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new OrthographicCamera(-1, 1, 1, -1, .1, 20)
  private mesh: Mesh<PlaneGeometry, ShaderMaterial>
  private angle = 0
  private aspect = 720 / 1280

  static async mount(container: HTMLElement, url: string) {
    const texture = await new TextureLoader().loadAsync(url)
    try {
      return new AlignedPortrait(container, texture)
    } catch (error) {
      texture.dispose()
      throw error
    }
  }

  private constructor(private container: HTMLElement, texture: Awaited<ReturnType<TextureLoader['loadAsync']>>) {
    this.aspect = texture.image.width / texture.image.height
    texture.colorSpace = SRGBColorSpace
    const geometry = new PlaneGeometry(this.aspect * 2, 2, 40, 56)
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        portrait: { value: texture }, faceWidth: { value: 0 }, jawWidth: { value: 0 },
        eyeSize: { value: 0 }, eyeDistance: { value: 0 }, nose: { value: 0 }, smile: { value: 0 },
      },
      vertexShader: `
        varying vec2 imageUV;
        void main() {
          imageUV = uv;
          vec3 point = position;
          vec2 face = (uv - vec2(.45, .67)) / vec2(.32, .37);
          point.z = .23 * exp(-dot(face, face) * 2.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D portrait;
        uniform float faceWidth, jawWidth, eyeSize, eyeDistance, nose, smile;
        varying vec2 imageUV;
        float weight(vec2 p, vec2 center, vec2 spread) {
          vec2 distance = (p - center) / spread;
          return exp(-dot(distance, distance) * 2.0);
        }
        void main() {
          vec2 p = imageUV;
          vec2 leftEye = vec2(.335, .700);
          vec2 rightEye = vec2(.524, .729);
          vec2 mouth = vec2(.472, .610);
          float face = weight(p, vec2(.454, .668), vec2(.26, .15));
          float jaw = weight(p, vec2(.478, .573), vec2(.20, .085));
          p.x -= (p.x - .46) * (faceWidth * .22 * face + jawWidth * .30 * jaw);
          float left = weight(p, leftEye, vec2(.073, .042));
          float right = weight(p, rightEye, vec2(.073, .042));
          p -= eyeSize * .32 * ((p - leftEye) * left + (p - rightEye) * right);
          p.x += eyeDistance * .017 * (left - right);
          p.y -= nose * .013 * weight(p, vec2(.444, .652), vec2(.075, .055));
          p.y -= smile * abs(p.x - mouth.x) * .33 * weight(p, mouth, vec2(.122, .040));
          gl_FragColor = texture2D(portrait, p);
          #include <colorspace_fragment>
        }
      `,
    })
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.domElement.style.touchAction = 'none'
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.mesh = new Mesh(geometry, material)
    this.scene.add(this.mesh)
    this.camera.position.z = 3
    this.container.appendChild(this.renderer.domElement)
    this.resize()
  }

  setAngle(radians: number) {
    this.angle = Math.max(-.21, Math.min(.21, radians))
    this.mesh.rotation.y = this.angle
    this.render()
  }

  shiftAngle(delta: number) { this.setAngle(this.angle + delta) }

  setConfig(config: AvatarConfigV2, base: AvatarConfigV2) {
    const u = this.mesh.material.uniforms
    u.faceWidth.value = (config.face.faceWidth - base.face.faceWidth) / 100
    u.jawWidth.value = (config.face.jawWidth - base.face.jawWidth) / 100
    u.eyeSize.value = (config.eyes.eyeSize - base.eyes.eyeSize) / 100
    u.eyeDistance.value = (config.eyes.eyeDistance - base.eyes.eyeDistance) / 100
    u.nose.value = (config.nose.bridge - base.nose.bridge) / 100
    u.smile.value = (config.lips.corner - base.lips.corner) / 100
    this.render()
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    const viewport = width / height
    const vertical = Math.max(1, this.aspect / viewport)
    this.camera.left = -vertical * viewport
    this.camera.right = vertical * viewport
    this.camera.top = vertical
    this.camera.bottom = -vertical
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
    this.render()
  }

  private render() { this.renderer.render(this.scene, this.camera) }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.uniforms.portrait.value.dispose()
    this.mesh.material.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
