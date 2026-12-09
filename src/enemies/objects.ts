import R from '@dimforge/rapier3d-compat'
import type { DamageModifier, DamageReceiver } from '../combat/damage/contracts'
import type { Vec3 } from '../shared/math'
import type { Mark } from './attacks'

export type ObjectKind = 'panel' | 'drone' | 'pillar' | 'anchor' | 'fuse'
export class FieldObject implements DamageReceiver {
  health: number
  openUntil = 0
  used = false
  now = 0
  get interceptsOverflow() {
    return this.kind === 'panel'
  }
  readonly defense: DamageModifier[]
  tick?: (now: number) => void
  constructor(
    readonly id: string,
    readonly life: number,
    readonly owner: string,
    readonly kind: ObjectKind,
    readonly at: Vec3,
    readonly size: Vec3,
    readonly max: number,
    readonly collider: R.Collider,
    readonly solid?: R.Collider,
    readonly yaw = 0,
    readonly expires = Infinity,
  ) {
    this.health = max
    this.defense =
      kind === 'anchor'
        ? [
            {
              id: 'casca-temporal',
              priority: 0,
              apply: (amount) => (this.now < this.openUntil ? amount : 0),
            },
          ]
        : []
  }
}
export interface Hazard {
  owner: string
  mark: Mark
  end: number
  step: (now: number, target: Vec3, hurt: (n: number) => void) => void
}
