import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const asset = new URL('../public/avatar-models/lin-zhou-radio-v3.glb', import.meta.url)
const editableControls = ['faceWidth', 'jawWidth', 'eyeSize', 'eyeDistance', 'bridge', 'corner']
const targetNames = [...editableControls.flatMap(key => [key + '_neg', key + '_pos']), 'smile', 'blink']
const visibleParts = ['body', 'hair_radio-waves', 'hair_short-clean', 'outfit_cardigan', 'outfit_jacket', 'accessory_headphones']

function readGLB(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(4), 2)
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const jsonEnd = 20 + bytes.readUInt32LE(12)
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON')
  const manifest = JSON.parse(bytes.toString('utf8', 20, jsonEnd))
  assert.equal(bytes.toString('ascii', jsonEnd + 4, jsonEnd + 8), 'BIN\0')
  const binary = bytes.subarray(jsonEnd + 8)
  assert.equal(bytes.readUInt32LE(jsonEnd), binary.length)
  return { manifest, binary }
}

test('林舟立体资产包含可替换服装、发型及真实网格形变', () => {
  const bytes = readFileSync(asset)
  assert.ok(bytes.length < 8_000_000, '首套资源应低于 8 MB')
  const { manifest, binary } = readGLB(bytes)
  const authoringRoot = manifest.nodes.find(node => node.name === 'lin_zhou_radio_v1')
  assert.deepEqual(authoringRoot.children.map(index => manifest.nodes[index].name).sort(), [...visibleParts].sort())
  assert.equal(authoringRoot.extras.preset.version, 2)
  assert.equal(authoringRoot.extras.controlMin, -60)
  assert.equal(authoringRoot.extras.controlMax, 60)
  assert.equal(manifest.buffers.length, 1)
  assert.equal(manifest.buffers[0].uri, undefined)
  assert.ok(manifest.images.length >= 2)
  assert.ok(manifest.images.every(image => Number.isInteger(image.bufferView) && !image.uri))
  for (const name of ['top', 'outer']) assert.ok(manifest.materials.some(material =>
    material.name === name && Number.isInteger(material.normalTexture?.index)), '针织法线材质应随 GLB 导出')
  const eyes = manifest.materials.filter(material => material.name === 'painted_eye')
  assert.equal(new Set(eyes.map(material => material.pbrMetallicRoughness.baseColorTexture.index)).size, 2,
    '左右眼应各自使用从参考取样的纹理')
  assert.ok(manifest.materials.some(material => material.name === 'hair' &&
    Number.isInteger(material.normalTexture?.index)), '发丝法线材质应随资产导出')
  const eyeMaterial = manifest.materials.findIndex(material => material.name === 'painted_eye')
  assert.notEqual(eyeMaterial, -1, '虹膜和眼睑阴影应烘焙到眼部曲面材质')
  assert.ok(Number.isInteger(manifest.materials[eyeMaterial].pbrMetallicRoughness.baseColorTexture.index))
  assert.ok(manifest.meshes.some(mesh => mesh.primitives.some(primitive =>
    primitive.material === eyeMaterial && primitive.attributes.TEXCOORD_0 !== undefined &&
    mesh.extras?.targetNames.includes('blink'))))
  assert.ok(manifest.meshes.some(mesh => mesh.primitives.some(primitive =>
    manifest.materials[primitive.material].name === 'hair' && primitive.attributes.COLOR_0 !== undefined)))

  const movedTargets = new Set()
  for (const mesh of manifest.meshes) {
    const names = mesh.extras?.targetNames
    if (!names) continue
    assert.equal(new Set(names).size, names.length)
    assert.ok(mesh.weights.every(value => value === 0))
    for (const primitive of mesh.primitives) {
      assert.equal(primitive.targets.length, names.length)
      for (const [index, target] of primitive.targets.entries()) {
        const accessor = manifest.accessors[target.POSITION]
        const view = manifest.bufferViews[accessor.bufferView]
        assert.equal(accessor.count, manifest.accessors[primitive.attributes.POSITION].count)
        assert.equal(accessor.componentType, 5126)
        assert.equal(accessor.type, 'VEC3')
        assert.equal(manifest.accessors[target.NORMAL].count, accessor.count)
        let maximumDelta = 0
        const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
        for (let offset = start; offset < start + accessor.count * 12; offset += 4) {
          const component = binary.readFloatLE(offset)
          assert.ok(Number.isFinite(component))
          maximumDelta = Math.max(maximumDelta, Math.abs(component))
        }
        if (maximumDelta > 0.00001) movedTargets.add(names[index])
      }
    }
  }

  assert.deepEqual([...movedTargets].sort(), [...targetNames].sort())
  for (const name of ['hair', 'top', 'outer']) {
    assert.ok(manifest.materials.some(material => material.name === name), '材质应可独立调色: ' + name)
  }
})
