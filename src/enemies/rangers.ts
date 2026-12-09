import { aim, offset, sequence, type AttackContext } from './attacks'
import type { Enemy } from './Enemy'
import { above, distance } from './Navigation'
import { settings } from './roster'
import { vec } from '../shared/math'

const p = settings.projectile
export const muzzle = (e: Enemy) =>
  offset(above(e.position, e.height * 0.62), e.facing, e.radius * 0.73)
const config = [p.pipoco, p.rajada, p.estilhaco, p.vigia, p.prisma]
export function shotWarning(
  c: AttackContext,
  angles: readonly number[],
  range: number,
  radius: number,
) {
  const e = c.enemy,
    at = muzzle(e)
  const aim = e.aimPoint
  const d = distance(at, aim) || 1
  const x = (aim.x - at.x) / d,
    z = (aim.z - at.z) / d
  e.marks = angles.map((a) => {
    const dir = vec(
      x * Math.cos(a) - z * Math.sin(a),
      (aim.y - at.y) / d,
      z * Math.cos(a) + x * Math.sin(a),
    )
    const hit = c.horde.bolts.wall(at, dir, range, radius)
    return {
      at,
      to: offset(at, dir, hit?.time_of_impact ?? range),
      width: radius * 2,
      tone: 'danger',
    }
  })
}

export function prepareRanger(c: AttackContext) {
  const { enemy: e, target, horde } = c,
    slot = e.definition.slot!
  aim(e, target)
  e.aimPoint = target
  if (!horde.nav.visible(e.center, muzzle(e))) return false
  const [, radius, range] = config[slot]
  if (slot === 4) {
    const at = muzzle(e)
    const ricochet = (e.ricochet = horde.space.reflection(
      at,
      target,
      radius,
      range,
    ))
    if (ricochet) {
      e.marks = [
        { at, to: ricochet.at, width: radius * 2, tone: 'danger', order: 1 },
        {
          at: ricochet.at,
          to: horde.space.clip(ricochet.at, ricochet.next),
          width: radius * 2,
          tone: 'danger',
          order: 2,
        },
      ]
      return true
    }
    if (!horde.nav.visible(at, target)) return false
    e.windupDuration = p.prisma[4]
  } else if (!horde.nav.visible(muzzle(e), target)) return false
  const lock = slot === 0 ? p.pipoco[3] : slot === 3 ? p.vigia[3] : Infinity
  const show = slot >= 2
  const track = (next: typeof target) => {
    if (e.phase === 'windup' && e.timer > lock) {
      aim(e, next)
      e.aimPoint = next
    }
    if (show) shotWarning(c, slot === 2 ? p.fan : [0], range, radius)
  }
  e.windupStep = track
  track(target)
  return true
}

export function salvo(
  c: AttackContext,
  list: readonly number[],
  config: readonly [number, number, number],
  amount = c.damage,
) {
  const { enemy: e, horde } = c
  const at = muzzle(e),
    event = { hit: false }
  if (!horde.nav.visible(e.center, at)) return
  for (const angle of list)
    horde.bolts.launch(
      at,
      e.ricochet?.at ?? e.aimPoint,
      amount,
      angle,
      ...config,
      event,
      e.id,
      e.ricochet,
    )
}

export function ranger(c: AttackContext) {
  const e = c.enemy,
    slot = e.definition.slot!
  const [speed, radius, range] = config[slot]
  if (slot === 1) {
    const interval = p.rajada[3]
    salvo(c, [p.burst[0]], [speed, radius, range])
    return sequence(e, [interval, interval * 2], (next, i) => {
      salvo(next, [p.burst[i + 1]], [speed, radius, range])
      e.impactUntil = next.now + 0.13
      next.horde.signal(e, 'pulse', i)
    })
  }
  if (slot === 4 && !e.ricochet)
    salvo(c, [0], [p.prisma[3], radius, range], p.prisma[5])
  else salvo(c, slot === 2 ? p.fan : [0], [speed, radius, range])
}
