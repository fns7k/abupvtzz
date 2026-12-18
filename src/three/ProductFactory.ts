import * as T from 'three'
import { products } from '@/data/products'
import type { Piece } from '@/store/useAppStore'
import { origins } from './CameraRig'
import type { Assets } from './EnvironmentLoader'
import { createRecycledGlassMaterial } from './shaders/recycledGlass.glsl'
import { createCausticsMaterial } from './shaders/caustics.glsl'

export const pieces: Piece[] = ['folhas', 'zafira']
export const textureKeys = pieces.flatMap((id) => [
  id + '_normal',
  id + '_roughness',
  id + '_thickness',
  id + '_ao',
  'caustics_' + id,
])

// Both Draco exports use metres, Y up and a base at Y=0. Preserve every vertex,
// UV, index and the four-channel surface classification in the supplied files.
export function mountPiece(id: Piece, { models, textures }: Assets, world: T.Scene, envMap: T.Texture) {
  const group = models[id]
  const mesh = group?.getObjectByName(products[id].id)
  if (!group || !(mesh instanceof T.Mesh)) throw Error('Malha ausente: ' + products[id].id)
  const geom = mesh.geometry
  const attrs = geom.getAttribute('color')
  if (!attrs || attrs.itemSize !== 4 || !geom.getAttribute('uv'))
    throw Error('Atributos incompletos: ' + id)
  geom.setAttribute('aSurfaceAttr', attrs)
  geom.deleteAttribute('color')
  geom.computeBoundingSphere()
  geom.computeBoundingBox()
  const glass = createRecycledGlassMaterial({
    pieceType: id,
    reliefNormalMap: textures[id + '_normal'],
    reliefRoughnessMap: textures[id + '_roughness'],
    thicknessMap: textures[id + '_thickness'],
    aoMap: textures[id + '_ao'],
    envMap,
  })
  for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.dispose()
  mesh.material = glass.material
  mesh.userData.productId = id
  mesh.renderOrder = 8
  group.name = 'GROUP_' + products[id].id
  group.position.copy(origins[id])
  group.rotation.y = id === 'folhas' ? 0.26 : -0.52
  const rest = group.quaternion.clone()
  const pivot = geom.boundingBox.getCenter(new T.Vector3()) as T.Vector3
  const side = id === 'folhas' ? 0.56 : 0.48
  const caustics = createCausticsMaterial(textures['caustics_' + id])
  const plane = new T.Mesh(new T.PlaneGeometry(side, side).rotateX(-Math.PI / 2), caustics.material)
  plane.name = 'CAUSTIC_Plane_' + products[id].title
  plane.position.copy(origins[id])
  plane.position.y += 0.0008
  plane.quaternion.copy(rest)
  plane.renderOrder = 5
  world.add(group, plane)
  return { group, mesh, glass, rest, pivot, plane, caustics }
}
