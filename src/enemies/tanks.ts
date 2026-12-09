import R from '@dimforge/rapier3d-compat'
import type { DamageModifier } from '../combat/damage/contracts'
import type { ExtraRegion } from './armor'
import {
  active,
  aim,
  charge,
  direction,
  dot,
  impact,
  inArc,
  offset,
  planar,
  sector,
  sweepSector,
  warningArc,
  yaw,
  type AttackContext,
  type AttackStep,
} from './attacks'
import type { Enemy } from './Enemy'
import { above } from './Navigation'
import { settings, U } from './roster'
import { vec } from '../shared/math'

const t = settings.tank
const platePosition = (e: Enemy, side: number) =>
  offset(
    offset(above(e.position, e.height * 0.56), e.facing, e.radius * 0.72),
    vec(e.facing.z, 0, -e.facing.x),
    e.radius * 0.62 * side,
  )
export function tankRegions(e: Enemy): ExtraRegion[] {
  const slot = e.definition.slot
  if (slot === 1) return []
  const sides = slot === 4 ? [-1, 1] : [0]
  e.guarded = sides.map(() => (slot === 4 ? t.gates[1] : Infinity))
  const parts: ExtraRegion[] = sides.map((side, i) => ({
    shape: R.ColliderDesc.ball(e.radius * (slot === 4 ? 0.53 : 0.55)),
    region: { kind: 'weak', id: 'placa-' + i, multiplier: 1 },
    position: () => platePosition(e, side),
    enabled: () =>
      e.guarded[i] > 0 &&
      (slot !== 3 || e.phase === 'move' || e.phase === 'spawn') &&
      (slot !== 2 || e.phase === 'attack'),
  }))
  if (slot === 3)
    parts.push({
      shape: R.ColliderDesc.ball(e.radius * 0.4),
      region: { kind: 'weak', id: 'motor', multiplier: t.exposedMotor },
      position: () =>
        offset(above(e.position, e.height * 0.53), e.facing, e.radius * 0.9),
      enabled: () => ['windup', 'attack', 'recover'].includes(e.phase),
    })
  return parts
}
export function tankDefense(e: Enemy): DamageModifier[] {
  return [
    {
      id: 'blindagem-de-tank',
      priority: 10,
      apply: (amount, c) => {
        if (
          dot(e.facing, c.impact.direction) >= -0.28 ||
          c.region?.kind !== 'weak' ||
          !c.region.id.startsWith('placa-')
        )
          return amount
        const slot = e.definition.slot
        const i = Number(c.region.id.at(-1))
        const multiplier =
          slot === 0
            ? t.chest
            : slot === 2
              ? t.plow[3]
              : slot === 3
                ? t.pressArmor
                : t.gates[0]
        const absorbed = Math.min(amount * (1 - multiplier), e.guarded[i])
        e.guarded[i] -= absorbed
        if (e.guarded[i] <= 0 && absorbed > 0) e.breaks++
        return amount - absorbed
      },
    },
  ]
}

export function tankPosition(c: AttackContext) {
  const { enemy: e, horde, target } = c
  if (e.definition.slot !== 1 && e.definition.slot !== 4) return
  const allies = horde
    .visibleNeighbors(e.center, 5 * U)
    .filter((a) => a !== e && !a.owner)
  const ally =
    e.definition.slot === 1
      ? allies[0]
      : allies
          .map((a) => ({
            a,
            n: allies.filter((b) => planar(a.center, b.center) < 3 * U).length,
          }))
          .sort((a, b) => b.n - a.n || a.a.life - b.a.life)[0]?.a
  if (!ally) return
  const at = offset(ally.position, direction(ally.position, target), 1.6 * U)
  if (planar(e.position, at) < 0.35 * U) {
    e.intent = 'hold'
    return e.position
  }
  return at
}

export function prepareTank(c: AttackContext) {
  const { enemy: e, target, horde } = c
  const slot = e.definition.slot
  if (slot === 0 && !inArc(e.position, e.facing, target, t.sector)) return false
  if (slot !== 0) aim(e, target)
  if (slot === 2) {
    if (!horde.space.clearTravel(e, e.facing, t.plow[1])) return false
    e.marks = [
      {
        at: e.position,
        to: offset(e.position, e.facing, t.plow[1]),
        width: t.plow[2],
        tone: 'danger',
        onGround: true,
      },
    ]
  } else if (slot === 3) {
    e.anchor = { ...e.position }
    e.marks = [{ at: e.anchor, radius: t.slam, tone: 'danger' }]
  } else if (slot === 1) {
    const at = offset(e.position, e.facing, e.radius + 0.19)
    if (
      !horde.space.floorAt(at, 0.2) ||
      !horde.nav.visible(e.center, above(at, 0.75))
    )
      return false
    e.marks = [{ at, radius: t.panel[1] / 2, tone: 'shield' }]
  } else
    warningArc(
      e,
      slot === 4 ? t.wave[0] : t.sector,
      e.radius + (slot === 4 ? t.wave[1] : t.swingReach),
    )
  return true
}

function deploy(c: AttackContext) {
  const { enemy: e, horde, now } = c,
    [hp, width, duration, trigger, wait] = t.panel
  const at = offset(
    above(e.position, e.height * 0.5),
    e.facing,
    e.radius + 0.19,
  )
  const panel = horde.addObject(
    e,
    'panel',
    at,
    vec(width, e.height * 0.83, 0.18),
    hp,
    yaw(e.facing),
    now + duration + wait + t.bash[1],
  )
  e.marks = []
  let elapsed = 0,
    strikeAt = Infinity,
    strike: AttackStep | undefined
  return active(e, duration + wait + t.bash[1] + 0.02, (next, dt) => {
    elapsed += dt
    if (horde.objects.get(panel.id) !== panel || panel.health <= 0) return true
    if (strike) {
      strike(next, dt)
      if (elapsed >= strikeAt + t.bash[1] - 1e-8) {
        horde.removeObject(panel.id)
        return true
      }
    } else if (elapsed + 1e-8 >= strikeAt) {
      horde.signal(e, 'pulse')
      strike = sector(next, t.sector, e.radius + t.swingReach, t.bash[1])
      e.timer = t.bash[1] + dt
    } else if (elapsed + 1e-8 >= duration && !Number.isFinite(strikeAt)) {
      horde.removeObject(panel.id)
      return true
    } else if (
      !Number.isFinite(strikeAt) &&
      planar(e.position, next.target) <= trigger &&
      inArc(e.position, e.facing, next.target, t.sector)
    ) {
      strikeAt = elapsed + wait
      warningArc(e, t.sector, e.radius + t.swingReach)
    }
  })
}

export function tank(c: AttackContext) {
  const e = c.enemy
  switch (e.definition.slot) {
    case 0:
      return sector(c, t.sector, e.radius + t.swingReach, t.bash[0])
    case 1:
      return deploy(c)
    case 2:
      return charge(c, t.plow[0], t.plow[1], t.plow[2] * 0.5)
    case 3:
      return impact(c, e.anchor!, t.slam)
    case 4:
      return sweepSector(
        c,
        t.wave[0],
        e.radius + t.wave[1],
        t.wave[2],
        e.radius,
      )
  }
}
