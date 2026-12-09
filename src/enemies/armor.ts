import type R from '@dimforge/rapier3d-compat'
import type { HitRegion } from '../combat/damage/contracts'
import { Vec3 } from '../shared/math'
export interface ExtraRegion {
  shape: R.ColliderDesc
  region: HitRegion
  position: () => Vec3
  oriented?: boolean
  enabled?: () => boolean
}
