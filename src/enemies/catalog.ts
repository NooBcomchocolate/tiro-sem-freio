import { armorRegions, frontalDefense } from './armor'
import { melees } from './melees'
import type { Enemy } from './Enemy'
import { bossBehavior, behaviors, type Behavior } from './behaviors'
import { attacks, type AttackHandler } from './attacks'
import { models, type Model, type EnemyVisual } from './models'
export { hostileTuning } from './tuning'
export interface EnemyDefinition {
  interval?: number
  hp: number
  cost: number
  wave: number
  speed: number
  range: number
  windup: number
  recovery: number
  damage: number
  radius: number
  height: number
  color: number
  bossBehavior?: Behavior
  decide: Behavior
  attacks: Record<string, AttackHandler>
  visualRadiusScale?: number
  model?: Model
  createVisual?: (enemy: Enemy) => EnemyVisual
  standardLegs?: boolean
  extraRegions?: typeof armorRegions
  defense?: typeof frontalDefense
  bossName?: string
  boss?: boolean
  event?: string
}
export const archetypes: Record<string, EnemyDefinition> = {
  rusher: {
    bossBehavior,
    decide: behaviors.rusher,
    visualRadiusScale: 4,
    model: models.rusher,
    attacks,
    event: 'Invasão de Rushers',
    standardLegs: true,
    hp: 100,
    cost: 1,
    wave: 1,
    speed: 6.1,
    range: 1.8,
    windup: 0.44,
    recovery: 0.85,
    damage: 10,
    radius: 0.44,
    height: 1.55,
    color: 0xdc4937,
  },
  leaper: {
    bossBehavior,
    decide: behaviors.leaper,
    visualRadiusScale: 4,
    model: models.leaper,
    attacks,
    event: 'Incursão de Leapers',
    hp: 150,
    cost: 2,
    wave: 3,
    speed: 4.2,
    range: 10,
    windup: 0.65,
    recovery: 1.35,
    damage: 17,
    radius: 0.43,
    height: 1.95,
    color: 0xf6ae31,
  },
  shooter: {
    bossBehavior,
    decide: behaviors.shooter,
    visualRadiusScale: 4,
    model: models.shooter,
    attacks,
    event: 'Cerco de Shooters',
    standardLegs: true,
    hp: 100,
    cost: 3,
    wave: 5,
    speed: 3.5,
    range: 24,
    windup: 0.85,
    recovery: 1.8,
    damage: 13,
    radius: 0.48,
    height: 1.8,
    color: 0x369cdc,
  },
  tank: {
    bossBehavior,
    decide: behaviors.tank,
    visualRadiusScale: 4,
    model: models.tank,
    attacks,
    event: 'Formação blindada',
    standardLegs: true,
    extraRegions: armorRegions,
    defense: frontalDefense,
    bossName: 'Bastião',
    boss: true,
    hp: 600,
    cost: 5,
    wave: 7,
    speed: 2.7,
    range: 2.7,
    windup: 0.95,
    recovery: 1.8,
    damage: 30,
    radius: 0.8,
    height: 2.6,
    color: 0x8b929b,
  },
  support: {
    bossBehavior,
    decide: behaviors.support,
    visualRadiusScale: 4,
    model: models.support,
    attacks,
    event: 'Rede de Supports',
    standardLegs: true,
    hp: 200,
    cost: 4,
    wave: 9,
    speed: 4.1,
    range: 10,
    windup: 0.65,
    recovery: 1.8,
    damage: 5,
    radius: 0.5,
    height: 1.7,
    color: 0xb07ce0,
  },
}
Object.assign(archetypes, melees)
export type Kind = string
export const kinds = Object.keys(archetypes)
export type Rank = 'normal' | 'elite' | 'boss'
export interface Spawn {
  kind: Kind
  rank: Rank
}
