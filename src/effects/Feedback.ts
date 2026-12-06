import type { EventBus } from '../core/events'
import type { Preferences } from '../services/preferences'
export class Feedback {
  private audio: AudioContext | null = null
  private off: (() => void)[] = []
  private live = new Set<OscillatorNode>()
  private until = 0
  label = ''
  constructor(
    events: EventBus,
    private prefs: () => Preferences,
    onLand: (n: number) => void,
    private onInterrupt?: () => void,
  ) {
    const pulse = (name: string, from: number, to: number, length: number) => {
      this.label = name
      this.until = 0.85
      this.tone(from, to, length)
    }
    this.off.push(
      events.on('PLAYER_DASHED', () => pulse('Dash', 280, 70, 0.14)),
      events.on('PLAYER_JUMPED', (e) => {
        const labels = {
          jump: 'Salto',
          double: 'Salto aéreo',
          hop: 'Bunny hop',
          bounce: 'Slam bounce',
        }
        pulse(
          labels[e.kind],
          e.kind === 'hop' ? 470 : 220,
          e.kind === 'double' ? 580 : 380,
          0.09,
        )
      }),
      events.on('PLAYER_SLIDE_STARTED', () => pulse('Slide', 100, 52, 0.16)),
      events.on('PLAYER_WALL_JUMPED', () => pulse('Wall jump', 210, 520, 0.11)),
      events.on('JUMP_PAD_ACTIVATED', () => pulse('Jump pad', 135, 630, 0.22)),
      events.on('PLAYER_GROUND_SLAMMED', () =>
        pulse('Ground slam', 125, 33, 0.26),
      ),
      events.on('PLAYER_LANDED', (e) => {
        onLand(e.speed)
        if (e.speed > 6) this.tone(85, 38, 0.08)
      }),
      events.on('PLAYER_RESPAWNED', () =>
        pulse('Reposicionado', 200, 340, 0.12),
      ),
    )
  }
  unlock() {
    try {
      if (!this.audio) {
        this.audio = new AudioContext()
        this.audio.onstatechange = () => {
          if (String(this.audio?.state) === 'interrupted') this.onInterrupt?.()
        }
      }
      void this.audio.resume().catch(() => {})
    } catch {
      /* Silent play is supported. */
    }
  }
  suspend() {
    void this.audio?.suspend().catch(() => {})
  }
  private tone(from: number, to: number, length: number) {
    const a = this.audio,
      volume = this.prefs().volume
    if (!a || volume <= 0 || a.state !== 'running') return
    const osc = a.createOscillator(),
      gain = a.createGain(),
      now = a.currentTime
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(from, now)
    osc.frequency.exponentialRampToValueAtTime(to, now + length)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume * 0.15 + 0.0001, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
    osc.connect(gain).connect(a.destination)
    this.live.add(osc)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
      this.live.delete(osc)
    }
    osc.start(now)
    osc.stop(now + length)
  }
  tick(dt: number) {
    this.until -= dt
    if (this.until <= 0) this.label = ''
  }
  reset() {
    this.label = ''
    this.until = 0
    for (const osc of this.live) osc.stop()
  }
  dispose() {
    this.off.forEach((fn) => fn())
    for (const osc of this.live) osc.stop()
    if (this.audio) {
      this.audio.onstatechange = null
      void this.audio.close().catch(() => {})
    }
  }
}
