import type { Vec3 } from '../../shared/math'
import type { DamageReceiver, HitRegion, Impact } from '../damage/contracts'
import type { ShotContext } from '../ShotContext'

export interface AimRay {
  origin: Vec3
  direction: Vec3
}

export interface TargetHitbox {
  target: DamageReceiver
  region: HitRegion
}

export interface TargetImpact extends Impact, TargetHitbox {
  distance: number
}

export interface ShotTrace {
  shot: ShotContext
  end: Vec3
  surface: Impact | null
  targets: readonly (Impact & {
    entityId: string
    region: HitRegion
    distance: number
  })[]
  assisted: boolean
  ammo: number
}
