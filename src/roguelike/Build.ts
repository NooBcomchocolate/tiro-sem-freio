import {
  cardIds,
  cards,
  draftTuning,
  type CardId,
  type Rarity,
} from './catalog'
import type { Random } from '../run/Random'
import type { MovementTuning } from '../config/game'
import type { WeaponDefinition } from '../config/combat'
export type Choice = CardId | 'heal' | 'refill' | 'dash'
export class Build {
  private levels = new Map<CardId, number>()
  level(id: CardId) {
    return this.levels.get(id) ?? 0
  }
  amount(id: CardId) {
    return this.level(id) * cards[id].value
  }
  acquire(id: CardId) {
    if (this.level(id) >= cards[id].max) return false
    this.levels.set(id, this.level(id) + 1)
    return true
  }
  entries() {
    return Array.from(this.levels, ([id, level]) => ({ id, level }))
  }
  offer(
    random: Random,
    wave: number,
    boss: boolean,
    tuning = draftTuning,
  ): Choice[] {
    const pool = cardIds.filter((id) => this.level(id) < cards[id].max)
    const result: Choice[] = []
    while (pool.length && result.length < 3) {
      let rarities = (Object.keys(tuning.weights) as Rarity[]).filter((r) =>
        pool.some((id) => cards[id].rarity === r),
      )
      if (boss && !result.length) {
        const high = rarities.filter((r) => r === 'Épica' || r === 'Lendária')
        if (high.length) rarities = high
      }
      const weights = rarities.map((r) =>
        Math.max(0, tuning.weights[r] + (wave - 1) * tuning.waveBonus[r]),
      )
      let roll = random.next() * weights.reduce((a, b) => a + b, 0)
      const rarity =
        rarities[rarities.findIndex((_, i) => (roll -= weights[i]) < 0)] ??
        rarities[0]
      const id = random.pick(pool.filter((id) => cards[id].rarity === rarity))
      result.push(id)
      pool.splice(pool.indexOf(id), 1)
    }
    return result.concat(
      (['heal', 'refill', 'dash'] as const).slice(0, 3 - result.length),
    )
  }
  movement(base: MovementTuning): MovementTuning {
    const drag = (1 - cards.friction.value) ** this.level('friction')
    return {
      ...base,
      max: base.max * (1 + this.amount('speed')),
      dashCharges: base.dashCharges + this.amount('thruster'),
      jumps: base.jumps + this.amount('jump'),
      groundDrag: base.groundDrag * drag,
      slideDrag: base.slideDrag * drag,
      airDrag: base.airDrag * drag,
      turnLoss: base.turnLoss * drag,
      dashRecharge:
        base.dashRecharge *
        (1 - cards.recharge.value) ** this.level('recharge'),
    }
  }
  weapon(base: WeaponDefinition, boost: boolean): WeaponDefinition {
    return {
      ...base,
      damage: base.damage * (1 + this.amount('caliber')),
      critical: base.critical + this.amount('precision'),
      penetration: base.penetration + this.amount('pierce'),
      interval:
        base.interval /
        (1 + this.amount('trigger') + (boost ? this.amount('perfect') : 0)),
    }
  }
}
