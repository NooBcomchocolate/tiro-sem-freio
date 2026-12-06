import type { EventBus } from '../core/events'
import type { AudioManager, Sound } from './AudioManager'

const sounds = {
  fire: {
    from: 165,
    to: 39,
    duration: 0.22,
    wave: 'sawtooth',
    volume: 0.24,
    noise: 820,
  },
  dry: { from: 330, to: 115, duration: 0.055, wave: 'square', volume: 0.09 },
  reload: { from: 240, to: 640, duration: 0.14, noise: 1600 },
  chamber: { from: 500, to: 170, duration: 0.09, noise: 2300 },
  perfect: { from: 460, to: 1080, duration: 0.24, volume: 0.22 },
  good: { from: 480, to: 720, duration: 0.13 },
  failed: { from: 220, to: 71, duration: 0.27, wave: 'square', volume: 0.1 },
  body: { from: 175, to: 105, duration: 0.09, noise: 400 },
  critical: { from: 640, to: 1240, duration: 0.12 },
  eliminated: { from: 350, to: 82, duration: 0.2, noise: 1100 },
  surface: { from: 570, to: 160, duration: 0.1, volume: 0.08, noise: 2800 },
} satisfies Record<string, Sound>

export function bindCombatAudio(events: EventBus, audio: AudioManager) {
  const play = (key: keyof typeof sounds) => () => audio.play(sounds[key])
  return [
    events.on('WEAPON_FIRED', (trace) => {
      audio.play(sounds.fire)
      if (trace.surface) audio.play(sounds.surface)
    }),
    events.on('WEAPON_DRY_FIRE', play('dry')),
    events.on('RELOAD_STARTED', play('reload')),
    events.on('RELOAD_PERFECT', play('perfect')),
    events.on('RELOAD_GOOD', play('good')),
    events.on('RELOAD_FAILED', play('failed')),
    events.on('RELOAD_COMPLETED', play('chamber')),
    events.on('HIT_CONFIRMED', (hit) => {
      if (!hit.critical) audio.play(sounds.body)
    }),
    events.on('CRITICAL_HIT', play('critical')),
    events.on('TARGET_ELIMINATED', play('eliminated')),
  ]
}
