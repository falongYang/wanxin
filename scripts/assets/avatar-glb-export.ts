import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildSculptAsset, loadRadioPortrait } from '../../src/ui/avatar3d'
import { defaultConfigFor, type AvatarConfigV2 } from '../../src/ui/avatar-catalog'

const controls = {
  faceWidth: (config: AvatarConfigV2, value: number) => { config.face.faceWidth = value },
  jawWidth: (config: AvatarConfigV2, value: number) => { config.face.jawWidth = value },
  eyeSize: (config: AvatarConfigV2, value: number) => { config.eyes.eyeSize = value },
  eyeDistance: (config: AvatarConfigV2, value: number) => { config.eyes.eyeDistance = value },
  bridge: (config: AvatarConfigV2, value: number) => { config.nose.bridge = value },
  corner: (config: AvatarConfigV2, value: number) => { config.lips.corner = value },
}

type GeometryMesh = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>
type MeshPart = { mesh: GeometryMesh; part: string }

function collect(root: THREE.Group) {
  const meshes: MeshPart[] = []
  root.updateMatrixWorld(true)
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    const tag = object.userData.pick
    const part = tag === 'hair' || tag === 'outfit' || tag === 'accessory' ? tag : 'body'
    meshes.push({ mesh: object, part })
  })
  return meshes
}

function release(root: THREE.Group) {
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  for (const { mesh } of collect(root)) {
    mesh.geometry.dispose()
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material)
  }
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
    material.dispose()
  }
  for (const texture of textures) texture.dispose()
}

function morphDelta(source: GeometryMesh, changed: GeometryMesh, attributeName: 'position' | 'normal') {
  const from = source.geometry.getAttribute(attributeName)
  const to = changed.geometry.getAttribute(attributeName)
  if (!from || !to || from.count !== to.count || from.itemSize !== 3 || to.itemSize !== 3) {
    throw new Error('Morph has inconsistent ' + attributeName + ' topology')
  }
  const sourceInverse = source.matrixWorld.clone().invert()
  const localTransform = sourceInverse.multiply(changed.matrixWorld)
  const normTransform = new THREE.Matrix3().getNormalMatrix(localTransform)
  const sample = new THREE.Vector3()
  const delta = new Float32Array(from.count * 3)
  let nonzero = false
  for (let index = 0; index < from.count; index++) {
    sample.fromBufferAttribute(to, index)
    if (attributeName === 'position') sample.applyMatrix4(localTransform)
    else sample.applyNormalMatrix(normTransform)
    const dx = sample.x - from.getX(index)
    const dy = sample.y - from.getY(index)
    const dz = sample.z - from.getZ(index)
    if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) <= 0.00001) continue
    delta[index * 3] = dx
    delta[index * 3 + 1] = dy
    delta[index * 3 + 2] = dz
    nonzero = true
  }
  return nonzero ? delta : null
}

function morphModels(base: AvatarConfigV2, reference: HTMLImageElement) {
  return [
    ...Object.entries(controls).flatMap(([name, setValue]) => (
      [[name + '_neg', -60], [name + '_pos', 60]] as const
    ).map(([target, limit]) => ({
      name: target,
      build: () => {
        const config = structuredClone(base)
        setValue(config, limit)
        return buildSculptAsset(config, { reference })
      },
    }))),
    {
      name: 'smile',
      build: () => {
        const config = structuredClone(base)
        config.lips.corner = 55
        config.face.cheekFat += 8
        return buildSculptAsset(config, { reference })
      },
    },
    {
      name: 'blink',
      build: () => buildSculptAsset(base, { blink: true, reference }),
    },
  ]
}

function addMorphs(root: THREE.Group, config: AvatarConfigV2, reference: HTMLImageElement) {
  const meshes = collect(root)
  const present = new Set<string>()
  for (const { name, build } of morphModels(config, reference)) {
    const variant = build()
    try {
      const changed = collect(variant)
      if (changed.length !== meshes.length) throw new Error(name + ' changed the number of meshes')
      for (const [index, { mesh, part }] of meshes.entries()) {
        const changedPart = changed[index]
        if (part !== changedPart.part) throw new Error(name + ' changed the mesh order')
        if (part === 'hair' || part === 'outfit') continue
        let position = morphDelta(mesh, changedPart.mesh, 'position')
        let normal = morphDelta(mesh, changedPart.mesh, 'normal')
        if (!position && !normal) continue
        const count = mesh.geometry.getAttribute('position').count * 3
        position ??= new Float32Array(count)
        normal ??= new Float32Array(count)
        mesh.geometry.morphTargetsRelative = true
        const positionTarget = new THREE.BufferAttribute(position, 3)
        const normalTarget = new THREE.BufferAttribute(normal, 3)
        positionTarget.name = normalTarget.name = name
        const positions = mesh.geometry.morphAttributes.position ??= []
        const normals = mesh.geometry.morphAttributes.normal ??= []
        positions.push(positionTarget)
        normals.push(normalTarget)
        present.add(name)
      }
    } finally { release(variant) }
  }
  const missing = morphModels(config, reference).filter(({ name }) => !present.has(name)).map(({ name }) => name)
  if (missing.length > 0) throw new Error('No moving vertices for ' + missing.join(', '))
  for (const { mesh } of meshes) mesh.updateMorphTargets()
}

function addParts(to: THREE.Group, parts: MeshPart[], kind: string, name: string) {
  const group = new THREE.Group()
  group.name = name
  let index = 0
  for (const { part, mesh } of parts) {
    if (part !== kind) continue
    const detached = mesh.clone()
    mesh.matrixWorld.decompose(detached.position, detached.quaternion, detached.scale)
    detached.name = name + '_' + ++index
    group.add(detached)
  }
  if (index === 0) throw new Error('No geometry for ' + name)
  to.add(group)
}

export async function exportLinZhou() {
  const config = defaultConfigFor('lin-zhou')
  const alternateHair = structuredClone(config)
  alternateHair.hair.style = 'short-clean'
  const alternateOutfit = structuredClone(config)
  alternateOutfit.outfit.outer = 'jacket'
  const reference = await loadRadioPortrait('/avatar-models/lin-zhou-radio-reference-v1.png')
  const models = [config, alternateHair, alternateOutfit].map(model => buildSculptAsset(model, { reference }))
  try {
    const [base, hair, outfit] = models
    addMorphs(base, config, reference)
    const primaryParts = collect(base)
    const exportRoot = new THREE.Group()
    exportRoot.name = 'lin_zhou_radio_v1'
    exportRoot.userData = { preset: config, controlMin: -60, controlMax: 60 }
    addParts(exportRoot, primaryParts, 'body', 'body')
    addParts(exportRoot, primaryParts, 'accessory', 'accessory_headphones')
    addParts(exportRoot, primaryParts, 'hair', 'hair_' + config.hair.style)
    addParts(exportRoot, collect(hair), 'hair', 'hair_' + alternateHair.hair.style)
    addParts(exportRoot, primaryParts, 'outfit', 'outfit_' + config.outfit.outer)
    addParts(exportRoot, collect(outfit), 'outfit', 'outfit_' + alternateOutfit.outfit.outer)
    const glb = await new GLTFExporter().parseAsync(exportRoot, { binary: true, maxTextureSize: 512 })
    if (!(glb instanceof ArrayBuffer)) throw new Error('Expected binary GLB from GLTFExporter')
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(reader.error)
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.readAsDataURL(new Blob([glb]))
    })
  } finally {
    for (const root of models) release(root)
  }
}
