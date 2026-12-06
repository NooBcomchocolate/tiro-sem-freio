import type { WeaponDefinition } from '../../config/combat'
import type { DamageResult } from '../damage/contracts'
import type { ShotTrace } from '../hitDetection/contracts'
import type { DamageAction, DamageResolver } from '../damage/DamageResolver'

export interface ShotBehaviorContext {
  trace: ShotTrace
  impacts: readonly DamageResult[]
  action: DamageAction
  damage: DamageResolver
}

export interface WeaponModifier {
  readonly id: string
  readonly priority: number
  tune?(definition: WeaponDefinition): WeaponDefinition
  afterShot?(context: Readonly<ShotBehaviorContext>): void
}

export function orderWeaponModifiers(modifiers: readonly WeaponModifier[]) {
  return [...modifiers].sort((a, b) => a.priority - b.priority)
}
