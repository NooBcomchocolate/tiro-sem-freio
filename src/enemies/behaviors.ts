import type { Kind } from './catalog'
import { hostileTuning } from './catalog'
import type { Attack, Enemy, Intent } from './Enemy'
interface Decision {
  intent: Intent
  attack?: Attack
}
type Behavior = (e: Enemy, distance: number, visible: boolean) => Decision
const melee: Behavior = (e, d, v) =>
  d <= e.definition.range && v
    ? { intent: 'hold', attack: 'melee' }
    : { intent: 'chase' }
const behaviors: Record<Kind, Behavior> = {
  rusher: melee,
  tank: melee,
  leaper: (e, d, v) =>
    v && d < e.definition.range
      ? { intent: 'hold', attack: 'leap' }
      : { intent: 'chase' },
  shooter: (e, d, v) =>
    !v || d > e.definition.range
      ? { intent: 'chase' }
      : d < 6
        ? { intent: 'retreat', attack: 'bolt' }
        : { intent: 'hold', attack: 'bolt' },
  support: (e, d) => ({
    intent: d < e.definition.range ? 'retreat' : 'chase',
    attack: 'aura',
  }),
}
export function decide(e: Enemy, dist: number, visible: boolean) {
  if (
    e.spec.rank === 'boss' &&
    visible &&
    dist < hostileTuning.bossRange &&
    (dist > e.definition.range || e.attacks % 2 === 0)
  )
    return { intent: 'hold', attack: 'fan' } as const
  return behaviors[e.spec.kind](e, dist, visible)
}
