import R from '@dimforge/rapier3d-compat'
import type { Enemy } from './Enemy'
import type { DamageModifier, HitRegion } from '../combat/damage/contracts'
import { vec, type Vec3 } from '../shared/math'
import { hostileTuning as t } from './tuning'
export interface ExtraRegion {
  shape: R.ColliderDesc
  region: HitRegion
  position: () => Vec3
}
export function armorRegions(e: Enemy): ExtraRegion[] {
  return [
    {
      shape: R.ColliderDesc.ball(e.radius * 0.46),
      region: { kind: 'weak', id: 'reator', multiplier: t.weakFactor },
      position: () =>
        vec(
          e.position.x - e.facing.x * e.radius,
          e.position.y + e.height * 0.53,
          e.position.z - e.facing.z * e.radius,
        ),
    },
  ]
}
export function frontalDefense(e: Enemy): DamageModifier[] {
  return [
    {
      id: 'placa-frontal',
      priority: 10,
      apply: (amount, c) => {
        const d = c.impact.direction
        return e.facing.x * d.x + e.facing.z * d.z < t.armorDot &&
          c.impact.position.y < e.position.y + e.height * t.armorHeight
          ? amount * t.armorFactor
          : amount
      },
    },
  ]
}
