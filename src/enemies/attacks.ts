import type { Enemy } from './Enemy'
import type { Horde } from './Horde'
import { above, distance } from './Navigation'
import { unitXZ, vec, type Vec3 } from '../shared/math'
import { U } from './roster'

export interface AttackContext {
  enemy: Enemy
  horde: Horde
  target: Vec3
  damage: number
  now: number
  hurt: (amount: number) => void
}
export type AttackHandler = (context: AttackContext) => void | AttackStep
export type AttackStep = (context: AttackContext, dt: number) => boolean | void

export interface Mark {
  at: Vec3
  to?: Vec3
  yaw?: number
  radius?: number
  inner?: number
  width?: number
  angle?: number
  tone: 'danger' | 'active' | 'shield' | 'heal' | 'objective'
  order?: number
  onGround?: boolean
}
export const planar = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z)
export const offset = (a: Vec3, dir: Vec3, length: number) =>
  vec(a.x + dir.x * length, a.y + dir.y * length, a.z + dir.z * length)
export const direction = (a: Vec3, b: Vec3) => unitXZ(b.x - a.x, b.z - a.z)
export const yaw = (d: Vec3) => Math.atan2(d.x, d.z)
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
export const aim = (e: Enemy, point: Vec3, max = Math.PI) => {
  const a = yaw(e.facing),
    b = yaw(direction(e.position, point))
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  const turn = a + Math.max(-max, Math.min(max, d))
  e.facing = vec(Math.sin(turn), 0, Math.cos(turn))
}
export const inArc = (
  origin: Vec3,
  facing: Vec3,
  target: Vec3,
  angle: number,
) =>
  planar(origin, target) < 0.001 ||
  dot(facing, direction(origin, target)) >= Math.cos(angle * 0.5)

export function impact(
  c: AttackContext,
  at: Vec3,
  radius: number,
  amount = c.damage,
  paint = true,
) {
  if (paint) c.horde.flash(c.enemy, { at, radius, tone: 'active' })
  if (
    planar(at, c.target) <= radius &&
    c.horde.space.groundEffect(at, c.target)
  )
    c.hurt(amount)
}

export function active(e: Enemy, seconds: number, step: AttackStep) {
  e.phase = 'attack'
  e.timer = seconds
  return step
}

export function sequence(
  e: Enemy,
  times: readonly number[],
  action: (c: AttackContext, i: number) => void,
) {
  let i = 0,
    elapsed = 0
  return active(e, times[times.length - 1] + 0.001, (c, dt) => {
    elapsed += dt
    while (i < times.length && elapsed + 1e-8 >= times[i]) action(c, i++)
    return i === times.length
  })
}

export function sector(
  c: AttackContext,
  angle: number,
  reach: number,
  time: number,
) {
  const e = c.enemy,
    at = { ...e.position },
    facing = { ...e.facing }
  let hit = false
  e.marks = [{ at, radius: reach, angle, yaw: yaw(facing), tone: 'active' }]
  const strike: AttackStep = (next) => {
    if (
      !hit &&
      planar(at, next.target) <= reach &&
      inArc(at, facing, next.target, angle) &&
      Math.abs(next.target.y - e.center.y) <= 0.92 * U &&
      next.horde.nav.visible(e.center, next.target)
    ) {
      next.hurt(next.damage)
      hit = true
    }
  }
  strike(c, 0)
  return active(e, time, strike)
}

export function sweepSector(
  c: AttackContext,
  angle: number,
  reach: number,
  time: number,
  start = 0,
) {
  const e = c.enemy,
    at = { ...e.position },
    facing = { ...e.facing }
  let past = start,
    elapsed = 0,
    hit = false
  return active(e, time, (next, dt) => {
    elapsed += dt
    const front = start + (reach - start) * Math.min(1, elapsed / time)
    e.marks = [
      {
        at,
        radius: front,
        inner: past,
        angle,
        yaw: yaw(facing),
        tone: 'active',
      },
    ]
    const d = planar(at, next.target)
    if (
      !hit &&
      d >= past - U * 0.5 &&
      d <= front + U * 0.5 &&
      inArc(at, facing, next.target, angle) &&
      next.horde.space.groundEffect(at, next.target)
    ) {
      next.hurt(next.damage)
      hit = true
    }
    past = front
  })
}

export function charge(
  c: AttackContext,
  speed: number,
  max: number,
  halfWidth: number,
  duration = max / speed,
  onWall?: (id: number, c: AttackContext) => void,
) {
  const e = c.enemy,
    facing = { ...e.facing }
  let traveled = 0,
    elapsed = 0,
    hit = false
  return active(e, Math.min(max / speed, duration), (next, dt) => {
    elapsed += dt
    const length = Math.min(max - traveled, speed * dt)
    const result = next.horde.space.advanceCharge(
      e,
      facing,
      Math.max(0, length),
      halfWidth,
    )
    traveled += result.length
    if (!hit && result.player) {
      next.hurt(next.damage)
      hit = true
    }
    if (result.wall !== undefined) onWall?.(result.wall, next)
    return (
      result.wall !== undefined ||
      traveled + 1e-6 >= max ||
      elapsed + 1e-6 >= duration
    )
  })
}

export function warningArc(e: Enemy, angle: number, radius: number) {
  e.marks = [
    {
      at: { ...e.position },
      angle,
      radius,
      yaw: yaw(e.facing),
      tone: 'danger',
    },
  ]
}

export function castPoint(c: AttackContext, lead = 0) {
  const predicted = offset(c.target, c.horde.playerVelocity, lead)
  return c.horde.space.floorAt(predicted) ?? c.horde.space.floorAt(c.target)
}

export function validAlly(e: Enemy, ally: Enemy, horde: Horde, range: number) {
  return (
    e !== ally &&
    ally.health > 0 &&
    ally.phase !== 'spawn' &&
    !ally.owner &&
    ally.definition.group !== 'suporte' &&
    ally.definition.group !== 'heroi' &&
    distance(e.center, ally.center) <= range &&
    horde.nav.visible(e.center, ally.center)
  )
}

export const ground = (p: Vec3) => above(p, 0.065)
