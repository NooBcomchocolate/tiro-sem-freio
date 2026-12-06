import type { WeaponDefinition } from '../config/combat'
import type { EventBus } from '../core/events'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import type { AimRay, ShotTrace, TargetHitbox } from './hitDetection/contracts'
import type { DamageResult } from './damage/contracts'
import {
  classifyShot,
  type ShotContext,
  type ShotMovement,
} from './ShotContext'
import {
  DamageAction,
  DamageResolver,
  kineticBonus,
} from './damage/DamageResolver'
import { Hitscan } from './hitDetection/Hitscan'
import type { WeaponModifier } from './modifiers/WeaponModifier'
import { WeaponController } from './weapons/WeaponController'

export class CombatSystem {
  time = 0
  readonly weapon: WeaponController
  lastTrace: ShotTrace | null = null
  lastDamage: readonly DamageResult[] = []
  private sequence = 0
  private wallJump = -Infinity
  private slamBounce = -Infinity
  private hitscan: Hitscan
  private damage: DamageResolver
  private off: (() => void)[]

  constructor(
    physics: CapsuleWorld,
    hitboxes: ReadonlyMap<number, TargetHitbox>,
    private events: EventBus,
    definition: WeaponDefinition,
    modifiers: readonly WeaponModifier[] = [],
  ) {
    this.weapon = new WeaponController(definition, events, modifiers)
    this.hitscan = new Hitscan(physics, hitboxes)
    this.damage = new DamageResolver(events)
    const clearMovement = () => {
      this.wallJump = this.slamBounce = -Infinity
    }
    this.off = [
      events.on('PLAYER_WALL_JUMPED', () => {
        this.wallJump = this.time
      }),
      events.on('PLAYER_JUMPED', ({ kind }) => {
        if (kind === 'bounce') this.slamBounce = this.time
      }),
      events.on('PLAYER_LANDED', clearMovement),
      events.on('PLAYER_RESPAWNED', clearMovement),
    ]
  }

  fire(
    movement: Omit<ShotMovement, 'sinceWallJump' | 'sinceSlamBounce'>,
    ray: AimRay,
    magnetism: boolean,
  ) {
    const shot = this.weapon.fire(this.time)
    if (!shot) return
    const { definition, perfect, ammo, adsAge } = shot
    const path = this.hitscan.trace(ray, definition, magnetism)
    const contextMovement: ShotMovement = {
      ...movement,
      sinceWallJump: this.time - this.wallJump,
      sinceSlamBounce: this.time - this.slamBounce,
    }
    const context: ShotContext = {
      id: ++this.sequence,
      weaponId: definition.id,
      time: this.time,
      ads: adsAge !== null,
      movement: contextMovement,
      origin: ray.origin,
      direction: path.direction,
      kinetic: kineticBonus(movement.speed),
      perfect,
      tricks: classifyShot(contextMovement, adsAge),
    }
    const trace: ShotTrace = {
      shot: context,
      end: path.end,
      surface: path.surface,
      assisted: path.assisted,
      targets: path.targets.map(({ target, ...impact }) => ({
        ...impact,
        entityId: target.id,
      })),
      ammo,
    }
    this.lastTrace = trace
    this.events.emit('WEAPON_FIRED', trace)
    const action = new DamageAction(
      'shot:' + context.id,
      'player',
      definition.id,
    )
    const impacts: DamageResult[] = []
    for (const [index, target] of path.targets.entries()) {
      const impact = trace.targets[index]
      const result = this.damage.apply(action, {
        context: {
          time: this.time,
          source: action.root,
          impact,
          shot: context,
          penetrationIndex: index,
        },
        target: target.target,
        region: target.region,
        base: definition.damage,
        kinetic: context.kinetic,
        perfect,
        headshot: definition.critical,
        retention: definition.retention,
      })
      if (result) impacts.push(result)
    }
    this.lastDamage = impacts
    for (const modifier of this.weapon.modifiers)
      modifier.afterShot?.({ trace, impacts, action, damage: this.damage })
  }

  reset() {
    this.time = 0
    this.wallJump = this.slamBounce = -Infinity
    this.lastDamage = []
    this.lastTrace = null
    this.weapon.reset()
  }

  dispose() {
    this.off.forEach((fn) => fn())
  }
}
