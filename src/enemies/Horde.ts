import R from '@dimforge/rapier3d-compat'
import type { TargetHitbox } from '../combat/hitDetection/contracts'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import type { Arena } from '../world/arenas/contracts'
import { vec, unitXZ, type Vec3 } from '../shared/math'
import { Random } from '../run/Random'
import { waveTuning } from '../waves/tuning'
import { Enemy } from './Enemy'
import { decide } from './behaviors'
import { rankScale } from './tuning'
import { archetypes, hostileTuning as t, type Spawn } from './catalog'
import {
  above,
  distance,
  Navigation,
  type NavigationField,
  navigationTuning,
  rotation,
  scenery,
} from './Navigation'
import { Projectiles } from './Projectiles'

export class Horde {
  readonly entities = new Map<string, Enemy>()
  readonly nav: NavigationField
  private spawnNodes: readonly Vec3[]
  readonly bolts: Projectiles
  private motor: R.KinematicCharacterController
  private sequence = 0
  private fieldTimer = 0
  private floor = new R.Ray(vec(), vec(0, -1, 0))
  private ball = new R.Ball(1)
  constructor(
    private physics: CapsuleWorld,
    private arena: Arena,
    private boxes: Map<number, TargetHitbox>,
    private random: Random,
    private roster = archetypes,
    private spawnDistance = waveTuning.spawnDistance,
  ) {
    this.nav =
      arena.navigation?.create?.(physics, arena) ??
      new Navigation(physics, arena)
    const nodes = this.nav.reachable
    this.spawnNodes = arena.enemySpawns
      ? arena.enemySpawns.filter((p) =>
          nodes.some(
            (n) =>
              distance(n.at, p) <
              (arena.navigation?.spacing ?? navigationTuning.spacing) / 2,
          ),
        )
      : nodes.map((n) => n.at)
    this.bolts = new Projectiles(physics)
    this.motor = physics.world.createCharacterController(0.025)
    this.motor.enableSnapToGround(0.25)
  }
  spawn(spec: Spawn, wave: number, player: Vec3) {
    const nodes = this.spawnNodes
    if (!nodes.length) return null
    const scale = rankScale(spec.rank)
    const { height, radius } = this.roster[spec.kind]
    const footprint = new R.Capsule(
      scale * (height / 2 - radius),
      scale * radius,
    )
    const start = Math.floor(this.random.next() * nodes.length)
    let fallback: Vec3 | undefined
    let farthest = 0
    for (let i = 0; i < nodes.length; i++) {
      const at = nodes[(start + i) % nodes.length]
      if (this.nearby(above(at, 1), t.spawnClearance).length) continue
      if (
        this.physics.world.intersectionWithShape(
          above(at, (scale * height) / 2),
          rotation,
          footprint,
          scenery,
        )
      )
        continue
      const separation = distance(at, player)
      if (separation >= (this.arena.spawnDistance ?? this.spawnDistance))
        return this.create(spec, wave, at).id
      if (separation > farthest && separation > scale * radius + 1) {
        fallback = at
        farthest = separation
      }
    }
    if (this.entities.size) return undefined
    return fallback ? this.create(spec, wave, fallback).id : null
  }
  create(spec: Spawn, wave: number, at: Vec3) {
    const life = ++this.sequence,
      id = 'hostile-' + life
    const e = new Enemy(
      id,
      life,
      spec,
      { ...at },
      wave,
      this.physics.world,
      this.boxes,
      this.roster[spec.kind],
    )
    this.entities.set(id, e)
    return e
  }
  remove(id: string) {
    const enemy = this.entities.get(id)
    if (enemy) {
      enemy.dispose()
      this.entities.delete(id)
    }
  }
  nearby(at: Vec3, radius: number) {
    const found = new Set<Enemy>()
    this.ball.radius = radius
    this.physics.world.intersectionsWithShape(
      at,
      rotation,
      this.ball,
      (c) => {
        const target = this.boxes.get(c.handle)?.target
        if (target && target.health > 0) {
          const e = this.entities.get(target.id)
          if (e) found.add(e)
        }
        return true
      },
      R.QueryFilterFlags.EXCLUDE_SOLIDS,
    )
    return [...found]
  }
  visibleNeighbors(at: Vec3, radius: number) {
    return this.nearby(at, radius)
      .filter(
        (e) =>
          distance(at, e.center) <= radius && this.nav.visible(at, e.center),
      )
      .sort(
        (a, b) =>
          distance(at, a.center) - distance(at, b.center) || a.life - b.life,
      )
  }
  private steer(e: Enemy, player: Vec3, dist: number, visible: boolean) {
    const decision = decide(e, dist, visible)
    e.intent = decision.intent
    const target = this.nav.waypoint(e.position, player, e.detour)
    const direct = visible && dist < t.directRange && !e.detour
    const aim =
      e.intent === 'retreat' && !e.detour
        ? this.nav.retreat(e.position, player)
        : direct
          ? player
          : target
    const d = unitXZ(aim.x - e.position.x, aim.z - e.position.z)
    if (e.intent === 'hold') {
      d.x = 0
      d.z = 0
    }
    for (const other of this.nearby(e.center, t.separation)) {
      if (other === e) continue
      const x = e.position.x - other.position.x,
        z = e.position.z - other.position.z,
        r = Math.hypot(x, z)
      if (r > 0 && r < t.separation) {
        const weight = (t.separation - r) / r
        d.x += x * weight
        d.z += z * weight
      }
    }
    e.steering = unitXZ(d.x, d.z)
    if (e.phase === 'move' && decision.attack) {
      e.aimPoint = above(player, this.physics.height * 0.5)
      e.attack = decision.attack
      e.phase = 'windup'
      e.timer = e.definition.windup
      e.facing = unitXZ(player.x - e.position.x, player.z - e.position.z)
    } else if (e.phase === 'move')
      e.facing = unitXZ(player.x - e.position.x, player.z - e.position.z)
  }
  private attack(e: Enemy, to: Vec3, now: number, hurt: (n: number) => void) {
    const damage = e.power * (e.buffUntil > now ? t.auraPower : 1)
    e.attacks++
    const handler = e.definition.attacks[e.attack]
    if (!handler) throw Error('Ataque desconhecido: ' + e.attack)
    e.phase = 'recover'
    e.timer = e.definition.recovery
    e.attackStep =
      handler({ enemy: e, horde: this, target: to, damage, now, hurt }) ??
      undefined
  }
  private move(e: Enemy, dt: number, now: number) {
    const airborne = e.phase === 'attack'
    const walking =
      e.phase === 'move' || (e.phase === 'recover' && e.intent === 'retreat')
    const speed = walking ? e.speed : 0
    if (!airborne) {
      e.velocity.x = e.steering.x * speed
      e.velocity.z = e.steering.z * speed
    }
    e.velocity.y = Math.max(-t.fallLimit, e.velocity.y - t.gravity * dt)
    const delta = vec(e.velocity.x * dt, e.velocity.y * dt, e.velocity.z * dt)
    const p = e.position
    this.floor.origin = vec(p.x + delta.x, p.y + 0.5, p.z + delta.z)
    if (
      (delta.x || delta.z) &&
      !this.physics.world.castRay(this.floor, t.floorProbe, true, scenery)
    ) {
      delta.x = delta.z = 0
    }
    this.motor.computeColliderMovement(e.hull, delta, scenery)
    const moved = this.motor.computedMovement()
    p.x += moved.x
    p.y += moved.y
    p.z += moved.z
    if (this.motor.computedGrounded() && e.velocity.y < 0) e.velocity.y = 0
    if (
      walking &&
      speed &&
      Math.hypot(moved.x, moved.z) < speed * dt * t.stuckRatio
    )
      e.stuck += dt
    else e.stuck = Math.max(0, e.stuck - dt * t.stuckDecay)
    if (e.stuck > t.stuckDelay && now >= e.detourUntil) {
      e.detour = 1 + ((e.detour + e.life) % 4)
      e.detourUntil = now + t.detourDuration
      e.stuck = 0
      e.think = 0
    } else if (e.detour && now >= e.detourUntil && !e.stuck) e.detour = 0
    e.sync()
  }
  step(dt: number, now: number, hurt: (n: number) => void) {
    const player = this.physics.feet,
      to = above(player, this.physics.height * 0.5)
    if ((this.fieldTimer -= dt) <= 0) {
      this.nav.target(player)
      this.fieldTimer = t.decisionInterval
    }
    for (const e of this.entities.values()) {
      Object.assign(e.previous, e.position)
      e.timer -= dt
      if (e.phase === 'spawn' && e.timer > 0) continue
      if ((e.phase === 'spawn' || e.phase === 'recover') && e.timer <= 0) {
        e.phase = 'move'
        e.think = 0
      }
      if (e.phase === 'windup' && e.timer <= 0) this.attack(e, to, now, hurt)
      if (
        (e.phase === 'move' || e.phase === 'recover') &&
        (e.think -= dt) <= 0
      ) {
        const dist = distance(e.center, to)
        this.steer(e, player, dist, this.nav.visible(e.center, to))
        e.think = t.decisionInterval + (e.life % 5) * t.decisionOffset
      }
      this.move(e, dt, now)
      if (e.phase === 'attack') {
        const finish = e.attackStep?.(
          {
            enemy: e,
            horde: this,
            target: to,
            damage: e.power * (e.buffUntil > now ? t.auraPower : 1),
            now,
            hurt,
          },
          dt,
        )
        if (finish || e.timer <= 0) {
          e.attackStep = undefined
          e.phase = 'recover'
          e.timer = e.definition.recovery
        }
      }
    }
    this.bolts.step(dt, hurt)
  }
  dispose() {
    for (const e of this.entities.values()) e.dispose()
    this.entities.clear()
    this.nav.dispose?.()
    this.bolts.active.clear()
    this.physics.world.removeCharacterController(this.motor)
  }
}
