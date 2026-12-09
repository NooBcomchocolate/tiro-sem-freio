import { combatConfig } from '../../config/combat'
import type { EventBus } from '../../core/events'
import { clamp } from '../../shared/math'

import type {
  DamageContext,
  DamageModifier,
  DamageRequest,
  DamageResult,
  DamageSource,
} from './contracts'

export function kineticBonus(speed: number, tuning = combatConfig.kinetic) {
  return clamp((speed - tuning.threshold) / tuning.span, 0, 1) * tuning.maxBonus
}

function applyModifiers(
  amount: number,
  context: DamageContext,
  modifiers?: readonly DamageModifier[],
) {
  if (!modifiers?.length) return amount
  return [...modifiers]
    .sort((a, b) => a.priority - b.priority)
    .reduce((value, modifier) => modifier.apply(value, context), amount)
}

// Share this instance across every impact and descendant of the same action.
export class DamageAction {
  readonly root: DamageSource
  private claims = new Map<DamageSource, Set<string>>()

  constructor(id: string, actorId: string, kind: string) {
    this.root = {
      actionId: id,
      effectId: id,
      parentEffectId: null,
      actorId,
      kind,
      depth: 0,
    }
    this.claims.set(this.root, new Set())
  }

  secondary(parent: DamageSource, kind: string): DamageSource | null {
    if (
      !this.claims.has(parent) ||
      parent.depth >= combatConfig.damage.maxSecondaryDepth
    )
      return null
    const source: DamageSource = {
      ...parent,
      kind,
      parentEffectId: parent.effectId,
      effectId: this.root.actionId + '/' + this.claims.size,
      depth: parent.depth + 1,
    }
    this.claims.set(source, new Set())
    return source
  }

  claim(source: DamageSource, target: string) {
    const claims = this.claims.get(source)
    if (!claims || claims.has(target)) return false
    claims.add(target)
    return true
  }
}

export class DamageResolver {
  constructor(private events: EventBus) {}

  apply(action: DamageAction, request: DamageRequest): DamageResult | null {
    const { target, context, region } = request
    if (
      target.health <= 0 ||
      !action.claim(context.source, target.id + '@' + target.life)
    )
      return null
    const base = applyModifiers(request.base, context, request.offense)
    const kinetic = 1 + (request.kinetic ?? 0)
    const perfect = request.perfect ?? 1
    const regionFactor =
      region.kind === 'head'
        ? (request.headshot ?? 1)
        : region.kind === 'weak'
          ? region.multiplier
          : 1
    const penetration = (request.retention ?? 1) ** context.penetrationIndex
    const beforeDefense = base * kinetic * perfect * regionFactor * penetration
    const finalDamage = Math.max(
      0,
      applyModifiers(beforeDefense, { ...context, region }, target.defense),
    )
    if (!Number.isFinite(finalDamage)) return null
    const applied = Math.min(finalDamage, target.health)
    target.health -= applied
    const result: DamageResult = {
      context,
      entityId: target.id,
      life: target.life,
      region,
      critical: region.kind !== 'body',
      finalDamage,
      applied,
      health: target.health,
      eliminated: target.health === 0,
      factors: {
        base,
        kinetic,
        perfect,
        region: regionFactor,
        penetration,
        beforeDefense,
      },
    }
    this.events.emit('HIT_CONFIRMED', result)
    if (result.critical) this.events.emit('CRITICAL_HIT', result)
    if (applied > 0) this.events.emit('DAMAGE_APPLIED', result)
    if (result.eliminated) this.events.emit('TARGET_ELIMINATED', result)
    return result
  }
}
