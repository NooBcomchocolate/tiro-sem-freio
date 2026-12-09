import type { EventBus, GameEvents } from '../core/events'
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

const armor = { from: 390, to: 175, duration: 0.11, noise: 2300, volume: 0.1 }
const attackTimbres = {
  melee: [135, 83, 186, 520, 310],
  mage: [460, 310, 160, 620, 480],
  ranger: [240, 200, 173, 930, 705],
  suporte: [505, 690, 375, 410, 555],
  tank: [114, 168, 88, 101, 74],
  heroi: [480, 222, 350, 530, 414],
}
function hostileSound({
  group,
  slot,
  cue,
  index,
}: GameEvents['ENEMY_SOUND']): Sound {
  const pitch = attackTimbres[group][slot] * (1 + index * 0.12)
  if (cue === 'expose')
    return { from: 320, to: 1000, duration: 0.36, volume: 0.24, priority: 3 }
  if (cue === 'break')
    return {
      from: pitch,
      to: pitch * 0.42,
      duration: 0.2,
      noise: 2150,
      volume: 0.16,
    }
  if (cue === 'ricochet')
    return { from: 1180, to: 820, duration: 0.19, volume: 0.13 }
  if (cue === 'warn')
    return {
      from: pitch * 0.78,
      to: pitch * 1.35,
      duration: 0.25,
      volume: group === 'ranger' || group === 'heroi' ? 0.15 : 0.09,
      priority: group === 'ranger' || group === 'heroi' ? 2 : 0,
    }
  const soft = group === 'suporte' || group === 'mage'
  return {
    from: pitch,
    to: pitch * (soft ? 1.36 : 0.43),
    duration: cue === 'pulse' ? 0.14 : 0.21,
    wave: soft ? 'sine' : 'triangle',
    volume: 0.12,
    priority: group === 'heroi' ? 2 : 1,
    noise: soft ? undefined : pitch * 3.2,
  }
}

export function bindCombatAudio(events: EventBus, audio: AudioManager) {
  const play = (key: keyof typeof sounds) => () => audio.play(sounds[key])
  return [
    events.on('ENEMY_SOUND', (event) => audio.play(hostileSound(event))),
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
      if (!hit.applied) audio.play(armor)
      else if (!hit.critical) audio.play(sounds.body)
    }),
    events.on('CRITICAL_HIT', (hit) => {
      if (hit.applied) audio.play(sounds.critical)
    }),
    events.on('TARGET_ELIMINATED', play('eliminated')),
  ]
}
