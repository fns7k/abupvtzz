import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { gsap } from 'gsap'
import type { Piece } from '@/store/useAppStore'

export const origins = {
  folhas: new T.Vector3(0, 0.78, -12),
  zafira: new T.Vector3(2.1, 0.86, -15.9),
}
export const lift = { folhas: 0.25, zafira: 0.24 }
const smooth = T.MathUtils.smoothstep
export const ramp = (a: number, b: number, p: number) => smooth(p, a, b)
export const closeup = (p: number) =>
  ramp(0.24, 0.312, p) - ramp(0.421, 0.49, p) + ramp(0.531, 0.605, p) - ramp(0.745, 0.797, p)
// Progress, xyz, point of interest, vertical field of view.
const rail = [
  [0, 0, 1.56, 4, 0, 1.56, 0, 60.9],
  [0.044, 0, 1.56, 2.8, 0, 1.56, -2, 60],
  [0.068, 0, 1.58, 0.3, 0, 1.63, -4, 58],
  [0.095, 0.25, 1.65, -1.42, -1.75, 1.68, -3, 55],
  [0.124, -0.25, 1.65, -1.94, 1.78, 1.68, -3, 55],
  [0.14, 0, 1.62, -3.9, 0, 1.67, -7, 57],
  [0.155, 0.25, 1.65, -5.47, -1.75, 1.68, -7, 55],
  [0.183, -0.25, 1.65, -6, 1.78, 1.68, -7, 55],
  [0.201, -0.34, 1.59, -7.78, 0.32, 1.42, -12, 57],
  [0.22, -0.43, 1.48, -9.38, 0.1, 1.05, -12, 52],
  [0.253, -0.38, 1.27, -10.89, 0, 0.86, -12, 44],
  [0.286, -0.16, 1.09, -11.27, 0, 0.836, -12, 39],
  [0.323, -0.024, 1.043, -11.342, 0, 0.84, -12, 37],
  [0.36, 0.116, 1.063, -11.38, 0, 0.84, -12, 36],
  [0.42, 0.25, 1.153, -11.483, 0, 0.84, -12, 36],
  [0.448, 0.41, 1.215, -11.44, 0, 0.85, -12, 40],
  [0.474, 0.87, 1.48, -11.3, 0.13, 0.94, -12.34, 50],
  [0.5, 1.19, 1.54, -11.7, 1.95, 1.04, -15.9, 52],
  [0.535, 1.44, 1.36, -13.81, 2.1, 0.96, -15.9, 47],
  [0.574, 1.758, 1.167, -15.14, 2.1, 0.927, -15.9, 39],
  [0.61, 1.99, 1.123, -15.3, 2.1, 0.925, -15.9, 35],
  [0.64, 2.132, 1.136, -15.334, 2.1, 0.925, -15.9, 35],
  [0.696, 2.213, 1.167, -15.387, 2.1, 0.925, -15.9, 35],
  [0.75, 2.29, 1.23, -15.411, 2.1, 0.925, -15.9, 35],
  [0.8, 2.36, 1.33, -15.02, 2.1, 0.93, -15.9, 42],
  [1, 2.25, 1.38, -14.8, 2.1, 0.94, -15.9, 44],
]
const curve = (n: number) =>
  new T.CatmullRomCurve3(
    rail.map((k) => new T.Vector3(k[n], k[n + 1], k[n + 2])),
    false,
    'catmullrom',
    0.41,
  )
const positions = curve(1),
  targets = curve(4)
export class CameraRig {
  readonly camera = new T.PerspectiveCamera(60.9, 1, 0.004, 50)
  private aim = new T.Vector3()
  private pos = new T.Vector3()
  private startP = new T.Vector3()
  private startT = new T.Vector3()
  private target = new T.Vector3()
  private p = 0
  // Orbit a virtual camera. Its inverse orbit rotates the mounted glass about
  // its own centre, keeping the real view above the table and inside the room.
  private orbit = this.camera.clone()
  private axis = new T.Vector3()
  readonly turn = new T.Quaternion()
  private startTurn = new T.Quaternion()
  private neutral = new T.Quaternion()
  private controls?: OrbitControls
  private tween?: gsap.core.Tween
  private fov = 0
  private width = 0
  private height = 0
  private fromOffset = new T.Vector2()
  private offset = new T.Vector2()
  private startFocus = 0
  private anim = { t: 1 }
  private id: Piece | null = null
  focus = 0
  constructor(
    private canvas: HTMLCanvasElement,
    private invalidate: () => void,
  ) {
    this.resize()
  }

