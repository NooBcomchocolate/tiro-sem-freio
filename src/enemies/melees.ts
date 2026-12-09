import {
  active,
  aim,
  castPoint,
  charge,
  impact,
  inArc,
  offset,
  planar,
  sector,
  warningArc,
  yaw,
  type AttackContext,
  type AttackStep,
} from './attacks'
import { above } from './Navigation'
import { settings, U } from './roster'

const m = settings.melee
export function prepareMelee(c: AttackContext) {
  const { enemy: e, horde, target } = c
  const slot = e.definition.slot
  if (slot === 3 && !inArc(e.position, e.facing, target, 2 * m.lanceAngle))
    return false
  aim(e, target)
  if (slot === 1 || slot === 3) {
    const travel = Math.min(
      planar(e.position, target),
      slot === 1 ? m.charge[1] : m.lance[1],
    )
    if (!horde.space.clearTravel(e, e.facing, travel)) return false
    if (slot === 1) {
      const track = (to: typeof target) => {
        if (e.timer > m.chargeLock || e.phase === 'move') aim(e, to)
        e.marks = [
          {
            at: e.position,
            to: horde.space.clip(
              above(e.position, 0.1),
              offset(above(e.position, 0.1), e.facing, m.charge[1]),
            ),
            width: e.radius * 2,
            tone: 'danger',
            onGround: true,
          },
        ]
      }
      e.windupStep = track
      track(target)
    }
  }
  if (slot === 0 || slot === 4)
    warningArc(
      e,
      slot === 4 ? m.comboArc : m.arc,
      e.radius + (slot === 4 ? m.comboReach : m.reach),
    )
  return true
}

function jump(c: AttackContext) {
  const e = c.enemy,
    at = castPoint(c, m.jumpLead)
  if (!at) return
  const start = { ...e.position }
  const landing = c.horde.space.canStand(e, at)
    ? at
    : c.horde.space.nearPoint(at, 0, e.radius)
  if (
    !landing ||
    planar(landing, at) > 2 * U ||
    !c.horde.space.clearJump(e, landing)
  ) {
    e.phase = 'move'
    e.think = 0
    e.ready = c.now + 0.4
    e.detour = 1 + ((e.life + e.detour) % 4)
    e.detourUntil = e.ready
    return
  }
  let elapsed = 0
  e.marks = [{ at: landing, radius: m.jumpRadius, tone: 'danger' }]
  return active(e, m.jump, (next, dt) => {
    elapsed += dt
    if (!next.horde.space.leap(e, landing, m.jump, start, elapsed)) return true
    if (elapsed + 1e-8 >= m.jump) {
      e.landedAt = next.now
      impact(next, landing, m.jumpRadius)
      next.horde.signal(e, 'pulse')
      return true
    }
  })
}

function combo(c: AttackContext) {
  const e = c.enemy
  let stage = 0,
    elapsed = 0,
    slash = sector(c, m.comboArc, e.radius + m.comboReach, m.active)
  let thrust: AttackStep | undefined
  return active(
    e,
    2 * m.active +
      m.comboGap +
      m.thrustWindup +
      m.thrust[1] / m.thrust[0] +
      0.05,
    (next, dt) => {
      if (thrust) return thrust({ ...next, damage: m.thrustDamage }, dt)
      elapsed += dt
      if (stage === 0 || stage === 2) {
        slash(next, dt)
        if (elapsed + 1e-8 < m.active) return
        if (
          planar(e.position, next.target) > m.comboBreak ||
          !next.horde.nav.visible(e.center, next.target)
        )
          return true
        e.marks = []
        stage++
        elapsed = 0
      } else if (
        elapsed + 1e-8 >=
        (stage === 1 ? m.comboGap : m.thrustWindup)
      ) {
        if (
          planar(e.position, next.target) > m.comboBreak ||
          !next.horde.nav.visible(e.center, next.target)
        )
          return true
        aim(e, next.target, m.comboTurn)
        e.strikePart = stage === 1 ? 1 : 2
        e.swingAt = next.now
        next.horde.signal(e, 'pulse', stage)
        if (stage === 1) {
          const timer = e.timer
          slash = sector(next, m.comboArc, e.radius + m.comboReach, m.active)
          e.timer = timer
          stage++
          elapsed = 0
        } else {
          e.marks = [
            {
              at: e.position,
              to: offset(e.position, e.facing, m.thrust[1]),
              width: 0.28 * U,
              yaw: yaw(e.facing),
              tone: 'active',
            },
          ]
          thrust = charge(next, ...m.thrust, 0.14 * U)
        }
      }
    },
  )
}

export function melee(c: AttackContext) {
  const e = c.enemy
  if (e.definition.slot === 1)
    return charge(c, m.charge[0], m.charge[1], e.radius * 0.77, m.charge[2])
  if (e.definition.slot === 2) return jump(c)
  if (e.definition.slot === 3) return charge(c, ...m.lance, 0.13 * U)
  if (e.definition.slot === 4) return combo(c)
  return sector(c, m.arc, e.radius + m.reach, m.active)
}
