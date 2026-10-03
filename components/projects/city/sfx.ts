/**
 * Tiny WebAudio synthesiser for the city: no audio files, everything is
 * generated. Muted by default; `enable()` must run inside a user gesture.
 */
export class CitySfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private ambient: { src: AudioBufferSourceNode, gain: GainNode } | null = null
  private siren: { osc: OscillatorNode, lfo: OscillatorNode, gain: GainNode } | null = null
  enabled = false

  enable() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      this.ctx = new Ctor()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.5
      this.master.connect(this.ctx.destination)
    }
    void this.ctx.resume()
    this.enabled = true
    this.startAmbient()
  }

  disable() {
    this.enabled = false
    this.stopAmbient()
    this.sirenOff()
  }

  dispose() {
    this.disable()
    void this.ctx?.close()
    this.ctx = null
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, delay = 0, slideTo?: number) {
    if (!this.enabled || !this.ctx || !this.master) return
    const t0 = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(g).connect(this.master)
    osc.start(t0)
    osc.stop(t0 + dur + 0.05)
  }

  private noiseBuffer(seconds: number) {
    const ctx = this.ctx!
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
    const data = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      // brown-ish noise: soft city rumble
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      data[i] = last * 3.2
    }
    return buf
  }

  private startAmbient() {
    if (!this.ctx || !this.master || this.ambient) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer(4)
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 420
    const gain = this.ctx.createGain()
    gain.gain.value = 0.08
    src.connect(filter).connect(gain).connect(this.master)
    src.start()
    this.ambient = { src, gain }
  }

  private stopAmbient() {
    this.ambient?.src.stop()
    this.ambient = null
  }

  click() {
    this.tone(880, 0.08, 'triangle', 0.15)
    this.tone(1320, 0.1, 'triangle', 0.1, 0.05)
  }

  whoosh() {
    this.tone(220, 0.5, 'sine', 0.08, 0, 660)
  }

  doorbell() {
    this.tone(659, 0.5, 'sine', 0.2)
    this.tone(523, 0.7, 'sine', 0.2, 0.35)
  }

  horn() {
    this.tone(311, 0.35, 'sawtooth', 0.06)
    this.tone(370, 0.35, 'sawtooth', 0.05)
  }

  alarm() {
    for (let i = 0; i < 4; i++) this.tone(740, 0.35, 'square', 0.05, i * 0.4, 988)
  }

  caught() {
    const notes = [523, 659, 784, 1047]
    notes.forEach((n, i) => this.tone(n, 0.18, 'triangle', 0.16, i * 0.09))
  }

  coin() {
    this.tone(988, 0.08, 'square', 0.05)
    this.tone(1319, 0.2, 'square', 0.05, 0.07)
  }

  /** police two-tone wail, loops until sirenOff() */
  sirenOn() {
    if (!this.enabled || !this.ctx || !this.master || this.siren) return
    const osc = this.ctx.createOscillator()
    const lfo = this.ctx.createOscillator()
    const lfoGain = this.ctx.createGain()
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = 780
    lfo.type = 'sine'
    lfo.frequency.value = 0.55
    lfoGain.gain.value = 220
    lfo.connect(lfoGain).connect(osc.frequency)
    filter.type = 'lowpass'
    filter.frequency.value = 1800
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.05, this.ctx.currentTime + 0.3)
    osc.connect(filter).connect(gain).connect(this.master)
    osc.start()
    lfo.start()
    this.siren = { osc, lfo, gain }
  }

  sirenOff() {
    if (!this.siren || !this.ctx) {
      this.siren = null
      return
    }
    const { osc, lfo, gain } = this.siren
    const t = this.ctx.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(gain.gain.value, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4)
    osc.stop(t + 0.45)
    lfo.stop(t + 0.45)
    this.siren = null
  }

  /** handcuffs: two metallic clicks */
  cuffs() {
    this.tone(2400, 0.05, 'square', 0.06)
    this.tone(1800, 0.06, 'square', 0.05, 0.12)
    this.tone(3200, 0.04, 'triangle', 0.04, 0.2)
  }

  /** motorbike rev */
  rev() {
    this.tone(70, 0.6, 'sawtooth', 0.08, 0, 180)
    this.tone(90, 0.5, 'square', 0.03, 0.05, 220)
  }

  /** smart speaker wake chime */
  chime() {
    this.tone(784, 0.25, 'sine', 0.12)
    this.tone(1175, 0.35, 'sine', 0.1, 0.12)
  }
}
