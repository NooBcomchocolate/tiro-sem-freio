import { Build } from '../roguelike/Build'
export const survivalTuning = {
  base: 100,
  normalKill: 3,
  headKill: 5,
  wave: 20,
  fall: 30,
}
export class Health {
  hp: number
  spent = false
  constructor(
    private build: Build,
    private tuning = survivalTuning,
  ) {
    this.hp = tuning.base
  }
  get max() {
    return this.tuning.base + this.build.bonuses.maxHealth
  }
  heal(n: number) {
    if (this.hp > 0) this.hp = Math.min(this.max, this.hp + Math.max(0, n))
  }
  damage(raw: number, dashing: boolean, environment = false) {
    if (
      this.hp <= 0 ||
      raw <= 0 ||
      (!environment && dashing && this.build.bonuses.shield)
    )
      return 0
    const applied = Math.min(this.hp, raw * this.build.bonuses.damageTaken)
    this.hp -= applied
    if (!this.hp && !this.spent && this.build.bonuses.reviveHealth) {
      this.spent = true
      this.hp = Math.min(this.max, this.build.bonuses.reviveHealth)
    }
    return applied
  }
  kill(head: boolean) {
    this.heal(
      (head ? this.tuning.headKill : this.tuning.normalKill) +
        this.build.bonuses.killHeal,
    )
  }
}
