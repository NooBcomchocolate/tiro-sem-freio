import { DamageAction, DamageResolver } from '../combat/damage/DamageResolver'
import type { DamageResult, DamageSource } from '../combat/damage/contracts'
import type {
  ShotBehaviorContext,
  WeaponModifier,
} from '../combat/modifiers/WeaponModifier'
import type { WeaponDefinition } from '../config/combat'
import type { Enemy } from '../enemies/Enemy'
import { distance } from '../enemies/Navigation'
import { vec, type Vec3 } from '../shared/math'
import { Build } from './Build'

export class CombatUpgrades implements WeaponModifier {
  readonly id = 'run-build'
  readonly priority = 10
  boostUntil = 0
  now = 0
  constructor(
    private build: Build,
    private damage: DamageResolver,
  ) {}
  tune(base: WeaponDefinition) {
    return this.build.weapon(base, this.boostUntil > this.now)
  }
  hit(
    action: DamageAction,
    source: DamageSource,
    from: Vec3,
    target: Enemy,
    amount: number,
  ) {
    const position = target.center,
      d = distance(from, position) || 1
    const direction = vec(
      (position.x - from.x) / d,
      (position.y - from.y) / d,
      (position.z - from.z) / d,
    )
    this.damage.apply(action, {
      context: {
        time: this.now,
        source,
        penetrationIndex: 0,
        impact: {
          position,
          direction,
          normal: vec(-direction.x, -direction.y, -direction.z),
        },
      },
      target,
      base: amount,
      region: { kind: 'body' },
    })
  }
  afterShot(shot: Readonly<ShotBehaviorContext>) {
    const handlers: { order: number; hit: (result: DamageResult) => void }[] =
      []
    this.build.forEachEffect((effect, ctx, level, value) => {
      const hit = effect.beginShot?.(ctx, shot, value, level)
      if (hit) handlers.push({ order: effect.impactOrder ?? 0, hit })
    })
    handlers.sort((a, b) => a.order - b.order)
    for (const result of shot.impacts)
      for (const handler of handlers) handler.hit(result)
    this.build.forEachEffect((effect, ctx, level) =>
      effect.afterShot?.(ctx, shot, level),
    )
  }
  slide(at: Vec3, speed: number, sliding: boolean) {
    if (!sliding) return false
    let applied = false
    this.build.forEachEffect((effect, ctx, level, value) => {
      if (effect.slide?.(ctx, at, speed, level * value)) applied = true
    })
    return applied
  }
}
