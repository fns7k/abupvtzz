import * as T from 'three'
import { origins } from './CameraRig'
import { release } from './EnvironmentLoader'
import type { Piece } from '@/store/useAppStore'

// Specular highlights only. These luminaires are never in the visitor's view.
function panel(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: string,
  intensity: number,
) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      color: new T.Color(color).multiplyScalar(intensity),
      side: T.DoubleSide,
    }),
  )
  mesh.position.set(x, y, z)
  mesh.lookAt(0, 0, 0)
  parent.add(mesh)
}
export function roomCapture(gen: T.PMREMGenerator, world: T.Scene, id: Piece) {
  const lights = new T.Group()
  panel(lights, -0.42, 0.28, 0.04, 0.09, 0.65, '#fffbea', 9)
  panel(lights, -0.34, 0.34, -0.17, 0.035, 0.55, '#fff8ef', 6)
  panel(lights, 0.35, 0.23, -0.28, 0.05, 0.53, '#fffef8', 7)
  panel(lights, 0.04, 0.36, 0.33, 0.56, 0.025, '#edfaff', 6)
  panel(lights, 0.015, 0.31, -0.48, 0.55, 0.023, '#fff6ec', 8)
  lights.position.copy(origins[id])
  lights.position.y += 0.14
  world.add(lights)
  try {
    return gen.fromScene(world, 0, 0.01, 40, { size: 128, position: lights.position })
  } finally {
    world.remove(lights)
    release(lights)
  }
}

// Reflection presets from the supplied project. Only the glass uses these
// probes, so that switching lighting cannot replace the architecture.
export function presetCapture(gen: T.PMREMGenerator, mode: 'studio' | 'night') {
  const set = new T.Scene()
  set.background = new T.Color(mode === 'studio' ? '#dcd8d1' : '#111514')
  if (mode === 'studio') {
    panel(set, 0, 6, 0, 10, 10, '#ffffff', 2.4)
    panel(set, -7, 2.5, 2, 8, 4.5, '#f5f8f7', 2)
    panel(set, 7, 2.5, -2, 7, 4, '#fff7ed', 1.6)
    panel(set, 0, 2.5, -7, 9, 3.5, '#eef3f1', 1.2)
    panel(set, 0, -5, 0, 12, 12, '#c9c4bc', 0.85)
  } else {
    panel(set, 0, 6.5, 0, 3.2, 3.2, '#fff0d6', 3.4)
    panel(set, -6.5, 2.6, 3, 1.8, 5.2, '#ffd8a0', 2.8)
    panel(set, 6.5, 2, -3.5, 1.6, 4.5, '#9cc8bc', 1.9)
    panel(set, 0, -5, 0, 10, 10, '#1d2220', 0.5)
  }
  try {
    return gen.fromScene(set, 0.035, 0.1, 40, { size: 128 })
  } finally {
    release(set)
  }
}
