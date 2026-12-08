import { hostileTuning } from './tuning'
import type { Attack, Enemy, Intent } from './Enemy'
interface Decision {
  intent: Intent
  attack?: Attack
}
export type Behavior = (
  e: Enemy,
  distance: number,
  visible: boolean,
) => Decision
const melee: Behavior = (e, d, v) =>
  d <= e.definition.range && v
    ? { intent: 'hold', attack: 'melee' }
    : { intent: 'chase' }
export const behaviors: Record<string, Behavior> = {
  rusher: melee,
  tank: melee,
  leaper: (e, d, v) =>
    v && d < e.definition.range
      ? { intent: 'hold', attack: 'leap' }
      : { intent: 'chase' },
  shooter: (e, d, v) =>
    !v || d > e.definition.range
      ? { intent: 'chase' }
      : d < hostileTuning.retreatDistance
        ? { intent: 'retreat', attack: 'bolt' }
        : { intent: 'hold', attack: 'bolt' },
  support: (e, d) => ({
    intent: d < e.definition.range ? 'retreat' : 'chase',
    attack: 'aura',
  }),
}
export const bossBehavior: Behavior = (e, dist, visible) => {
  if (
    e.definition.attacks.fan &&
    visible &&
    dist < hostileTuning.bossRange &&
    (dist > e.definition.range || e.attacks % 2 === 0)
  )
    return { intent: 'hold', attack: 'fan' } as const
  return e.definition.decide(e, dist, visible)
}

export function decide(e: Enemy, dist: number, visible: boolean) {
  const behavior =
    e.spec.rank === 'boss'
      ? (e.definition.bossBehavior ?? e.definition.decide)
      : e.definition.decide
  return behavior(e, dist, visible)
}
