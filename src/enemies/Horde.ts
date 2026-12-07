import R from '@dimforge/rapier3d-compat'
import type { TargetHitbox } from '../combat/hitDetection/contracts'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import type { Arena } from '../world/arenas/contracts'
import { vec, unitXZ, type Vec3 } from '../shared/math'
import { Random } from '../run/Random'
import { waveTuning } from '../waves/WaveDirector'
import { Enemy } from './Enemy'
import { decide } from './behaviors'
import { archetypes, hostileTuning as t, type Spawn } from './catalog'
import { above, distance, Navigation, rotation, scenery } from './Navigation'
import { Projectiles } from './Projectiles'

export class Horde {
  readonly entities = new Map<string, Enemy>()
  readonly nav: Navigation
  readonly bolts: Projectiles
  private motor: R.KinematicCharacterController
  private sequence = 0
  private fieldTimer = 0
  private floor = new R.Ray(vec(), vec(0, -1, 0))
  private ball = new R.Ball(1)
  constructor(
    private physics: CapsuleWorld,
    arena: Arena,
    private boxes: Map<number, TargetHitbox>,
    private random: Random,
  ) {
    this.nav = new Navigation(physics, arena)
    this.bolts = new Projectiles(physics)
    this.motor = physics.world.createCharacterController(0.025)
    this.motor.enableSnapToGround(0.25)
  }
  spawn(spec: Spawn, wave: number, player: Vec3) {
    const nodes = this.nav.reachable
    if (!nodes.length) return
    const scale = spec.rank === 'boss' ? 1.4 : spec.rank === 'elite' ? 1.13 : 1
    const { height, radius } = archetypes[spec.kind]
    const footprint = new R.Capsule(
      scale * (height / 2 - radius),
      scale * radius,
    )
    const start = Math.floor(this.random.next() * nodes.length)
    for (let i = 0; i < nodes.length; i++) {
      const at = nodes[(start + i) % nodes.length].at
      if (
        distance(at, player) < waveTuning.spawnDistance ||
        this.nearby(above(at, 1), 2).length
      )
        continue
      if (
        this.physics.world.intersectionWithShape(
          above(at, (scale * height) / 2),
          rotation,
          footprint,
          scenery,
        )
      )
        continue
      return this.create(spec, wave, at).id
    }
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
    const direct = visible && dist < 4 && !e.detour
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
    const at = e.center,
      damage = e.power * (e.buffUntil > now ? t.auraPower : 1)
    e.attacks++
    switch (e.attack) {
      case 'melee':
        if (
          distance(at, to) <= e.definition.range + 0.35 &&
          this.nav.visible(at, to)
        )
          hurt(damage)
        break
      case 'leap': {
        const flight = t.leapTime
        e.velocity = vec(
          (to.x - at.x) / flight,
          Math.min(
            15,
            Math.max(5, (to.y - at.y) / flight + (t.gravity * flight) / 2),
          ),
          (to.z - at.z) / flight,
        )
        e.phase = 'attack'
        e.timer = flight + 0.45
        return
      }
      case 'bolt':
      case 'fan':
        if (this.nav.visible(at, e.aimPoint))
          for (const angle of e.attack === 'fan'
            ? t.bossFans[Number(e.wave >= t.bossFanUpgradeWave)]
            : [0])
            this.bolts.launch(at, e.aimPoint, damage, angle)
        break
      case 'aura':
        for (const ally of this.visibleNeighbors(at, t.auraRadius))
          if (ally !== e) ally.buffUntil = now + t.auraDuration
        break
    }
    e.phase = 'recover'
    e.timer = e.definition.recovery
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
    e.velocity.y = Math.max(-35, e.velocity.y - t.gravity * dt)
    const delta = vec(e.velocity.x * dt, e.velocity.y * dt, e.velocity.z * dt)
    const p = e.position
    this.floor.origin = vec(p.x + delta.x, p.y + 0.5, p.z + delta.z)
    if (
      (delta.x || delta.z) &&
      !this.physics.world.castRay(this.floor, 32, true, scenery)
    ) {
      delta.x = delta.z = 0
    }
    this.motor.computeColliderMovement(e.hull, delta, scenery)
    const moved = this.motor.computedMovement()
    p.x += moved.x
    p.y += moved.y
    p.z += moved.z
    if (this.motor.computedGrounded() && e.velocity.y < 0) e.velocity.y = 0
    if (walking && speed && Math.hypot(moved.x, moved.z) < speed * dt * 0.25)
      e.stuck += dt
    else e.stuck = Math.max(0, e.stuck - dt * 0.5)
    if (e.stuck > 0.4 && now >= e.detourUntil) {
      e.detour = 1 + ((e.detour + e.life) % 4)
      e.detourUntil = now + 0.8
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
        e.think = t.decisionInterval + (e.life % 5) * 0.007
      }
      this.move(e, dt, now)
      if (e.phase === 'attack') {
        const contact =
          distance(e.center, to) < 1.55 && this.nav.visible(e.center, to)
        if (contact) hurt(e.power * (e.buffUntil > now ? t.auraPower : 1))
        if (contact || e.timer <= 0 || e.velocity.y === 0) {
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
    this.bolts.active.clear()
    this.physics.world.removeCharacterController(this.motor)
  }
}
