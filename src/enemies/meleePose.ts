import { clamp, vec } from '../shared/math'
import type { Enemy } from './Enemy'
import { settings } from './roster'

export type Articulation =
  | 'body'
  | 'wheel'
  | 'head'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg'
  | 'leftLance'
  | 'rightLance'
  | 'jet'
  | 'weapon'
export interface Joint {
  yaw?: number
  pitch?: number
  roll?: number
  x?: number
  y?: number
  z?: number
}

const melee = settings.melee
export function joint(e: Enemy, part: Articulation, now: number): Joint {
  const slot = e.definition.slot,
    charging = e.phase === 'windup',
    active = e.phase === 'attack'
  const warn = charging ? clamp(1 - e.timer / (e.windupDuration || 1), 0, 1) : 0
  const attack = active ? 1 : warn
  const walking = e.phase === 'move'
  const gait = walking ? Math.sin(e.travel * 6) : 0
  const side = part.startsWith('left') ? -1 : 1
  if (part === 'wheel') return { pitch: e.travel / (slot === 1 ? 0.54 : 0.39) }
  if (slot === 1 && part === 'head') {
    const drop =
      e.phase === 'recover'
        ? clamp(e.timer / e.definition.recovery, 0, 1) * 0.5
        : attack
    return { y: -0.17 * drop, z: 0.23 * drop, pitch: 0.32 * drop }
  }
  if (slot === 2) {
    const kick = active ? clamp(1 - e.timer / melee.jump, 0, 1) : 0
    const contact = Math.max(0, 1 - (now - e.landedAt) / 0.18)
    const crouch = charging ? warn : 0
    if (part.endsWith('Arm'))
      return {
        y: -0.08 * crouch - 0.29 * Math.max(contact, kick ** 5),
        z: 0.05 * kick,
        pitch: 0.32 * kick,
      }
    if (part.endsWith('Leg'))
      return { pitch: gait * 0.2 + 0.45 * crouch - 0.34 * kick }
    return { y: (walking ? Math.abs(gait) * 0.028 : 0) - 0.07 * crouch }
  }
  if (slot === 3) {
    if (part.endsWith('Lance'))
      return {
        x: active ? -side * 0.23 : 0,
        z: active ? 0.3 : 0,
        yaw: active ? 0 : side * 0.18,
      }
    return {
      y: walking ? Math.sin(now * 7 + e.life) * 0.022 : 0,
      pitch: -0.2 * attack,
    }
  }
  if (
    (slot === 0 && (part === 'rightArm' || part === 'weapon')) ||
    (slot === 4 && part.endsWith('Arm'))
  ) {
    const strikeSide = e.strikePart === 1 ? -1 : 1
    const progress = clamp((now - e.swingAt) / melee.active, 0, 1)
    const arc = slot === 0 ? melee.arc : melee.comboArc
    const swing = charging
      ? -0.45 * warn
      : active && e.swingAt <= now
        ? -0.5 + progress
        : 0
    if (side === strikeSide)
      return e.strikePart === 2
        ? { z: active ? 0.32 : 0.12, yaw: -0.24 }
        : { yaw: -side * swing * arc }
  }
  if (part.endsWith('Leg')) return { pitch: side * gait * 0.27 }
  if (slot === 0 && part === 'body') return { roll: gait * 0.043 }
  return {}
}

export function pivot(slot: number, part: Articulation) {
  const side = part.startsWith('left') ? -1 : 1
  if (part === 'wheel') return vec(0, slot === 1 ? 0.37 : 0.26, 0)
  if (part === 'head') return vec(0, 0.84, 0)
  if (part.endsWith('Arm') || part === 'weapon')
    return slot === 4 ? vec(side * 0.085, 0.62, 0) : vec(side * 0.245, 0.73, 0)
  if (part.endsWith('Leg')) return vec(side * 0.12, 0.45, 0)
  return vec()
}

export function articulation(
  slot: number,
  name: string,
  x: number,
): Articulation {
  const side = x < 0 ? 'left' : 'right'
  if (/^(Tambor|Pneu|Placa.radial|Cubo)/.test(name)) return 'wheel'
  if (slot === 1 && /^(Capacete|Visor|Optica)/.test(name)) return 'head'
  if (slot === 0 && /^Faca/.test(name)) return 'weapon'
  if (
    (slot === 0 || slot === 4) &&
    /^(Antebraço|Punho|Cabo|Espada|Guarda|Empunhadura|Mão)/.test(name)
  )
    return side === 'left' ? 'leftArm' : 'rightArm'
  if (slot === 2 && /^(Manopla|Nó)/.test(name))
    return side === 'left' ? 'leftArm' : 'rightArm'
  if (
    (slot === 4 || slot === 2) &&
    /^(Coxa|Jarrete|Tarso|Pata|Canela|Tornozelo|Pé)/.test(name)
  )
    return side === 'left' ? 'leftLeg' : 'rightLeg'
  if (slot === 3 && /^Cone/.test(name))
    return side === 'left' ? 'leftLance' : 'rightLance'
  if (slot === 3 && name === 'Jato') return 'jet'
  return 'body'
}
