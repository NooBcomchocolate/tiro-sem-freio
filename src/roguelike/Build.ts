import {
  cards,
  rarities,
  draftTuning,
  type CardId,
  type CardDefinition,
  type RarityRule,
} from './catalog'
import { baseBonuses, type CardEffect, type EffectContext } from './effects'
import type { Random } from '../run/Random'
import type { MovementTuning } from '../config/game'
import type { WeaponDefinition } from '../config/combat'
export type Choice = CardId | 'heal' | 'refill' | 'dash'
export class Build {
  readonly info: Record<
    string,
    Pick<CardDefinition, 'name' | 'category' | 'rarity' | 'description'>
  > = Object.create(null)
  readonly bonuses = { ...baseBonuses }
  private ctx?: EffectContext
  private cleanup: (() => void)[] = []
  constructor(
    readonly catalog: Readonly<Record<string, CardDefinition>> = cards,
    private rules: Readonly<Record<string, RarityRule>> = rarities,
  ) {
    for (const [id, card] of Object.entries(catalog)) {
      const { name, category, rarity, description } = card
      this.info[id] = { name, category, rarity, description }
      if (
        ['heal', 'refill', 'dash'].includes(id) ||
        !Object.hasOwn(rules, card.rarity) ||
        !Number.isSafeInteger(card.max) ||
        card.max < 1
      )
        throw Error('Carta inválida: ' + id)
    }
  }
  bind(ctx: EffectContext) {
    this.ctx = ctx
  }
  forEachEffect(
    fn: (
      effect: CardEffect,
      ctx: EffectContext,
      level: number,
      value: number,
    ) => void,
  ) {
    if (this.ctx)
      for (const [id, level] of this.levels)
        fn(this.effects.get(id)!, this.ctx, level, this.catalog[id].value)
  }
  dispose() {
    for (const release of this.cleanup.splice(0).reverse()) release()
    this.ctx = undefined
  }
  private effects = new Map<string, CardEffect>()
  private levels = new Map<CardId, number>()
  level(id: CardId) {
    return this.levels.get(id) ?? 0
  }
  amount(id: CardId) {
    return this.level(id) * (this.catalog[id]?.value ?? 0)
  }
  acquire(id: CardId) {
    const def = this.catalog[id]
    if (!Object.hasOwn(this.catalog, id) || this.level(id) >= def.max)
      return false
    if (!this.effects.has(id))
      this.effects.set(
        id,
        typeof def.effect === 'function' ? def.effect() : def.effect,
      )
    const effect = this.effects.get(id)!
    this.levels.set(id, this.level(id) + 1)
    Object.assign(this.bonuses, baseBonuses)
    for (const [owned, level] of this.levels) {
      const card = this.catalog[owned]
      this.effects.get(owned)!.bonuses?.(this.bonuses, card.value, level)
    }
    if (this.ctx) {
      if (this.level(id) === 1) {
        const off = effect.equip?.(this.ctx, id)
        if (off) this.cleanup.push(off)
      }
      effect.acquired?.(this.ctx, def.value)
    }
    return true
  }
  entries() {
    return Array.from(this.levels, ([id, level]) => ({ id, level }))
  }
  offer(random: Random, wave: number, boss: boolean): Choice[] {
    const weight = (r: string) =>
      Math.max(
        0,
        this.rules[r].weight + (wave - 1) * (this.rules[r].waveBonus ?? 0),
      )
    const pool = Object.keys(this.catalog).filter(
      (id) =>
        this.level(id) < this.catalog[id].max &&
        weight(this.catalog[id].rarity) > 0,
    )
    const result: Choice[] = []
    while (pool.length && result.length < draftTuning.choices) {
      let rarities = Object.keys(this.rules).filter((r) =>
        pool.some((id) => this.catalog[id].rarity === r),
      )
      if (boss && !result.length) {
        const high = rarities.filter((r) => this.rules[r].boss)
        if (high.length) rarities = high
      }
      const weights = rarities.map(weight)
      let roll = random.next() * weights.reduce((a, b) => a + b, 0)
      const rarity =
        rarities[rarities.findIndex((_, i) => (roll -= weights[i]) < 0)] ??
        rarities[0]
      const id = random.pick(
        pool.filter((id) => this.catalog[id].rarity === rarity),
      )
      result.push(id)
      pool.splice(pool.indexOf(id), 1)
    }
    return result.concat(
      (['heal', 'refill', 'dash'] as const).slice(
        0,
        draftTuning.choices - result.length,
      ),
    )
  }
  movement(base: MovementTuning): MovementTuning {
    const drag = this.bonuses.drag
    return {
      ...base,
      max: base.max * (1 + this.bonuses.speed),
      dashCharges: base.dashCharges + this.bonuses.charges,
      jumps: base.jumps + this.bonuses.jumps,
      groundDrag: base.groundDrag * drag,
      slideDrag: base.slideDrag * drag,
      airDrag: base.airDrag * drag,
      turnLoss: base.turnLoss * drag,
      dashRecharge: base.dashRecharge * this.bonuses.recharge,
    }
  }
  weapon(base: WeaponDefinition, boost: boolean): WeaponDefinition {
    return {
      ...base,
      damage: base.damage * (1 + this.bonuses.damage),
      critical: base.critical + this.bonuses.critical,
      penetration: base.penetration + this.bonuses.penetration,
      interval:
        base.interval /
        (1 + this.bonuses.rate + (boost ? this.bonuses.perfectRate : 0)),
    }
  }
}
