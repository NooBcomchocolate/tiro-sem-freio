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
import { turn } from './melees'

export class Horde {
  attackSound?: (enemy: Enemy, cue?:string) => void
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
    readonly physics: CapsuleWorld,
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
  private steer(
    e: Enemy,
    player: Vec3,
    dist: number,
    visible: boolean,
    now: number,
  ) {
    const decision = e.detour && e.spec.kind==='saltador' && now<e.nextAttack?{intent:'chase' as const,attack:undefined}:decide(e, dist, visible)
    e.intent = decision.intent
    const target = this.nav.waypoint(e.position, player, e.detour)
    const clearBody =
      e.definition.interval === undefined ||
      !visible ||
      dist > 5 ||
      !this.physics.world.castShape(
        above(e.center, 0.04),
        rotation,
        unitXZ(player.x - e.position.x, player.z - e.position.z),
        e.hull.shape,
        0,
        dist,
        true,
        scenery,
      )
    const direct = visible && clearBody && dist < t.directRange && !e.detour
    const aim =
      e.intent === 'retreat' && !e.detour
        ? this.nav.retreat(e.position, player)
        : direct
          ? player
          : target
    const d = unitXZ(aim.x - e.position.x, aim.z - e.position.z)
    const melee = e.definition.interval !== undefined
    if (e.spec.kind === 'duelista' && visible && e.intent !== 'retreat') {
      const side = (e.life + e.detour) % 2 ? 1 : -1
      const x = d.x
      d.x += d.z * side * 0.7
      d.z -= x * side * 0.7
    }
    if (
      e.intent === 'hold' &&
      e.spec.kind === 'duelista' &&
      now < e.nextAttack
    ) {
      const side = (e.life + e.detour) % 2 ? 1 : -1
      d.x = e.facing.z * side
      d.z = -e.facing.x * side
    } else if (e.intent === 'hold') {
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
    const line = decision.attack === 'tambor' || decision.attack === 'lanca'
    const reserved =
      line &&
      [...this.entities.values()].some(
        (o) =>
          o !== e &&
          (o.phase === 'attack' || o.phase === 'windup') &&
          (o.attack === 'tambor' || o.attack === 'lanca') &&
          o.facing.x * e.facing.x + o.facing.z * e.facing.z > 0.85 &&
          Math.abs(
            (e.position.x - o.position.x) * o.facing.z -
              (e.position.z - o.position.z) * o.facing.x,
          ) <
            o.radius + e.radius,
      )
    const angle =
      melee && e.phase === 'move'
        ? turn(
            e,
            player,
            (e.spec.kind === 'investidor' ? 2.6 : 7) * t.decisionInterval,
          )
        : 0
    if (
      e.phase === 'move' &&
      decision.attack &&
      now >= e.nextAttack &&
      !reserved &&
      (!line || clearBody) &&
      angle <= (decision.attack === 'lanca' ? Math.PI / 9 : Math.PI / 3)
    ) {
      e.aimPoint = above(player, this.physics.height * 0.5)
      e.attack = decision.attack
      e.phase = 'windup'
      e.timer = e.definition.windup
      e.facing = unitXZ(player.x - e.position.x, player.z - e.position.z)
    } else if (e.phase === 'move' && !melee)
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
    if (e.definition.interval !== undefined && e.attack !== 'pouso')
      this.attackSound?.(e)
  }
  private move(e: Enemy, dt: number, now: number) {
    const airborne = e.phase === 'attack'
    const walking =
      e.phase === 'move' || (e.phase === 'recover' && e.intent === 'retreat')
    const speed = walking ? e.speed : 0
    if (!airborne) {
      const factor =
        e.definition.interval !== undefined && walking
          ? Math.min(1, dt * 10)
          : 1
      e.velocity.x += (e.steering.x * speed - e.velocity.x) * factor
      e.velocity.z += (e.steering.z * speed - e.velocity.z) * factor
    }
    e.velocity.y = Math.max(-t.fallLimit, e.velocity.y - t.gravity * dt)
    const delta = vec(e.velocity.x * dt, e.velocity.y * dt, e.velocity.z * dt)
    if (airborne && Number.isFinite(e.travelLeft)) {
      const scale = Math.min(
        1,
        e.travelLeft / (Math.hypot(delta.x, delta.z) || 1),
      )
      delta.x *= scale
      delta.z *= scale
      const obstruction = this.physics.world.castShape(
        above(e.center, 0.03),
        rotation,
        vec(delta.x, 0, delta.z),
        e.hull.shape,
        0.01,
        1,
        true,
        scenery,
      )
      if (obstruction) {
        delta.x *= obstruction.time_of_impact
        delta.z *= obstruction.time_of_impact
      }
    }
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
    e.odometer += Math.hypot(moved.x, moved.z)
    if(e.definition.interval!==undefined && walking && e.odometer>=e.nextStepSound && distance(e.center,this.physics.feet)<8){
      this.attackSound?.(e,'passo-'+e.spec.kind)
      e.nextStepSound=e.odometer+e.speed*.46
    }
    if (this.motor.computedGrounded() && e.velocity.y < 0) e.velocity.y = 0
    if (
      walking &&
      speed &&
      (e.definition.interval === undefined ||
        Math.hypot(e.steering.x, e.steering.z) > 0.1) &&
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
  step(dt: number, now: number, hurt: (n: number) => void, alive = () => true) {
    const player = this.physics.feet,
      to = above(player, this.physics.height * 0.5)
    if ((this.fieldTimer -= dt) <= 0) {
      this.nav.target(player)
      this.fieldTimer = t.decisionInterval
    }
    for (const e of this.entities.values()) {
      if (!alive()) break
      if (e.health <= 0) {
        this.remove(e.id)
        continue
      }
      Object.assign(e.previous, e.position)
      e.timer -= dt
      if (e.phase === 'spawn' && e.timer > 0) continue
      if ((e.phase === 'spawn' || e.phase === 'recover') && e.timer <= 0) {
        if (e.phase === 'recover')
          e.nextAttack = now + (e.definition.interval ?? 0)
        e.phase = 'move'
        e.think = 0
      }
      if (e.phase === 'windup' && e.attack === 'tambor' && e.timer > 0.18)
        turn(e, player, 2.6 * dt)
      if (
        (e.phase === 'move' || e.phase === 'recover') &&
        (e.think -= dt) <= 0
      ) {
        const dist =
          e.definition.interval === undefined
            ? distance(e.center, to)
            : Math.hypot(e.position.x - player.x, e.position.z - player.z)
        this.steer(e, player, dist, this.nav.visible(e.center, to), now)
        e.think = t.decisionInterval + (e.life % 5) * t.decisionOffset
      }
      if (e.phase === 'windup' && e.timer <= 0) this.attack(e, to, now, hurt)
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
          e.travelLeft = Infinity
          e.phase = 'recover'
          e.timer = e.definition.recovery
        }
      }
    }
    if (alive()) this.bolts.step(dt, hurt)
  }
  dispose() {
    for (const e of this.entities.values()) e.dispose()
    this.entities.clear()
    this.nav.dispose?.()
    this.bolts.active.clear()
    this.physics.world.removeCharacterController(this.motor)
  }
}
