import type { waveTuning } from '../waves/tuning'
import { archetypes, type EnemyDefinition } from '../enemies/catalog'
import {
  cards,
  rarities,
  type CardDefinition,
  type RarityRule,
} from '../roguelike/catalog'
export interface RunContent {
  waves?: typeof waveTuning
  enemies: Record<string, EnemyDefinition>
  cards: Record<string, CardDefinition>
  rarities: Record<string, RarityRule>
}
export const runContent: RunContent = { enemies: archetypes, cards, rarities }
