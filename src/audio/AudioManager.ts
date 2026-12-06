import { combatConfig } from '../config/combat'

export interface Sound {
  from: number
  to: number
  duration: number
  volume?: number
  wave?: OscillatorType
  noise?: number
}

export class AudioManager {
  private context: AudioContext | null = null
  private noise: AudioBuffer | null = null
  private voices = new Set<AudioScheduledSourceNode>()

  constructor(
    private volume: () => number,
    private onInterrupt?: () => void,
  ) {}

  unlock() {
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.context.onstatechange = () => {
          if (String(this.context?.state) === 'interrupted')
            this.onInterrupt?.()
        }
      }
      void this.context.resume().catch(() => {})
    } catch {
      /* A sessão também funciona em dispositivos sem Web Audio. */
    }
  }

  play(sound: Sound) {
    const audio = this.context
    const volume = this.volume()
    if (!audio || volume <= 0 || audio.state !== 'running') return
    const now = audio.currentTime
    const gain = audio.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(
      volume * (sound.volume ?? 0.15) + 0.0001,
      now + 0.006,
    )
    gain.gain.exponentialRampToValueAtTime(0.0001, now + sound.duration)
    gain.connect(audio.destination)

    const osc = audio.createOscillator()
    osc.type = sound.wave ?? 'triangle'
    osc.frequency.setValueAtTime(sound.from, now)
    osc.frequency.exponentialRampToValueAtTime(sound.to, now + sound.duration)
    osc.connect(gain)
    this.start(osc, now, sound.duration, () => gain.disconnect())

    if (!sound.noise || this.voices.size >= combatConfig.feedback.maxVoices)
      return
    if (!this.noise) {
      this.noise = audio.createBuffer(
        1,
        Math.ceil(audio.sampleRate * 0.4),
        audio.sampleRate,
      )
      const samples = this.noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++)
        samples[i] = Math.random() * 2 - 1
    }
    const burst = audio.createBufferSource()
    burst.buffer = this.noise
    const filter = audio.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = sound.noise
    filter.Q.value = 0.65
    const envelope = audio.createGain()
    const duration = sound.duration * 0.7
    envelope.gain.setValueAtTime(volume * (sound.volume ?? 0.15), now)
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    burst.connect(filter).connect(envelope).connect(audio.destination)
    this.start(burst, now, duration, () => {
      filter.disconnect()
      envelope.disconnect()
    })
  }

  private start(
    node: AudioScheduledSourceNode,
    now: number,
    duration: number,
    release: () => void,
  ) {
    if (this.voices.size >= combatConfig.feedback.maxVoices) {
      const oldest = this.voices.values().next().value
      if (oldest) {
        this.voices.delete(oldest)
        oldest.stop()
        oldest.disconnect()
      }
    }
    this.voices.add(node)
    node.onended = () => {
      node.disconnect()
      release()
      this.voices.delete(node)
    }
    node.start(now)
    node.stop(now + duration)
  }

  reset() {
    for (const node of this.voices) {
      node.stop()
      node.disconnect()
    }
    this.voices.clear()
  }

  suspend() {
    this.reset()
    void this.context?.suspend().catch(() => {})
  }

  dispose() {
    this.reset()
    if (this.context) {
      this.context.onstatechange = null
      void this.context.close().catch(() => {})
    }
    this.context = null
    this.noise = null
  }
}
