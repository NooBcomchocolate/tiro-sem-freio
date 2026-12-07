import { DamageAction, DamageResolver } from '../combat/damage/DamageResolver'
import type { DamageResult, DamageSource } from '../combat/damage/contracts'
import type {
  ShotBehaviorContext,
  WeaponModifier,
} from '../combat/modifiers/WeaponModifier'
import type { WeaponDefinition } from '../config/combat'
import type { Horde } from '../enemies/Horde'
import type { Enemy } from '../enemies/Enemy'
import { distance } from '../enemies/Navigation'
import { vec, type Vec3 } from '../shared/math'
import { Build } from './Build'
import { draftTuning as t } from './catalog'

export class CombatUpgrades implements WeaponModifier {
  readonly id = 'run-build'
  readonly priority = 10
  private ready = 0
  private sequence = 0
  boostUntil = 0
  now = 0
  constructor(
    private build: Build,
    private horde: Horde,
    private damage: DamageResolver,
  ) {}
  tune(base: WeaponDefinition) {
    return this.build.weapon(base, this.boostUntil > this.now)
  }
  private hit(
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
  private shock(action: DamageAction, result: DamageResult) {
    const power = this.build.amount('shock')
    if (!power || !result.eliminated || result.region.kind !== 'head') return
    const source = action.secondary(result.context.source, 'shockwave')
    if (!source) return
    const from = result.context.impact.position
    for (const target of this.horde.visibleNeighbors(from, t.shockRadius))
      this.hit(action, source, from, target, power)
  }
  afterShot({ action, impacts }: Readonly<ShotBehaviorContext>) {
    const level = this.build.level('ricochet')
    let remaining = level
    const struck = new Set(impacts.map((i) => i.entityId))
    for (const impact of impacts) {
      this.shock(action, impact)
      if (!remaining) continue
      const from = impact.context.impact.position,
        source = action.secondary(impact.context.source, 'ricochet')
      if (!source) continue
      const candidates = this.horde
        .visibleNeighbors(from, t.ricochetRadius)
        .filter((e) => !struck.has(e.id))
      for (const target of candidates.slice(0, remaining)) {
        remaining--
        struck.add(target.id)
        this.hit(
          action,
          source,
          from,
          target,
          impact.factors.beforeDefense * t.retention[level - 1],
        )
      }
    }
  }
  slide(at: Vec3, speed: number, sliding: boolean) {
    const power = this.build.amount('impact')
    if (!power || !sliding || speed < t.impactSpeed || this.now < this.ready)
      return false
    const targets = this.horde.visibleNeighbors(at, t.impactRadius)
    if (!targets.length) return false
    const action = new DamageAction(
      'slide:' + ++this.sequence,
      'player',
      'slide',
    )
    const source = action.secondary(action.root, 'impact')!
    this.ready = this.now + t.impactCooldown
    for (const target of targets) this.hit(action, source, at, target, power)
    return true
  }
}
