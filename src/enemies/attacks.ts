import type { Enemy } from './Enemy'
import type { Horde } from './Horde'
import { distance } from './Navigation'
import { fanAngles, hostileTuning as t } from './tuning'
import { vec, type Vec3 } from '../shared/math'
export interface AttackContext {
  enemy: Enemy
  horde: Horde
  target: Vec3
  damage: number
  now: number
  hurt: (amount: number) => void
}
export type AttackHandler = (context: AttackContext) => void | AttackStep
const bolt: AttackHandler = ({ enemy: e, horde, damage }) => {
  if (horde.nav.visible(e.center, e.aimPoint))
    for (const angle of e.attack === 'fan' ? fanAngles(e.wave) : [0])
      horde.bolts.launch(e.center, e.aimPoint, damage, angle)
}
export const attacks: Record<string, AttackHandler> = {
  melee: ({ enemy: e, horde, target, damage, hurt }) => {
    if (
      distance(e.center, target) <= e.definition.range + t.meleeTolerance &&
      horde.nav.visible(e.center, target)
    )
      hurt(damage)
  },
  leap: ({ enemy: e, target: to }) => {
    const at = e.center
    const flight = t.leapTime
    e.velocity = vec(
      (to.x - at.x) / flight,
      Math.min(
        t.leapMaxSpeed,
        Math.max(
          t.leapMinSpeed,
          (to.y - at.y) / flight + (t.gravity * flight) / 2,
        ),
      ),
      (to.z - at.z) / flight,
    )
    e.phase = 'attack'
    e.timer = flight + t.leapGrace
    return leapStep
  },
  bolt,
  fan: bolt,
  aura: ({ enemy: e, horde, now }) => {
    for (const ally of horde.visibleNeighbors(e.center, t.auraRadius))
      if (ally !== e) ally.buffUntil = now + t.auraDuration
  },
}

export type AttackStep = (context: AttackContext, dt: number) => boolean | void
const leapStep: AttackStep = ({ enemy, horde, target, damage, hurt }) => {
  const contact =
    distance(enemy.center, target) < t.leapContact &&
    horde.nav.visible(enemy.center, target)
  if (contact) hurt(damage)
  return contact || enemy.velocity.y === 0
}
