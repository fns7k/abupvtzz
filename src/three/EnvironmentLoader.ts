import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { ramp } from './CameraRig'
import { textureKeys } from './ProductFactory'
import { asset } from './assets'

const manifest = JSON.parse(process.env.NEXT_PUBLIC_MODELS || '{}') as Record<string, string | null>
const names = ['portal', 'galeria']
export type Assets = { models: Record<string, T.Group | null>; textures: Record<string, T.Texture> }
export class EnvironmentLoader {
  private draco = new DRACOLoader().setDecoderPath(asset('/draco/')).setWorkerLimit(2)
  private ktx = new KTX2Loader().setTranscoderPath(asset('/basis/')).setWorkerLimit(1)
  private gltf = new GLTFLoader()
  constructor(renderer: T.WebGLRenderer) {
    this.gltf.setDRACOLoader(this.draco).setKTX2Loader(this.ktx.detectSupport(renderer))
  }
  async load(report: (progress: number) => void): Promise<Assets> {
    const progress: Record<string, number> = {}
    const count = Object.values(manifest).filter(Boolean).length + names.length + textureKeys.length
    const notify = (name: string, p: number) => {
      progress[name] = p
      report(Math.round((Object.values(progress).reduce((a, b) => a + b, 0) * 94) / count))
    }
    const models: Assets['models'] = {},
      textures: Assets['textures'] = {}
    const loader = new T.TextureLoader()
    await Promise.all([
      ...names.map(async (key) => {
        const tex = await loader.loadAsync(asset('/images/' + key + '.webp'))
        tex.colorSpace = T.SRGBColorSpace
        tex.anisotropy = 4
        textures[key] = tex
        notify('tex' + key, 1)
      }),
      ...textureKeys.map(async (key) => {
        const tex = await loader.loadAsync(asset('/textures/' + key + '.png'))
        tex.flipY = false
        tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping
        tex.colorSpace = T.NoColorSpace
        tex.anisotropy = 4
        textures[key] = tex
        notify('map' + key, 1)
      }),
      ...Object.entries(manifest).map(async ([id, path]) => {
        if (!path) return
        try {
          const loaded = await this.gltf.loadAsync(asset('/models/' + path), (e) => {
            if (e.total) notify(id, (e.loaded / e.total) * 0.86)
          })
          models[id] = loaded.scene
        } catch (e) {
          console.warn('Não foi possível carregar ' + path, e)
          models[id] = null
        }
        notify(id, 1)
      }),
    ])
    return { models, textures }
  }
  dispose() {
    this.draco.dispose()
    this.ktx.dispose()
  }
}

export function release(object: T.Object3D, keep?: T.Texture) {
  const materials = new Set<T.Material>()
  object.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
    }
  })
  for (const m of materials) {
    for (const v of Object.values(m)) if (v instanceof T.Texture && v !== keep) v.dispose()
    m.dispose()
  }
}
function projected(
  tex: T.Texture,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  h: number,
) {
  const geo = new T.PlaneGeometry(w, h)
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < 4; i++)
    uv.setXY(i, T.MathUtils.lerp(x0, x1, uv.getX(i)), 1 - T.MathUtils.lerp(y1, y0, uv.getY(i)))
  return new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, toneMapped: false }))
}

function architecturalFallback(room: boolean) {
  const group = new T.Group()
  function block(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    const box = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: c }))
    box.position.set(x, y, z)
    group.add(box)
  }
  const z = room ? -13.25 : -5,
    w = room ? 7 : 4,
    d = room ? 6.5 : 10
  block(0, -0.052, z, w, 0.1, d, '#dac1a2')
  block(0, 3.85, z, w, 0.1, d, '#72472a')
  for (const side of [-1, 1]) block(side * (w / 2 + 0.05), 1.9, z, 0.1, 3.8, d, '#e0c5a8')
  for (let i = -w / 2; i < w / 2; i += 0.13) block(i, 3.76, z, 0.095, 0.08, d, '#a97750')
  if (room) {
    block(0, 1.9, -16.55, w, 3.8, 0.1, '#a67b56')
    block(0, 0.74, -12, 1.9, 0.08, 1, '#c9ae8c')
    block(2.1, 0.79, -15.9, 1.95, 0.14, 0.6, '#d2bfa7')
    for (const s of [-1, 1]) {
      block(s * 0.65, 0.35, -12, 0.08, 0.7, 0.6, '#93633f')
      block(2.1 + s * 0.7, 0.38, -15.9, 0.12, 0.76, 0.55, '#82552c')
    }
  }
  return group
}

