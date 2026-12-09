import { active, aim, direction, offset, planar, validAlly, type AttackContext } from './attacks'
import type { Enemy } from './Enemy'
import { above } from './Navigation'
import { salvo } from './rangers'
import { settings, U } from './roster'
import { vec } from '../shared/math'

const s = settings.support
const eligibility = (e: Enemy, ally: Enemy, now: number) => {
  switch (e.definition.slot) {
    case 0:
      return ally.health < ally.max
    case 1:
      return (
        !ally.barrier && ['attack', 'recover', 'windup'].includes(ally.phase)
      )
    case 2:
      return ally.buffUntil <= now
    case 3:
      return (
        ally.health <= ally.max * s.swapThreshold &&
        ['move', 'recover'].includes(ally.phase)
      )
    default:
      return true
  }
}
function allies(c: AttackContext) {
  const { enemy: e, horde, now } = c
  const list = horde
    .visibleNeighbors(e.center, e.definition.range)
    .filter(
      (ally) =>
        validAlly(e, ally, horde, e.definition.range) &&
        eligibility(e, ally, now),
    )
  return e.definition.slot === 0
    ? list.sort(
        (a, b) => a.health / a.max - b.health / b.max || a.life - b.life,
      )
    : list
}
function barrier(target: Enemy, ratio: number, end: number, source: string) {
  if (!target.barrier) {
    const hp = target.max * ratio
    target.barrier = { hp, max: hp, end, source }
  }
}
export function supportPosition(c: AttackContext) {
  const { enemy: e, target } = c
  const candidates = supportCandidates(c)
  if (!candidates.length) return
  const slot = e.definition.slot!
  if (slot === 2 || slot === 4) {
    const radius = slot === 2 ? e.definition.range : s.drone[3]
    const cluster = candidates
      .map((center) => ({
        center,
        members: candidates.filter(
          (ally) => planar(center.center, ally.center) <= radius,
        ),
      }))
      .sort(
        (a, b) =>
          b.members.length - a.members.length ||
          planar(e.center, a.center.center) - planar(e.center, b.center.center),
      )[0]
    const middle = vec(
      cluster.members.reduce((sum, ally) => sum + ally.position.x, 0) /
        cluster.members.length,
      cluster.center.position.y,
      cluster.members.reduce((sum, ally) => sum + ally.position.z, 0) /
        cluster.members.length,
    )
    return slot === 4
      ? offset(middle, direction(target, middle), 1.5 * U)
      : middle
  }
  const ally =
    slot === 0 && e.phase === 'attack' && e.targetAlly?.health
      ? e.targetAlly
      : candidates.sort(
          (a, b) =>
            a.health / a.max - b.health / b.max ||
            planar(e.center, a.center) - planar(e.center, b.center),
        )[0]
  const away = direction(target, ally.center)
  if (slot === 1) return offset(ally.position, away, -0.8 * U)
  if (slot === 3) return offset(ally.position, vec(away.z, 0, -away.x), 1.2 * U)
  return offset(ally.position, away, 1.35 * U)
}
function supportCandidates(c: AttackContext) {
  const { enemy: e, horde, now } = c
  return [...horde.entities.values()].filter(
    (ally) =>
      ally !== e &&
      ally.health > 0 &&
      ally.phase !== 'spawn' &&
      !ally.owner &&
      ally.definition.group !== 'suporte' &&
      ally.definition.group !== 'heroi' &&
      eligibility(e, ally, now),
  )
}
export function prepareSupport(c: AttackContext) {
  const { enemy: e, horde, target, now } = c,
    slot = e.definition.slot!
  const ally = (e.targetAlly = allies(c)[0])
  if (!ally) {
    if (supportCandidates(c).length) return false
    const any = horde
      .visibleNeighbors(e.center, e.definition.range)
      .some((other) => validAlly(e, other, horde, e.definition.range))
    if (any) {
      e.actionAt = now
      return false
    }
    if (
      now - e.actionAt < 1 ||
      planar(e.center, target) > s.basic[0] ||
      !horde.nav.visible(e.center, target)
    )
      return false
    e.windupDuration = s.basic[2]
    e.recovery = s.basic[3]
    e.interval = s.basic[4]
    aim(e, target)
    return true
  }
  if (slot === 4) {
    if ([...horde.objects.values()].some((o) => o.owner === e.id)) return false
    e.anchor = horde.space.nearPoint(ally.position, 0, 0.3)
    if (!e.anchor || planar(ally.position, e.anchor) > s.drone[3]) return false
  }
  aim(e, ally.position)
  e.marks =
    slot === 3
      ? [e, ally].map((a) => ({
          at: { ...a.position },
          radius: a.radius,
          tone: 'heal',
        }))
      : [
          {
            at: { ...(e.anchor ?? ally.position) },
            radius: slot === 4 ? s.drone[3] : ally.radius,
            tone: slot === 1 ? 'shield' : 'heal',
          },
        ]
  return true
}
export function support(c: AttackContext) {
  const { enemy: e, horde, now } = c,
    slot = e.definition.slot!,
    ally = e.targetAlly
  if (!ally) return salvo(c, [0], settings.projectile.suporte, s.basic[1])
  if (!validAlly(e, ally, horde, e.definition.range)) {
    if (slot === 3) e.interval = s.swapRetry
    return
  }
  if (slot === 0) {
    const [ratio, tick, count] = s.heal
    if (ally.healer && ally.healer.end > now) return
    ally.healer = { source: e.id, end: now + tick * count }
    e.marks = [{ at: e.center, to: ally.center, width: 0.085, tone: 'heal' }]
    let elapsed = 0,
      pulses = 0
    return active(e, tick * count, (_, dt) => {
      if (!validAlly(e, ally, horde, e.definition.range)) {
        if (ally.healer?.source === e.id) ally.healer = undefined
        return true
      }
      e.marks = [{ at: e.center, to: ally.center, width: 0.085, tone: 'heal' }]
      elapsed += dt
      if (elapsed + 1e-8 < (pulses + 1) * tick) return
      ally.health = Math.min(ally.max, ally.health + ratio * ally.max)
      horde.signal(e, 'pulse', pulses)
      return ++pulses === count
    })
  }
  if (slot === 1) {
    if (eligibility(e, ally, now))
      barrier(ally, s.shield[0], now + s.shield[1], e.id)
  } else if (slot === 2) {
    for (const a of allies(c).slice(0, s.speed[2]))
      a.buffUntil = now + s.speed[1]
  } else if (slot === 3) {
    if (
      !eligibility(e, ally, now) ||
      !horde.space.canStand(e, ally.position, ally) ||
      !horde.space.canStand(ally, e.position, e) ||
      planar(e.center, ally.center) < e.radius + ally.radius
    ) {
      e.interval = s.swapRetry
      return
    }
    const from = { ...e.position },
      to = { ...ally.position }
    if (
      [from, to].some(
        (at) =>
          planar(at, horde.playerFeet) <
          U * 0.5 + Math.max(e.radius, ally.radius),
      )
    ) {
      e.interval = s.swapRetry
      return
    }
    horde.space.teleport(e, to)
    horde.space.teleport(ally, from)
    e.think = 0
  } else if (
    e.anchor &&
    horde.space.floorAt(e.anchor, 0.3) &&
    planar(e.anchor, horde.playerFeet) > U
  ) {
    const [hp, duration, ratio, range] = s.drone
    const obj = horde.addObject(
      e,
      'drone',
      above(e.anchor, 0.27),
      vec(0.52, 0.54, 0.52),
      hp,
      0,
      now + duration,
    )
    let next = now
    obj.tick = (time) => {
      if (time + 1e-8 < next) return
      next += 1
      horde
        .visibleNeighbors(obj.at, range)
        .filter(
          (a) =>
            a.definition.group !== 'suporte' &&
            a.definition.group !== 'heroi' &&
            !a.owner &&
            !a.barrier &&
            a.health > 0,
        )
        .slice(0, 2)
        .forEach((a) => barrier(a, ratio, time + 1, obj.id))
      horde.signal(e, 'pulse')
    }
  }
}
