import type { Vec3 } from '../../shared/math'
import type { ShotContext } from '../ShotContext'

export type HitRegion =
  | { kind: 'body' }
  | { kind: 'head' }
  | { kind: 'weak'; id: string; multiplier: number }

export interface DamageSource {
  readonly actionId: string
  readonly effectId: string
  readonly parentEffectId: string | null
  readonly actorId: string
  readonly kind: string
  readonly depth: number
}

export interface Impact {
  position: Vec3
  normal: Vec3
  direction: Vec3
}

export interface DamageContext {
  time: number
  source: DamageSource
  impact: Impact
  shot?: ShotContext
  penetrationIndex: number
  region?: HitRegion
}

export interface DamageModifier {
  readonly id: string
  readonly priority: number
  apply(amount: number, context: Readonly<DamageContext>): number
}

export interface DamageReceiver {
  readonly id: string
  readonly life: number
  health: number
  readonly interceptsOverflow?: boolean
  readonly defense?: readonly DamageModifier[]
}

export interface DamageRequest {
  context: DamageContext
  target: DamageReceiver
  region: HitRegion
  base: number
  offense?: readonly DamageModifier[]
  kinetic?: number
  perfect?: number
  headshot?: number
  retention?: number
}

export interface DamageResult {
  context: DamageContext
  entityId: string
  life: number
  region: HitRegion
  critical: boolean
  finalDamage: number
  applied: number
  health: number
  eliminated: boolean
  factors: {
    base: number
    kinetic: number
    perfect: number
    region: number
    penetration: number
    beforeDefense: number
  }
}
