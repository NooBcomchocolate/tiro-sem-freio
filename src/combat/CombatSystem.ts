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
      this.wallJump = -Infinity
    }
    this.off = [
      events.on('PLAYER_WALL_JUMPED', () => {
        this.wallJump = this.time
      }),
      events.on('PLAYER_LANDED', clearMovement),
      events.on('PLAYER_RESPAWNED', clearMovement),
    ]
  }

  fire(
    movement: Omit<ShotMovement, 'sinceWallJump'>,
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
    const intercepted = path.targets.some(
      ({ target }) => target.interceptsOverflow,
    )
    const emit = (resolved: ShotTrace) => {
      this.lastTrace = resolved
      this.events.emit('WEAPON_FIRED', resolved)
    }
    if (!intercepted) emit(trace)
    const action = new DamageAction(
      'shot:' + context.id,
      'player',
      definition.id,
    )
    const impacts: DamageResult[] = []
    let penetrationIndex = 0
    let carry: number | undefined
    let spent = 0
    for (const [index, target] of path.targets.entries()) {
      const impact = trace.targets[index]
      const result = this.damage.apply(action, {
        context: {
          time: this.time,
          source: action.root,
          impact,
          shot: context,
          penetrationIndex,
        },
        target: target.target,
        region: target.region,
        base: carry ?? definition.damage,
        kinetic: carry === undefined ? context.kinetic : undefined,
        perfect: carry === undefined ? perfect : undefined,
        headshot: definition.critical,
        retention: carry === undefined ? definition.retention : 1,
      })
      spent++
      if (result) impacts.push(result)
      if (target.target.interceptsOverflow) {
        carry = result ? result.finalDamage - result.applied : 0
        if (carry <= 0) break
      } else {
        carry = undefined
        penetrationIndex++
      }
    }
    const resolved =
      intercepted && spent < trace.targets.length
        ? {
            ...trace,
            targets: trace.targets.slice(0, spent),
            end: trace.targets[spent - 1].position,
            surface: null,
          }
        : trace
    if (intercepted) emit(resolved)
    this.lastDamage = impacts
    for (const modifier of this.weapon.modifiers)
      modifier.afterShot?.({
        trace: resolved,
        impacts,
        action,
        damage: this.damage,
      })
  }

  reset() {
    this.time = 0
    this.wallJump = -Infinity
    this.lastDamage = []
    this.lastTrace = null
    this.weapon.reset()
  }

  dispose() {
    this.off.forEach((fn) => fn())
  }
}