  resize() {
    this.width = innerWidth
    this.height = innerHeight
    this.camera.aspect = innerWidth / innerHeight
    if (this.id && this.controls) {
      this.frameOffset(this.id)
      this.camera.fov = this.macroFov()
      this.updateView()
    } else this.seek(this.p)
  }
  private pointOnRail() {
    const i = Math.max(0, rail.findIndex((k) => k[0] >= this.p) - 1)
    const t = T.MathUtils.clamp((this.p - rail[i][0]) / (rail[i + 1][0] - rail[i][0]), 0, 1)
    const u = (i + t) / (rail.length - 1)
    positions.getPoint(u, this.pos)
    targets.getPoint(u, this.target)
    const aspect = this.width / this.height
    const h = T.MathUtils.lerp(rail[i][7], rail[i + 1][7], smooth(t, 0, 1))
    const factor = T.MathUtils.lerp(1, Math.max(1, 1.215 / aspect), closeup(this.p))
    return T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(h / 2)) * factor))
  }
  private panelSpace() {
    if (this.width <= 760 && this.height > 520) return 0
    if (this.height <= 520 && this.width <= 900) return 0.35
    const side = T.MathUtils.clamp(0.0365 * this.width, 24, 86)
    const card = T.MathUtils.clamp(0.28 * this.width, 295, 450)
    return (card + side) / this.width
  }
  private macroFov() {
    const aspect = this.width / this.height
    const reserved = this.panelSpace()
    const ratio = reserved ? 1.14 / (0.925 - reserved) : 1.25
    return T.MathUtils.radToDeg(2 * Math.atan(0.404 * Math.max(0.98, ratio / aspect)))
  }
  private frameOffset(id: Piece | null) {
    if (!id) {
      this.offset.set(0, 0)
      return
    }
    const narrow = this.width <= 760 && this.height > 520
    this.offset.set(narrow ? 0 : this.width * this.panelSpace() * 0.5, narrow ? this.height * 0.135 : 0)
  }
  private updateView() {
    const w = this.width,
      h = this.height
    this.camera.setViewOffset(w, h, this.offset.x, this.offset.y, w, h)
    this.camera.updateMatrixWorld()
    this.invalidate()
  }
  seek(p: number) {
    this.p = p
    if (this.controls) return
    let fov = this.pointOnRail()
    this.frameOffset(this.id)
    if (this.id) {
      const foil = this.id === 'folhas'
      this.pos
        .copy(origins[this.id])
        .add(foil ? new T.Vector3(0.087, 0.342, 0.397) : new T.Vector3(0.017, 0.229, 0.42))
      this.target.copy(origins[this.id])
      this.target.y += foil ? 0.057 : 0.064
      this.target.y += lift[this.id]
      this.pos.y += lift[this.id]
      fov = this.macroFov()
    }
    const t = this.anim.t
    this.turn.slerpQuaternions(this.startTurn, this.neutral, t)
    this.focus = T.MathUtils.lerp(this.startFocus, this.id ? 1 : 0, t)
    this.camera.position.lerpVectors(this.startP, this.pos, t)
    this.aim.lerpVectors(this.startT, this.target, t)
    this.offset.lerpVectors(this.fromOffset, this.offset, t)
    this.camera.fov = T.MathUtils.lerp(this.fov, fov, t)
    this.camera.lookAt(this.aim)
    this.updateView()
  }
  transition(id: Piece | null, done: () => void) {
    this.tween?.kill()
    if (this.controls) {
      this.aim.copy(this.controls.target)
      this.controls.dispose()
      this.controls = undefined
    }
    this.id = id
    this.fov = this.camera.fov
    this.startP.copy(this.camera.position)
    this.startT.copy(this.aim)
    this.fromOffset.copy(this.offset)
    this.startFocus = this.focus
    this.startTurn.copy(this.turn)
    this.anim.t = 0
    this.tween = gsap.to(this.anim, {
      t: 1,
      duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0.01 : 0.96,
      ease: 'power3.inOut',
      onUpdate: () => this.seek(this.p),
      onComplete: () => {
        if (id) {
          this.orbit.copy(this.camera)
          this.axis.subVectors(this.camera.position, this.aim).normalize()
          const c = (this.controls = new OrbitControls(this.orbit, this.canvas))
          c.enableDamping = true
          c.dampingFactor = 0.1
          c.enablePan = false
          c.rotateSpeed = 0.62
          c.minDistance = id === 'folhas' ? 0.219 : 0.19
          c.maxDistance = 1
          c.target.copy(this.aim)
          c.update()
          c.addEventListener('change', this.invalidate)
        }
        done()
      },
    })
  }
  translate(delta: T.Vector3) {
    this.camera.position.add(delta)
    this.aim.add(delta)
    this.controls?.target.add(delta)
    this.orbit.position.add(delta)
  }
  zoom(amount: number) {
    if (!this.controls) return
    const c = this.controls
    const v = this.orbit.position.sub(c.target)
    v.setLength(T.MathUtils.clamp(v.length() * amount, c.minDistance, c.maxDistance))
    this.orbit.position.add(c.target)
    c.update()
    this.invalidate()
  }
  update() {
    if (!this.controls) return
    this.controls.update()
    this.turn.copy(this.orbit.quaternion).invert().premultiply(this.camera.quaternion)
    this.camera.position.copy(this.aim).addScaledVector(this.axis, this.controls.getDistance())
    this.camera.updateMatrixWorld()
  }
  dispose() {
    this.tween?.kill()
    this.controls?.dispose()
  }
}
