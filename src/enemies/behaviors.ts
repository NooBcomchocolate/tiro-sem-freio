import type { Attack, Enemy, Intent } from './Enemy'
import { meleeIds, settings, U } from './roster'
interface Decision {
  intent: Intent
  attack?: Attack
}
export type Behavior = (
  e: Enemy,
  distance: number,
  visible: boolean,
) => Decision

const bands = {
  melee: [
    [0, 0],
    [2, 5],
    [0, 0],
    [1.2, 2.8],
    [1, 2],
  ],
  mage: [
    [3, 5],
    [4, 6],
    [3, 6],
    [4, 6],
    [4, 7],
  ],
  ranger: [
    [4, 6],
    [4, 6],
    [2.5, 4],
    [6, 9],
    [4, 7],
  ],
  suporte: [
    [2, 4],
    [3, 5],
    [3, 5],
    [3, 5],
    [3, 6],
  ],
  tank: [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  heroi: [
    [3, 5],
    [2.5, 3.5],
    [2.5, 6],
    [4, 6],
    [4, 7],
  ],
}
export const canonicalBehavior: Behavior = (e, distance, visible) => {
  const { group, slot, range } = e.definition
  if (!group || slot === undefined) return { intent: 'chase' }
  const [min, max] = bands[group][slot]
  const minimum =
    settings.minimumRange[e.spec.kind as keyof typeof settings.minimumRange] ??
    0
  const margin = e.intent === 'retreat' ? settings.chase.margin : 0
  const intent =
    !visible || distance > max * U + margin
      ? 'chase'
      : distance < min * U + margin
        ? 'retreat'
        : 'orbit'
  const withoutSight = group === 'suporte' || e.spec.kind === 'ranger_prisma'
  const attack =
    (visible || withoutSight) && distance <= range && distance >= minimum
  return {
    intent: group === 'melee' && slot !== 4 ? 'chase' : intent,
    attack: attack || group === 'suporte' ? 'primary' : undefined,
  }
}
export const minionBehavior: Behavior = (e, d, v) =>
  d <= e.definition.range && v
    ? { intent: 'hold', attack: 'primary' }
    : { intent: 'chase' }

export function decide(e: Enemy, dist: number, visible: boolean) {
  const behavior =
    e.spec.rank === 'boss'
      ? (e.definition.bossBehavior ?? e.definition.decide)
      : e.definition.decide
  const decision = behavior(e, dist, visible)
  if (e.spec.kind === meleeIds[4] && visible && dist <= 2 * U)
    decision.intent = 'orbit'
  return decision
}
