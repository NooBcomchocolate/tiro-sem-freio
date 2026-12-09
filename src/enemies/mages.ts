import {
  active,
  aim,
  castPoint,
  direction,
  impact,
  offset,
  planar,
  sequence,
  type AttackContext,
  type Mark,
} from './attacks'
import { above } from './Navigation'
import { settings, U } from './roster'
import { vec } from '../shared/math'

const m = settings.mage
const radii = [m.fuse, 0, m.pool[0], m.ring[0], 0]
function strip(
  c: AttackContext,
  at: Mark['at'],
  direction: Mark['at'],
  length: number,
  width: number,
  order?: number,
): Mark {
  const from = above(at, 0.11)
  const end = c.horde.space.clip(from, offset(from, direction, length))
  return { at: from, to: end, width, tone: 'danger', order, onGround: true }
}

export function prepareMage(c: AttackContext) {
  const { enemy: e, horde, target } = c,
    slot = e.definition.slot!
  if (slot === 2 && [...horde.hazards].some((hazard) => hazard.owner === e.id))
    return false
  if (slot === 2 && planar(e.center, target) < 3 * U) return false
  aim(e, target)
  const at = castPoint(c, slot === 2 ? m.pool[3] : 0)
  if (!at || !horde.space.floorAt(at, 0.16)) return false
  if (slot === 3) {
    const escape = Array.from({ length: 8 }, (_, i) => {
      const angle = (i * Math.PI) / 4
      return offset(at, vec(Math.cos(angle), 0, Math.sin(angle)), m.ring[2] + U)
    }).some((point) =>
      horde.space.floorAt(point, 0.3) &&
      horde.nav.visible(above(at, 0.24), above(point, 0.24)),
    )
    if (!escape) return false
  }
  e.anchor = at
  if (slot === 1) {
    e.marks = [strip(c, e.position, e.facing, m.stripe[0], m.stripe[1])]
    return planar(e.marks[0].at, e.marks[0].to!) > 0.5 * U
  }
  if (slot === 4) {
    for (const turn of [0, Math.PI / 8, Math.PI / 4, (3 * Math.PI) / 8]) {
      const f = direction(e.position, at)
      const d = vec(
        f.x * Math.cos(turn) - f.z * Math.sin(turn),
        0,
        f.x * Math.sin(turn) + f.z * Math.cos(turn),
      )
      const n = vec(-d.z, 0, d.x)
      if (
        ![1, -1].some((x) =>
          [1, -1].some((z) => {
            const end = offset(offset(at, d, x * U), n, z * U)
            return (
              horde.space.floorAt(end, 0.3) &&
              horde.nav.visible(above(at, 0.24), above(end, 0.24))
            )
          }),
        )
      )
        continue
      e.marks = [d, n].flatMap((a, i) => [
        strip(c, at, a, m.cross[0] / 2, m.cross[1], i + 1),
        strip(c, at, vec(-a.x, 0, -a.z), m.cross[0] / 2, m.cross[1], i + 1),
      ])
      return true
    }
    return false
  }
  e.marks = [
    {
      at,
      radius: radii[slot],
      inner: slot === 3 ? m.ring[0] - m.ring[1] / 2 : undefined,
      tone: 'danger',
    },
  ]
  if (slot === 3)
    e.marks.push({ at, radius: m.ring[2] + m.ring[1] / 2, tone: 'danger' })
  return true
}

function inStrip(c: AttackContext, mark: Mark, low = 0, high = Infinity) {
  const d = direction(mark.at, mark.to!),
    p = c.target
  const x = p.x - mark.at.x,
    z = p.z - mark.at.z
  const axis = x * d.x + z * d.z
  return (
    axis >= low - U * 0.5 &&
    axis <= Math.min(high, planar(mark.at, mark.to!)) + U * 0.5 &&
    Math.abs(x * d.z - z * d.x) <= mark.width! / 2 &&
    c.horde.space.groundEffect(
      offset(mark.at, d, Math.max(low, Math.min(axis, high))),
      p,
    )
  )
}

export function mage(c: AttackContext) {
  const { enemy: e, horde, now, damage } = c,
    slot = e.definition.slot!,
    at = e.anchor!
  if (slot === 0) return impact(c, at, m.fuse)
  if (slot === 1) {
    const full = e.marks[0],
      length = planar(full.at, full.to!)
    const dir = direction(full.at, full.to!)
    let elapsed = 0,
      front = 0,
      hit = false
    return active(e, m.stripe[2], (next, dt) => {
      elapsed += dt
      const end = length * Math.min(1, elapsed / m.stripe[2])
      if (!hit && inStrip(next, full, front, end)) {
        next.hurt(damage)
        hit = true
      }
      e.marks = [
        {
          ...full,
          at: offset(full.at, dir, front),
          to: offset(full.at, dir, end),
          tone: 'active',
        },
      ]
      front = end
    })
  }
  if (slot === 2) {
    const [radius, lifetime, pulse] = m.pool
    let next = now + pulse
    horde.hazards.add({
      owner: e.id,
      mark: { at, radius, tone: 'active' },
      end: now + lifetime,
      step: (time, target, hurt) => {
        if (time + 1e-8 < next) return
        next += pulse
        horde.signal(e, 'pulse')
        if (horde.poolDamageAfter <= time + 1e-8)
          impact(
            {
              ...c,
              target,
              hurt: (n) => {
                horde.poolDamageAfter = time + pulse
                hurt(n)
              },
            },
            at,
            radius,
            damage,
            false,
          )
      },
    })
    return
  }
  if (slot === 3) {
    const [first, thickness, last, duration] = m.ring
    let past = first,
      elapsed = 0,
      hit = false
    return active(e, duration, (next, dt) => {
      elapsed += dt
      const front = first + (last - first) * Math.min(1, elapsed / duration)
      const dist = planar(at, next.target)
      if (
        !hit &&
        dist >= past - thickness / 2 &&
        dist <= front + thickness / 2 &&
        horde.space.groundEffect(at, next.target)
      ) {
        next.hurt(damage)
        hit = true
      }
      e.marks = [
        {
          at,
          inner: front - thickness / 2,
          radius: front + thickness / 2,
          tone: 'active',
        },
      ]
      past = front
    })
  }
  const stripes = e.marks
  const pulse = (next: AttackContext, i: number) => {
    const marks = stripes.filter((mark) => mark.order === i)
    if (
      marks.some(
        (mark) =>
          inStrip(next, mark) && horde.space.groundEffect(mark.at, next.target),
      )
    )
      next.hurt(damage)
    e.marks = stripes
      .filter((mark) => mark.order! >= i)
      .map((mark) => (mark.order === i ? { ...mark, tone: 'active' } : mark))
    horde.signal(e, 'pulse', i)
  }
  pulse(c, 1)
  return sequence(e, [m.cross[2], m.cross[2] + 0.12], (ctx, i) => {
    if (i === 0) pulse(ctx, 2)
  })
}