export class Architecture {
  readonly world = new T.Scene()
  private facade = new T.Group()
  private left!: T.Mesh
  private right!: T.Mesh
  private gallery = new T.Group()
  private room = new T.Group()
  private colors = new Map<T.Color, T.Color>()
  private tint = new T.Color()
  constructor({ models, textures }: Assets) {
    this.world.background = new T.Color('#b7aa94')
    this.gallery = models.galeria || architecturalFallback(false)
    this.room = models.sala || architecturalFallback(true)
    this.world.add(this.gallery, this.room, this.facade)
    this.world.traverse((o) => {
      if (o instanceof T.Mesh) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          m.toneMapped = false
          if (m.color) this.colors.set(m.color, m.color.clone())
          if (m.map) m.map.anisotropy = 4
        }
      }
    })
    for (let i = 0; i < 4; i++) {
      const x = i % 2,
        y = Math.floor(i / 2)
      const panel = projected(
        textures.galeria,
        x * 0.5 + 0.003,
        y * 0.5 + 0.003,
        (x + 1) * 0.5 - 0.003,
        (y + 1) * 0.5 - 0.003,
        1.45,
        1.92,
      )
      panel.position.set(x ? 1.878 : -1.878, 1.76, y ? -7 : -3)
      panel.rotation.y = x ? -Math.PI / 2 : Math.PI / 2
      this.gallery.add(panel)
    }
    // Camera-matched projection on the sliding leaves, lintel, sill and walls.
    const part = (x0: number, y0: number, x1: number, y1: number, z: number, name: string) => {
      const mesh = projected(
        textures.portal,
        x0 / 1672,
        y0 / 941,
        x1 / 1672,
        y1 / 941,
        (x1 - x0) * 0.005,
        (y1 - y0) * 0.005,
      )
      mesh.position.set(((x0 + x1) / 2 - 836) * 0.005, 1.56 + (470.5 - (y0 + y1) / 2) * 0.005, z)
      mesh.name = name
      this.facade.add(mesh)
      return mesh
    }
    for (const sign of [-1, 1]) {
      const jamb = new T.Mesh(
        new T.BoxGeometry(3, 3.8, 0.035),
        new T.MeshBasicMaterial({ color: '#57351f', toneMapped: false }),
      )
      jamb.position.set(3.5 * sign, 1.9, -0.02)
      this.gallery.add(jamb)
    }
    this.left = part(377, 57, 839, 786, 0, 'DOOR_Left')
    this.right = part(839, 57, 1304, 786, 0, 'DOOR_Right')
    part(0, 0, 378, 941, 0.006, 'Parede_E')
    part(1303, 0, 1672, 941, 0.006, 'Parede_D')
    part(376, 0, 1305, 58, 0.005, 'Forro')
    part(376, 785, 1305, 941, 0.005, 'Soleira')
  }
  update(p: number, focus: number, studio: number, night: number) {
    const dx = ramp(0.006, 0.057, p) * 2.36
    this.left.position.x = -1.14 - dx
    this.right.position.x = 1.1775 + dx
    const aspect = innerWidth / innerHeight
    this.facade.scale.x = Math.max(0.41, Math.min(0.635, aspect * 0.84), (aspect / 1.77) * 1.004)
    this.facade.visible = p < 0.075
    this.facade.position.z = 0.023
    this.gallery.visible = p < 0.26
    // Only modulate the baked surfaces during inspection. No screen-space
    // background layer: the table, chairs and wall remain in the camera frustum.
    this.tint
      .setRGB(1 - 0.15 * studio - 0.93 * night, 1 - 0.79 * night, 1 + 0.25 * studio - 0.73 * night)
      .multiplyScalar(1 - 0.18 * focus)
    for (const [color, original] of this.colors) color.copy(original).multiply(this.tint)
  }
  dispose() {
    release(this.world)
  }
}
