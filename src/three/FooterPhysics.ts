import { Body, Box, Vec3, World, type ContactEquation } from 'cannon-es'
import { sound } from '@/audio/SoundEngine'

type Letter = { node: HTMLButtonElement; body: Body; width: number; height: number }
type Grab = {
  pointer: number
  letter: Letter
  dx: number
  dy: number
  x: number
  y: number
}

const clamp = (n: number, max: number) => Math.max(-max, Math.min(n, max))

/** The wordmark has its own world, in the XY plane, with positive Y down. */
export class FooterPhysics {
  private world = new World()
  private letters: Letter[] = []
  private grab?: Grab
  private resize: ResizeObserver
  private previous = 0
  private scale = 1
  private stopped = false
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private stage: HTMLElement) {
    this.resize = new ResizeObserver(() => this.layout(!this.reduced))
    this.resize.observe(stage)
    this.stage.addEventListener('pointerdown', this.press)
    this.stage.addEventListener('pointermove', this.move)
    this.stage.addEventListener('pointerup', this.release)
    this.stage.addEventListener('lostpointercapture', this.release)
    this.stage.addEventListener('pointercancel', this.release)
    this.stage.addEventListener('click', this.activate)
    document.fonts.ready.then(() => {
      if (!this.stopped && !this.letters.length) this.layout(!this.reduced)
    })
  }

  replay() {
    this.layout(true)
  }

  private clear() {
    this.drop()
    for (const { body } of this.letters) body.removeEventListener('collide', this.ping)
    for (const body of [...this.world.bodies]) this.world.removeBody(body)
    this.letters = []
    this.previous = 0
  }

  private layout(fall: boolean) {
    this.clear()
    delete this.stage.dataset.touched
    const w = this.stage.clientWidth
    const h = this.stage.clientHeight
    const nodes = [...this.stage.querySelectorAll<HTMLButtonElement>('[data-letter]')]
    if (!w || !h || !nodes.length) return
    this.world = new World({ gravity: new Vec3(0, 23, 0), allowSleep: true })
    this.world.defaultContactMaterial.restitution = 0.37
    this.world.defaultContactMaterial.friction = 0.43

    // Size colliders from the actual Archivo glyphs, including the narrower I.
    this.stage.style.fontSize = '100px'
    const total = nodes.reduce((sum, n) => sum + n.offsetWidth, 0)
    const gap = w * 0.009
    const fit = Math.min(
      (w * 0.935 - gap * (nodes.length - 1)) / total,
      (h * 0.62) / nodes[0].offsetHeight,
    )
    this.stage.style.fontSize = fit * 100 + 'px'
    const px = (this.scale = h / 6)
    const span = w / px
    const barrier = (x: number, y: number, halfWidth: number, halfHeight: number) => {
      this.world.addBody(
        new Body({
          mass: 0,
          position: new Vec3(x, y, 0),
          shape: new Box(new Vec3(halfWidth, halfHeight, 1)),
        }),
      )
    }
    barrier(span / 2, 7, span / 2 + 1, 1)
    barrier(span / 2, -1, span / 2 + 1, 1)
    barrier(-1, 3, 1, 4)
    barrier(span + 1, 3, 1, 4)

    const line = nodes.reduce((sum, n) => sum + n.offsetWidth, 0) + gap * (nodes.length - 1)
    let left = (w - line) / 2
    nodes.forEach((node, index) => {
      const width = node.offsetWidth
      const height = node.offsetHeight
      const body = new Body({
        mass: 0.8 + width / height,
        shape: new Box(new Vec3(width / (2 * px), height / (2 * px), 0.18)),
        position: new Vec3(
          (left + width / 2) / px,
          fall ? height / (2 * px) + 0.13 + 0.18 * Math.sin(index * 2) ** 2 : 6 - height / (2 * px),
          0,
        ),
        velocity: new Vec3(0, fall ? 5.5 * (1 - index / nodes.length) : 0, 0),
        linearFactor: new Vec3(0, 1, 0),
        angularFactor: new Vec3(0, 0, 0),
        angularDamping: 0.74,
        linearDamping: 0.12,
        sleepSpeedLimit: 0.14,
        sleepTimeLimit: 0.45,
      })
      if (!fall) body.sleep()
      body.addEventListener('collide', this.ping)
      this.world.addBody(body)
      this.letters.push({ body, node, width, height })
      left += width + gap
    })
    this.paint()
  }

  private ping = ({ contact }: { contact: ContactEquation }) => {
    sound.impact(Math.abs(contact.getImpactVelocityAlongNormal()))
  }

  // Let the word settle in order until the visitor intervenes.
  private unlock() {
    this.stage.dataset.touched = 'true'
    for (const { body } of this.letters) {
      body.linearFactor.x = 1
      body.angularFactor.z = 1
    }
  }

  private activate = (e: MouseEvent) => {
    if (e.detail) return
    const pressed = this.letters.find(({ node }) => node === e.target)
    if (!pressed) return
    this.unlock()
    pressed.body.wakeUp()
    pressed.body.velocity.y = -9
    pressed.body.angularVelocity.z = 0.6
  }

  private press = (e: PointerEvent) => {
    if (this.grab || e.button !== 0) return
    const letter = this.letters.find(({ node }) => node === e.target)
    if (!letter) return
    this.unlock()
    e.preventDefault()
    const { x, y } = letter.body.position
    this.grab = {
      pointer: e.pointerId,
      letter,
      x,
      y,
      dx: x - e.clientX / this.scale,
      dy: y - e.clientY / this.scale,
    }
    letter.node.setPointerCapture(e.pointerId)
    letter.body.wakeUp()
  }

  private move = (e: PointerEvent) => {
    const g = this.grab
    if (!g || g.pointer !== e.pointerId) return
    g.x = e.clientX / this.scale + g.dx
    g.y = e.clientY / this.scale + g.dy
  }

  private release = (e: PointerEvent) => {
    if (this.grab?.pointer === e.pointerId) this.drop()
  }

  private drop() {
    const g = this.grab
    this.grab = undefined
    if (g?.letter.node.hasPointerCapture(g.pointer)) g.letter.node.releasePointerCapture(g.pointer)
  }

  step(time: number) {
    const dt = Math.min((time - this.previous) / 1000, 0.05)
    this.previous = time
    if (this.grab) {
      const {
        x,
        y,
        letter: { body },
      } = this.grab
      body.wakeUp()
      body.velocity.x = clamp(24 * (x - body.position.x), 16)
      body.velocity.y = clamp(24 * (y - body.position.y), 13)
      body.angularVelocity.z = body.velocity.x * 0.12
    } else if (this.letters.every((l) => l.body.sleepState === Body.SLEEPING)) {
      return
    }
    this.world.step(1 / 120, dt, 6)
    this.paint()
  }

  private paint() {
    for (const { body, node, width, height } of this.letters) {
      const x = body.position.x * this.scale - width / 2
      const y = body.position.y * this.scale - height / 2
      const angle = 2 * Math.atan2(body.quaternion.z, body.quaternion.w)
      node.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + angle + 'rad)'
    }
  }

  dispose() {
    this.stopped = true
    this.resize.disconnect()
    this.stage.removeEventListener('pointerdown', this.press)
    this.stage.removeEventListener('pointermove', this.move)
    this.stage.removeEventListener('pointerup', this.release)
    this.stage.removeEventListener('pointercancel', this.release)
    this.stage.removeEventListener('lostpointercapture', this.release)
    this.stage.removeEventListener('click', this.activate)
    this.clear()
  }
}
