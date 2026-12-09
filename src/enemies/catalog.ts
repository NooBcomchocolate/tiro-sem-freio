import type { DamageModifier } from '../combat/damage/contracts'
import type { ExtraRegion } from './armor'
import type { Enemy } from './Enemy'
import type { Vec3 } from '../shared/math'
import { canonicalBehavior, type Behavior } from './behaviors'
import type { AttackContext, AttackHandler } from './attacks'
import { melee, prepareMelee } from './melees'
import { mage, prepareMage } from './mages'
import { ranger, prepareRanger } from './rangers'
import { support, prepareSupport, supportPosition } from './support'
import {
  tank,
  prepareTank,
  tankDefense,
  tankRegions,
  tankPosition,
} from './tanks'
import { hero, prepareHero, heroDefense, heroRegions } from './heroes'
import { canonicalModel, type Model, type EnemyVisual } from './models'
import { arrival, lineup, palettes, type EnemyClass } from './roster'
export { hostileTuning } from './tuning'
export interface EnemyDefinition {
  hp: number
  cost: number
  wave: number
  speed: number
  range: number
  windup: number
  recovery: number
  interval?: number
  damage: number
  radius: number
  height: number
  color: number
  name?: string
  group?: EnemyClass
  slot?: number
  largeWarning?: boolean
  bossBehavior?: Behavior
  decide: Behavior
  prepare?: (c: AttackContext) => boolean
  reposition?: (c: AttackContext) => Vec3 | undefined
  attacks: Record<string, AttackHandler>
  visualRadiusScale?: number
  model?: Model
  createVisual?: (enemy: Enemy) => EnemyVisual
  standardLegs?: boolean
  extraRegions?: (enemy: Enemy) => ExtraRegion[]
  defense?: (enemy: Enemy) => DamageModifier[]
  bossName?: string
  boss?: boolean
  event?: string
}

const classes = {
  melee: { prepare: prepareMelee, attacks: { primary: melee } },
  mage: { prepare: prepareMage, attacks: { primary: mage } },
  ranger: { prepare: prepareRanger, attacks: { primary: ranger } },
  suporte: {
    prepare: prepareSupport,
    attacks: { primary: support },
    reposition: supportPosition,
  },
  tank: {
    prepare: prepareTank,
    attacks: { primary: tank },
    defense: tankDefense,
    extraRegions: tankRegions,
    reposition: tankPosition,
  },
  heroi: {
    prepare: prepareHero,
    attacks: { primary: hero },
    defense: heroDefense,
    extraRegions: heroRegions,
  },
}

export const archetypes: Record<string, EnemyDefinition> = Object.fromEntries(
  Object.entries(lineup).map(([id, data]) => [
    id,
    {
      ...data,
      ...classes[data.group],
      decide: canonicalBehavior,
      model: canonicalModel,
      visualRadiusScale: 2.5,
      wave: arrival[data.group][data.slot],
      cost: 1 + data.slot + Number(data.group === 'tank') * 2,
      color: palettes[data.group][0],
      boss: data.group === 'heroi',
      bossName: data.group === 'heroi' ? data.name : undefined,
      largeWarning:
        data.group === 'mage' || (data.group === 'ranger' && data.slot >= 3),
      event:
        data.slot === 0 && data.group !== 'heroi'
          ? 'Incursão de ' + data.name
          : undefined,
    },
  ]),
)
export type Kind = string
export const kinds = Object.keys(archetypes)
export type Rank = 'normal' | 'elite' | 'boss'
export interface Spawn {
  kind: Kind
  rank: Rank
}
