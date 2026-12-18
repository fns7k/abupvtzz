import { asset } from './assets'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { get, set, subscribe, type Piece } from '@/store/useAppStore'
import { SceneManager } from './SceneManager'
import { ramp } from './CameraRig'
import { sound } from '@/audio/SoundEngine'

gsap.registerPlugin(ScrollTrigger)
gsap.ticker.lagSmoothing(0)
const $ = (id: string) => document.getElementById(id)!
const root = () => document.documentElement
const varSet = (name: string, v: number) =>
  root().style.setProperty('--' + name, String(Math.round(v * 10000) / 10000))
const duration = 84
export class Visit {
  scene?: SceneManager
  private lenis?: Lenis
  private trigger: ScrollTrigger
  private progress = 0
  private anim?: gsap.core.Tween
  private unsubscribe: () => void
  private ready = false
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private paused = false
  private stopped = false
  private disposed = false
  private tour = 0
  private velocity = { wdth: 100 }
  private frames = [...$('story').children] as HTMLElement[]
  private staticView = false
  private previous = get()
  constructor(
    private canvas: HTMLCanvasElement,
    private fail: () => void,
  ) {
    history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
    if (matchMedia('(pointer:fine) and (hover:hover)').matches && !this.reduced) {
      this.lenis = new Lenis({ lerp: 0.105, wheelMultiplier: 0.9, syncTouch: false, autoRaf: false })
      this.lenis.on('scroll', ScrollTrigger.update)
    }
    this.trigger = ScrollTrigger.create({
      trigger: '#journey',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (st) => {
        if (!this.paused && !get().inspectedPiece) this.apply(st.progress, st.getVelocity())
      },
      onRefresh: (st) => this.apply(st.progress, 0),
    })
    this.unsubscribe = subscribe(this.sync)
    this.apply(0, 0)
    this.lock()
    gsap.ticker.add(this.tick)
    window.addEventListener('keydown', this.keys)
    window.addEventListener('wheel', this.interrupt, { passive: true, capture: true })
    window.addEventListener('touchstart', this.interrupt, { passive: true, capture: true })
    window.addEventListener('pointerdown', this.interrupt, true)
    this.init()
  }
  private async init() {
    try {
      this.scene = new SceneManager(this.canvas, this.inspect)
      await this.scene.start()
    } catch (error) {
      if (this.disposed) return
      console.warn('Visita em imagens', error)
      this.scene?.dispose()
      this.scene = undefined
      this.canvas.hidden = true
      this.staticView = true
      this.fail()
      set({ loadingProgress: 100 })
    }
    if (this.disposed) return
    this.ready = true
    this.lock()
    this.apply(this.progress, 0)
  }
  private lock() {
    const freeze = !this.ready || this.paused || !!get().inspectedPiece
    if (this.stopped === freeze) return
    this.stopped = freeze
    root().classList.toggle('locked', freeze)
    if (freeze) this.lenis?.stop()
    else this.lenis?.start()
  }
  private sync = () => {
    const s = get(),
      last = this.previous
    this.previous = s
    if (s.autoTour !== last.autoTour) {
      this.anim?.kill()
      if (s.autoTour) this.tour = this.progress > 0.995 ? -0.01 : this.progress * duration
      else $('loopVeil').style.opacity = '0'
    }
    if (last.inspectedPiece !== s.inspectedPiece) this.lock()
  }
  modal(open: boolean) {
    this.paused = open
    this.lock()
  }
  inspect = (id: Piece | null) => {
    if (this.staticView || this.paused || !this.ready) return
    this.anim?.kill()
    if (id) sound.enter()
    set({
      inspectedPiece: id,
      autoTour: false,
      moldView: false,
      ...(!id ? { lightPreset: 'golden' } : {}),
    })
  }
  private apply(p: number, velocity: number) {
    this.progress = p
    const chapter = p < 0.22 ? 1 : p < 0.5 ? 2 : p < 0.78 ? 3 : 4
    set({ activeChapter: chapter })
    varSet('progress', p)
    varSet('intro', 1 - ramp(0.001, 0.038, p))
    $('intro').inert = p > 0.029
    const times = [0.095, 0.124, 0.155, 0.183]
    this.frames.forEach((child, i) => {
      const t = times[i]
      const alpha = ramp(t - 0.017, t - 0.006, p) - ramp(t + 0.006, t + 0.015, p)
      child.style.opacity = String(alpha)
      child.style.visibility = alpha > 0.001 ? 'visible' : 'hidden'
    })
    varSet(
      'chapter',
      ramp(0.256, 0.299, p) - ramp(0.44, 0.49, p) + ramp(0.554, 0.595, p) - ramp(0.735, 0.778, p),
    )
    varSet('manifesto', ramp(0.765, 0.81, p))
    $('manifesto').inert = p < 0.8 || p > 0.91
    varSet('end', ramp(0.89, 0.94, p))
    if (p >= 0.77) {
      this.velocity.wdth = 100 + Math.max(-22, Math.min(24, velocity * 0.007))
      gsap.to(this.velocity, {
        wdth: 100,
        ease: 'power3.out',
        overwrite: true,
        duration: 0.8,
        onUpdate: () => varSet('stretch', this.velocity.wdth),
      })
    }
    this.scene?.seek(p)
    if (this.staticView) {
      const key = p < 0.056 ? 'portal' : p < 0.22 ? 'corredor' : p < 0.5 ? 'folhas' : 'zafira'
      const poster = document.querySelector('.poster') as HTMLElement
      poster.classList.toggle('flatProduct', p >= 0.22)
      poster.style.backgroundImage = 'url(' + asset('/images/' + key + '.webp') + ')'
    }
  }
  private moveTo = (p: number) => {
    const y = p * ScrollTrigger.maxScroll(window)
    if (this.lenis) this.lenis.scrollTo(y, { immediate: true })
    else window.scrollTo(0, y)
    ScrollTrigger.update()
  }
  travel(p: number) {
    if (!this.ready || this.stopped) return
    set({ autoTour: false })
    this.anim?.kill()
    const current = { p: this.progress }
    this.anim = gsap.to(current, {
      p,
      duration: this.reduced ? 0 : Math.min(2.18, 0.9 + 2.1 * Math.abs(p - current.p)),
      ease: 'power2.inOut',
      onUpdate: () => this.moveTo(current.p),
    })
  }
  private interrupt = (e: Event) => {
    if ((e.target as Element)?.closest('.actions') && e.type !== 'wheel') return
    if (get().autoTour) set({ autoTour: false })
    this.anim?.kill()
  }
  private keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && get().inspectedPiece) this.inspect(null)
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp', ' '].includes(e.key))
      this.interrupt(e)
  }
  private tick = (time: number, delta: number) => {
    this.lenis?.raf(time * 1000)
    if (!this.stopped && get().autoTour) {
      this.tour += Math.min(delta, 100) / 1000
      const t = this.tour
      const veil = ramp(duration + 3, duration + 4, t) - ramp(duration + 4.25, duration + 5.25, t)
      $('loopVeil').style.opacity = String(veil)
      if (t > duration + 6) this.tour = 0
      this.moveTo(t >= duration + 4 ? 0 : Math.max(0, Math.min(1, t / duration)))
    }
    this.scene?.draw()
  }
  dispose() {
    this.disposed = true
    this.unsubscribe()
    gsap.ticker.remove(this.tick)
    gsap.killTweensOf(this.velocity)
    this.anim?.kill()
    this.trigger.kill()
    this.lenis?.destroy()
    window.removeEventListener('keydown', this.keys)
    window.removeEventListener('wheel', this.interrupt, true)
    window.removeEventListener('touchstart', this.interrupt, true)
    window.removeEventListener('pointerdown', this.interrupt, true)
    root().classList.remove('locked')
    this.scene?.dispose()
    sound.dispose()
  }
}
