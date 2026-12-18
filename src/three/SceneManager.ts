import { roomCapture, presetCapture } from './GlassReflections'
import * as T from 'three'
import { gsap } from 'gsap'
import { sound } from '@/audio/SoundEngine'
import { get, set, subscribe, type Piece } from '@/store/useAppStore'
import { CameraRig, origins, ramp, lift } from './CameraRig'
import { Architecture, EnvironmentLoader, release, type Assets } from './EnvironmentLoader'
import { mountPiece, pieces as ids } from './ProductFactory'

const lightDirections = {
  golden: new T.Vector3(-0.78, 0.52, 0.34).normalize(),
  studio: new T.Vector3(-0.35, 0.88, 0.32).normalize(),
  night: new T.Vector3(-0.62, 0.64, -0.45).normalize(),
}
const palette = (a: string, b: string, c: string) => [a, b, c].map((v) => new T.Color(v))
const key = palette('#ffe3bd', '#ffffff', '#ffe0b8')
const fill = palette('#e8f0ec', '#edf3f2', '#698f85')
const rim = palette('#ffca84', '#f2f7f6', '#9dd6c6')
const rays = palette('#fff6e4', '#ffffff', '#ffe8c2')

export class SceneManager {
  private renderer: T.WebGLRenderer
  private rig: CameraRig
  private env: EnvironmentLoader
  private art?: Architecture
  private assets?: Assets
  private items = {} as Record<Piece, ReturnType<typeof mountPiece>>
  private reflections = {} as Record<Piece | 'studio' | 'night', T.WebGLRenderTarget>
  private sun = new T.DirectionalLight('#ffdfb0', 3.45)
  private fill = new T.PointLight('#eef5f3', 0, 4.5, 1.5)
  private rim = new T.PointLight('#ffe0b5', 0, 4.5, 1.5)
  private v = new T.Vector3()
  private cast = new T.Raycaster()
  private mouse = new T.Vector2(-2, -2)
  private anchor = new T.Vector3()
  private dirty = true
  private closed = false
  private state = get()
  private p = 0
  private hovered: Piece | null = null
  private selected: Piece | null = null
  private drag?: T.Vector2
  private fx = { studio: 0, night: 0, mold: 0, hover: 0 }
  private light = lightDirections.golden.clone()
  private rotatedLight = new T.Vector3()
  private azimuth = 0
  rotateLight(degrees: number) {
    this.azimuth = T.MathUtils.degToRad(degrees)
    this.changed()
  }
  private spot = document.getElementById('spot')!
  private magnet = document.getElementById('magnet')!
  private unsubscribe: () => void
  private changed = () => {
    this.dirty = true
  }
  constructor(
    private canvas: HTMLCanvasElement,
    private inspect: (id: Piece) => void,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.06
    this.env = new EnvironmentLoader(this.renderer)
    this.rig = new CameraRig(canvas, this.changed)
    this.unsubscribe = subscribe(this.sync)
    this.resize()
    window.addEventListener('resize', this.resize)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerleave', this.leave)
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('webglcontextrestored', this.resize)
  }
  async start() {
    const assets = await this.env.load((loadingProgress) => {
      if (!this.closed) set({ loadingProgress })
    })
    if (this.closed) {
      Object.values(assets.textures).forEach((t) => t.dispose())
      Object.values(assets.models).forEach((g) => {
        if (g) release(g)
      })
      return
    }
    this.assets = assets
    this.art = new Architecture(assets)
    const world = this.art.world
    this.art.update(0.23, 0, 0, 0)
    // Capture each real surrounding once, before mounting either product.
    this.captureRoom()
    world.add(
      this.sun,
      this.sun.target,
      this.fill,
      this.rim,
      new T.HemisphereLight('#fff3df', '#7d6c57', 0.88),
    )
    ids.forEach((id) => {
      this.items[id] = mountPiece(id, assets, world, this.reflections[id].texture)
    })
    this.sync()
    this.seek(this.p)
    this.draw()
    set({ loadingProgress: 100 })
  }
  private sync = () => {
    const prev = this.state
    const state = (this.state = get())
    if (prev.quality !== state.quality) this.resize()
    if (prev.inspectedPiece !== state.inspectedPiece) {
      this.leave()
      const id = state.inspectedPiece
      if (!id) this.rotateLight(0)
      if (id) {
        if (this.selected && this.selected !== id) {
          // Keep the same relative orbit during the cut between the two objects.
          const delta = origins[id].clone().sub(origins[this.selected])
          this.rig.translate(delta)
        }
        this.selected = id
      } else if (this.selected) {
        const home = this.p < 0.487 ? 'folhas' : 'zafira'
        if (this.selected !== home) {
          this.rig.translate(origins[home].clone().sub(origins[this.selected]))
          this.selected = home
        }
      }
      this.rig.transition(id, () => {
        this.selected = id
        this.changed()
      })
    }
    if (state.lightPreset !== prev.lightPreset || state.moldView !== prev.moldView) {
      const light = state.lightPreset
      gsap.to(this.fx, {
        night: +(light === 'night'),
        studio: +(light === 'studio'),
        mold: +state.moldView,
        duration: 0.58,
        overwrite: 'auto',
        onUpdate: this.changed,
      })
      const { x, y, z } = lightDirections[light]
      gsap.to(this.light, { x, y, z, duration: 0.58, overwrite: true, onUpdate: this.changed })
    }
  }
  private resize = () => {
    const high = get().quality === 'alta'
    this.renderer.setPixelRatio(
      high ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 0.85),
    )
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.renderer.transmissionResolutionScale = high ? 1 : 0.6
    this.rig.resize()
    this.changed()
  }
  seek(p: number) {
    if (this.p !== p && this.hovered) this.leave()
    this.p = p
    this.rig.seek(p)
    if (p >= 0.78) this.spot.style.visibility = 'hidden'
  }
  zoom(amount: number) {
    this.rig.zoom(amount)
  }
  private idAtView(): Piece | null {
    if (this.selected) return this.selected
    if (this.p >= 0.212 && this.p < 0.487) return 'folhas'
    if (this.p >= 0.487 && this.p < 0.79) return 'zafira'
    return null
  }
  private hit(e: PointerEvent) {
    const id = this.idAtView()
    if (!id || !this.items[id] || this.selected || this.state.activeChapter === 4) return null
    this.mouse.set((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight)
    this.cast.setFromCamera(this.mouse, this.rig.camera)
    const item = this.items[id]
    return this.cast.intersectObject(item.mesh, false).length ? id : null
  }
  private move = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || this.selected) return
    const id = this.hit(e)
    if (!id) {
      this.leave()
      return
    }
    if (!this.hovered) {
      this.hovered = id
      sound.hover()
      gsap.to(this.fx, { hover: 1, duration: 0.23, onUpdate: this.changed, overwrite: 'auto' })
      this.canvas.style.cursor = 'none'
      this.magnet.style.visibility = 'visible'
      this.magnet.style.opacity = '1'
    }
    this.magnet.style.left = e.clientX + 'px'
    this.magnet.style.top = e.clientY + 'px'
  }
  private leave = () => {
    if (!this.hovered) return
    this.hovered = null
    this.canvas.style.cursor = ''
    this.magnet.style.visibility = 'hidden'
    this.magnet.style.opacity = '0'
    gsap.to(this.fx, { hover: 0, duration: 0.27, onUpdate: this.changed, overwrite: 'auto' })
  }
  private down = (e: PointerEvent) => {
    this.drag = new T.Vector2(e.clientX, e.clientY)
  }
  private up = (e: PointerEvent) => {
    if (!this.drag || this.drag.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 7) return
    const id = this.hit(e)
    if (id) this.inspect(id)
  }
  private hotspot(id: Piece | null) {
    const p = this.p
    const opacity =
      ramp(0.273, 0.314, p) - ramp(0.422, 0.458, p) + ramp(0.564, 0.598, p) - ramp(0.741, 0.778, p)
    const s = this.spot.style
    s.visibility = opacity > 0.1 && id && !this.selected ? 'visible' : 'hidden'
    if (!id || this.selected || opacity <= 0.1) return
    const narrow = innerWidth < 760
    this.anchor.set(
      narrow ? 0 : id === 'folhas' ? 0.115 : 0.105,
      id === 'folhas' ? 0.124 : 0.138,
      -0.056,
    )
    this.anchor.add(origins[id]).project(this.rig.camera)
    const x = T.MathUtils.clamp(
      (this.anchor.x + 1) * 0.5 * innerWidth - (narrow ? this.spot.offsetWidth / 2 : 23),
      14,
      innerWidth - this.spot.offsetWidth - 14,
    )
    const y = Math.max(
      narrow && innerHeight > 520 ? 138 : innerHeight > 520 ? 96 : 66,
      (-this.anchor.y + 1) * 0.5 * innerHeight - (narrow ? 97 : id === 'folhas' ? 87 : 43),
    )
    s.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    s.opacity = String(opacity)
  }
  private captureRoom() {
    if (!this.art) return
    const gen = new T.PMREMGenerator(this.renderer)
    try {
      for (const id of ids) this.reflections[id] = roomCapture(gen, this.art.world, id)
      for (const mode of ['studio', 'night'] as const) this.reflections[mode] = presetCapture(gen, mode)
    } finally {
      gen.dispose()
    }
  }
  private mix(target: T.Color, colors: T.Color[]) {
    return target.copy(colors[0]).lerp(colors[1], this.fx.studio).lerp(colors[2], this.fx.night)
  }
  draw() {
    if (!this.art || !this.assets || this.closed || document.hidden) return
    this.rig.update()
    if (!this.dirty || this.p > 0.812) return
    this.dirty = false
    const id = this.idAtView(),
      focus = this.rig.focus
    const { night, studio, hover, mold } = this.fx
    document.documentElement.style.setProperty('--focus', String(focus))
    this.art.update(this.p, focus, studio, night)
    this.hotspot(id)
    this.rotatedLight.copy(this.light).normalize().applyAxisAngle(T.Object3D.DEFAULT_UP, this.azimuth)
    this.renderer.toneMappingExposure = 1.06 + 0.06 * studio
    this.mix(this.sun.color, key)
    this.sun.position.copy(this.rotatedLight).multiplyScalar(2.4)
    this.sun.intensity = T.MathUtils.lerp(3.45, 2.9 - 0.3 * studio + 0.4 * night, focus)
    this.mix(this.fill.color, fill)
    this.mix(this.rim.color, rim)
    const o = origins[id || 'folhas']
    this.fill.position.set(o.x + 0.85, o.y + 0.75, o.z + 0.9)
    this.rim.position.set(o.x - 0.85, o.y - 0.05, o.z - 0.95)
    this.fill.intensity = 2.2 * focus * (0.95 + 0.5 * studio - 0.2 * night)
    this.rim.intensity = 2.2 * focus * (1.35 - 0.2 * studio + 0.75 * night)
    const time = performance.now() * 0.001
    for (const k of ids) {
      const { group, glass, rest, pivot, plane, caustics } = this.items[k]
      // From the dining room the console remains visible in the distance.
      group.visible = plane.visible = this.p > 0.055 || this.selected !== null
      const active = this.selected === k
      const amount = active ? focus : 0
      group.quaternion.copy(rest)
      group.position.copy(origins[k])
      if (active) {
        group.quaternion.premultiply(this.rig.turn)
        group.position.add(this.v.copy(pivot).applyQuaternion(rest))
        group.position.sub(this.v.copy(pivot).applyQuaternion(group.quaternion))
        group.position.y += lift[k] * amount
      }
      const u = glass.uniforms
      group.updateMatrix()
      u.uBasis.value.setFromMatrix4(group.matrix)
      u.uMoldView.value = active ? mold : 0
      u.uHoverGlow.value = k === id ? hover : 0
      u.uTime.value = time
      u.uLightDir.value.copy(this.rotatedLight)
      u.uLightColor.value.copy(this.sun.color)
      glass.material.transmission = 0.92 * (1 - u.uMoldView.value)
      glass.material.clearcoat = 1 - 0.92 * u.uMoldView.value
      glass.material.envMap =
        this.reflections[studio > 0.5 ? 'studio' : night > 0.5 ? 'night' : k].texture
      glass.material.envMapIntensity = 1.45 + 0.1 * studio + 0.3 * night
      const c = caustics.uniforms
      c.uTime.value = time
      c.uLightDir.value.copy(this.rotatedLight).applyAxisAngle(T.Object3D.DEFAULT_UP, -plane.rotation.y)
      this.mix(c.uCausticColor.value, rays)
      c.uIntensity.value = 0.98 - 0.26 * studio - 0.13 * night
      c.uFade.value = 1 - amount
    }
    this.renderer.render(this.art.world, this.rig.camera)
  }
  dispose() {
    this.closed = true
    this.unsubscribe()
    window.removeEventListener('resize', this.resize)
    this.canvas.removeEventListener('pointermove', this.move)
    this.canvas.removeEventListener('pointerleave', this.leave)
    this.canvas.removeEventListener('pointerdown', this.down)
    this.canvas.removeEventListener('pointerup', this.up)
    this.canvas.removeEventListener('webglcontextrestored', this.resize)
    gsap.killTweensOf([this.fx, this.light])
    this.rig.dispose()
    this.env.dispose()
    this.art?.dispose()
    for (const rt of Object.values(this.reflections)) rt.dispose()
    if (this.assets) Object.values(this.assets.textures).forEach((t) => t.dispose())
    this.renderer.dispose()
  }
}
