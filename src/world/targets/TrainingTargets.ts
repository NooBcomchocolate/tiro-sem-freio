import R from '@dimforge/rapier3d-compat'
import type { DamageReceiver } from '../../combat/damage/contracts'
import type { TargetHitbox } from '../../combat/hitDetection/contracts'
import { combatConfig } from '../../config/combat'
import type { EventBus } from '../../core/events'
import { vec, type Vec3 } from '../../shared/math'
import type { TargetDefinition, TargetRegion } from './definitions'

export interface TrainingTarget extends DamageReceiver {
  life: number
  definition: TargetDefinition
  position: Vec3
  previous: Vec3
  hitboxes: { part: TargetRegion; collider: R.Collider }[]
  respawnAt: number
  flashUntil: number
}

export class TrainingTargets {
  readonly entities = new Map<string, TrainingTarget>()
  private off: (() => void)[]

  constructor(
    private world: R.World,
    private hitboxes: Map<number, TargetHitbox>,
    definitions: readonly TargetDefinition[],
    events: EventBus,
  ) {
    for (const definition of definitions) {
      if (this.entities.has(definition.id))
        throw new Error('Identificador de alvo repetido: ' + definition.id)
      const target: TrainingTarget = {
        id: definition.id,
        life: 0,
        health: definition.health,
        definition,
        previous: { ...definition.at },
        position: { ...definition.at },
        hitboxes: [],
        respawnAt: Infinity,
        flashUntil: 0,
      }
      for (const part of definition.regions) {
        const { x, y, z } = part.size
        const collider = world.createCollider(
          R.ColliderDesc.cuboid(x / 2, y / 2, z / 2).setSensor(true),
        )
        target.hitboxes.push({ part, collider })
        this.hitboxes.set(collider.handle, { target, region: part.region })
      }
      this.position(target, 0, true)
      this.entities.set(target.id, target)
    }
    this.off = [
      events.on('DAMAGE_APPLIED', ({ entityId, life, context }) => {
        const target = this.entities.get(entityId)
        if (target?.life === life)
          target.flashUntil = context.time + combatConfig.targets.flash
      }),
      events.on('TARGET_ELIMINATED', ({ entityId, life, context }) => {
        const target = this.entities.get(entityId)
        if (target?.life !== life) return
        const delay = target.definition.respawn
        target.respawnAt = delay === null ? Infinity : context.time + delay
        for (const { collider } of target.hitboxes) collider.setEnabled(false)
      }),
    ]
  }

  private position(target: TrainingTarget, time: number, snap: boolean) {
    const { at, movement } = target.definition
    const factor = movement
      ? Math.sin((time / movement.period) * 2 * Math.PI)
      : 0
    Object.assign(target.previous, target.position)
    const { position } = target
    position.x = at.x + (movement?.offset.x ?? 0) * factor
    position.y = at.y + (movement?.offset.y ?? 0) * factor
    position.z = at.z + (movement?.offset.z ?? 0) * factor
    if (snap) Object.assign(target.previous, position)
    for (const { part, collider } of target.hitboxes) {
      const o = part.offset
      collider.setTranslation(
        vec(position.x + o.x, position.y + o.y, position.z + o.z),
      )
    }
  }

  private restore(target: TrainingTarget, time: number) {
    target.life++
    target.health = target.definition.health
    target.flashUntil = 0
    target.respawnAt = Infinity
    this.position(target, time, true)
    for (const { collider } of target.hitboxes) collider.setEnabled(true)
  }

  step(time: number) {
    for (const target of this.entities.values()) {
      if (time >= target.respawnAt) this.restore(target, time)
      else if (target.health > 0 && target.definition.movement)
        this.position(target, time, false)
    }
  }

  reset() {
    for (const target of this.entities.values()) this.restore(target, 0)
  }

  dispose() {
    this.off.forEach((fn) => fn())
    for (const target of this.entities.values()) {
      for (const { collider } of target.hitboxes) {
        this.hitboxes.delete(collider.handle)
        this.world.removeCollider(collider, false)
      }
    }
    this.entities.clear()
  }
}
