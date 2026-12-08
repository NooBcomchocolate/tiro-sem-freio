import type { Enemy } from './Enemy'
import { clamp, radians } from '../shared/math'

export function armPose(e: Enemy, side: number) {
  const strikeSide = e.attack === 'segundo' ? -1 : 1
  const thrust = e.attack === 'estocada'
  const arc = radians(e.spec.kind === 'duelista' ? 110 : 100)
  const sweep =
    e.phase === 'windup'
      ? -0.5
      : e.phase === 'attack'
        ? 0.5 - clamp(e.timer / 0.1, 0, 1)
        : e.phase === 'recover'
          ? 0.5 * clamp(e.timer / e.definition.recovery, 0, 1)
          : 0
  return {
    angle: !thrust && side === strikeSide ? sweep * side * arc : 0,
    forward: thrust && e.phase === 'attack' && side === 1 ? 0.48 : 0,
  }
}
export function gauntletDrop(e: Enemy) {
  if (e.phase === 'recover' && e.landed)
    return -1.02 * Math.max(0, 1 - (e.definition.recovery - e.timer) / 0.22)
  return e.phase === 'attack' ? Math.max(-1.02, e.velocity.y * 0.18) : 0
}
