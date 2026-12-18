/** All sound, including the room impulse, is generated here after a user gesture. */
export class SoundEngine {
  private ctx?: AudioContext
  private master?: GainNode
  private reverb?: ConvolverNode
  private breeze?: AudioBufferSourceNode
  private enabled = false
  private lastImpact = -1
  private lastHover = -1

  private createGraph() {
    const ctx = new AudioContext()
    this.ctx = ctx
    const master = ctx.createGain()
    this.master = master
    master.gain.value = 0
    master.connect(ctx.destination)

    const reverb = ctx.createConvolver()
    this.reverb = reverb
    const ir = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.15), ctx.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const data = ir.getChannelData(channel)
      for (let i = 0; i < data.length; i++) {
        data[i] = (2 * Math.random() - 1) * Math.pow(1 - i / data.length, 4)
      }
    }
    reverb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.27
    reverb.connect(wet).connect(master)

    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() - 0.5) * (0.04 + 0.012 * Math.sin((2 * Math.PI * i) / samples.length))
    }
    const air = ctx.createBufferSource()
    air.buffer = noise
    air.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 370
    air.connect(filter).connect(master)
    air.start()
    this.breeze = air
  }

  enable(enabled: boolean) {
    if (enabled && !this.ctx && typeof AudioContext !== 'undefined') {
      try {
        this.createGraph()
      } catch {
        this.dispose()
        return
      }
    }
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    this.enabled = enabled
    if (enabled && ctx.state !== 'running') void ctx.resume().catch(() => {})
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setTargetAtTime(enabled ? 0.66 : 0, ctx.currentTime, 0.012)
  }

  private ring(hz: number, amplitude: number, seconds: number, cents = 0, dry = false) {
    const ctx = this.ctx
    if (!this.enabled || !ctx || !this.master) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const envelope = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = hz * 1.36
    osc.type = 'sine'
    osc.frequency.value = hz
    osc.detune.value = cents
    envelope.gain.setValueAtTime(0, now)
    envelope.gain.linearRampToValueAtTime(amplitude, now + 0.003)
    envelope.gain.exponentialRampToValueAtTime(0.00001, now + seconds)
    osc.connect(filter).connect(envelope).connect(this.master)
    if (this.reverb && !dry) envelope.connect(this.reverb)
    osc.onended = () => {
      osc.disconnect()
      filter.disconnect()
      envelope.disconnect()
    }
    osc.start(now)
    osc.stop(now + seconds)
  }

  hover() {
    if (!this.enabled || !this.ctx || this.ctx.currentTime - this.lastHover < 0.12) return
    this.lastHover = this.ctx.currentTime
    this.ring(1800 + Math.random() * 600, 0.047, 0.04, 0, true)
  }

  enter() {
    this.ring(783.99, 0.079, 0.85, -4)
    this.ring(1174.66, 0.052, 0.65, 6)
  }

  /** Impact velocity normal to the contact, in metres per second. */
  impact(speed: number) {
    if (!this.enabled || !this.ctx || speed < 2 || this.ctx.currentTime - this.lastImpact < 0.06) return
    this.lastImpact = this.ctx.currentTime
    const strength = Math.min(1, (speed - 2) / 10)
    this.ring(920 + 950 * strength, 0.013 + 0.055 * strength, 0.14 + 0.18 * strength)
  }

  dispose() {
    this.enabled = false
    this.breeze?.stop()
    this.breeze?.disconnect()
    this.master?.disconnect()
    this.reverb?.disconnect()
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {})
    this.ctx = this.master = this.reverb = this.breeze = undefined
    this.lastImpact = this.lastHover = -1
  }
}

export const sound = new SoundEngine()
