import type { Vec3 } from '../shared/math'
import type { DamageResult } from '../combat/damage/contracts'
import type { SurvivalRun } from '../run/SurvivalRun'
import type { EventBus } from '../core/events'
import type { PlayerMovementController } from '../player/movement/PlayerMovementController'
import type { WeaponController } from '../combat/weapons/WeaponController'
import type { ShotBehaviorContext } from '../combat/modifiers/WeaponModifier'

export const baseBonuses = {
  speed: 0,
  charges: 0,
  jumps: 0,
  drag: 1,
  recharge: 1,
  damage: 0,
  critical: 0,
  penetration: 0,
  rate: 0,
  perfectRate: 0,
  maxHealth: 0,
  killHeal: 0,
  damageTaken: 1,
  shield: 0,
  reviveHealth: 0,
}
export interface EffectContext {
  run: SurvivalRun
  player: () => PlayerMovementController
  weapon: WeaponController
  events: EventBus
  feedback: (label: string) => void
}
export interface CardEffect {
  impactOrder?: number
  beginShot?: (
    ctx: EffectContext,
    shot: Readonly<ShotBehaviorContext>,
    value: number,
    level: number,
  ) => (hit: DamageResult) => void
  slide?: (
    ctx: EffectContext,
    at: Vec3,
    speed: number,
    amount: number,
  ) => boolean
  bonuses?: (stats: typeof baseBonuses, value: number, level: number) => void
  equip?: (ctx: EffectContext, id: string) => void | (() => void)
  acquired?: (ctx: EffectContext, value: number) => void
  headshot?: (ctx: EffectContext) => void
  kill?: (ctx: EffectContext, head: boolean) => void
  perfect?: (ctx: EffectContext) => void
  afterShot?: (
    ctx: EffectContext,
    shot: Readonly<ShotBehaviorContext>,
    level: number,
  ) => void
}
export const add = (key: keyof typeof baseBonuses): CardEffect => ({
  bonuses: (stats, value, level) => {
    stats[key] += value * level
  },
})
export const reduce = (key: keyof typeof baseBonuses): CardEffect => ({
  bonuses: (stats, value, level) => {
    stats[key] *= (1 - value) ** level
  },
})
