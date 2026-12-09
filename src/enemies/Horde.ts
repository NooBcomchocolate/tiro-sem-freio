import R from '@dimforge/rapier3d-compat'
import type { TargetHitbox } from '../combat/hitDetection/contracts'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import type { Arena } from '../world/arenas/contracts'
import { vec, unitXZ, type Vec3 } from '../shared/math'
import { Random } from '../run/Random'
import { waveTuning } from '../waves/tuning'
import { Enemy } from './Enemy'
import { EnemySpace } from './EnemySpace'
import {
  aim,
  direction,
  offset,
  planar,
  type AttackContext,
  type Mark,
} from './attacks'
import { FieldObject, type Hazard, type ObjectKind } from './objects'
import { createEncounter } from './heroes'
import { settings, U } from './roster'
import type { GameEvents } from '../core/events'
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
import { muzzle } from './rangers'

export class Horde {
  readonly entities = new Map<string, Enemy>()
  readonly nav: NavigationField
  readonly space: EnemySpace
  private spawnNodes: readonly Vec3[]
  readonly bolts: Projectiles
  private motor: R.KinematicCharacterController
  private sequence = 0
  readonly objects = new Map<string, FieldObject>()
  readonly hazards = new Set<Hazard>()
  private flashes: { mark: Mark; end: number; owner: string }[] = []
  now = 0
  poolDamageAfter = 0
  private marks = new Set<Enemy>()
  private fieldTimer = 0
  private floor = new R.Ray(vec(), vec(0, -1, 0))
  private ball = new R.Ball(1)
  private hulls = new Map<number, Enemy>()
  constructor(
    private physics: CapsuleWorld,
    private arena: Arena,
    private boxes: Map<number, TargetHitbox>,
    private random: Random,
    private roster = archetypes,
    private spawnDistance = waveTuning.spawnDistance,
    private sound?: (event: GameEvents['ENEMY_SOUND']) => void,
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
    this.bolts = new Projectiles(physics, (id) => {
      const e = id && this.entities.get(id)
      if (e) this.signal(e, 'ricochet')
    })
    this.space = new EnemySpace(
      physics,
      arena,
      this.nav,
      this.bolts,
      (at, radius) => this.nearby(at, radius),
      () => this.objects.values(),
    )
    this.motor = physics.world.createCharacterController(0.025)
    this.motor.enableSnapToGround(0.25)
  }
  spawn(spec: Spawn, wave: number, player: Vec3) {
    const nodes = this.spawnNodes
    if (!nodes.length) return null
    const def = this.roster[spec.kind]
    if (!def) return null
    if (
      def.group === 'heroi' &&
      [...this.entities.values()].some((e) => e.encounter)
    )
      return undefined
    const scale = def.group ? 1 : rankScale(spec.rank)
    const { height, radius } = def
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
  create(
    spec: Spawn,
    wave: number,
    at: Vec3,
    definition = this.roster[spec.kind],
    owner?: string,
  ) {
    if (!definition) throw Error('Inimigo não cadastrado: ' + spec.kind)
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
      definition,
    )
    e.owner = owner
    this.entities.set(id, e)
    this.hulls.set(e.hull.handle, e)
    if (definition.group === 'heroi') e.encounter = createEncounter(e, this)
    return e
  }
  remove(id: string) {
    const enemy = this.entities.get(id)
    if (enemy) {
      this.entities.delete(id)
      this.hulls.delete(enemy.hull.handle)
      this.marks.delete(enemy)
      enemy.encounter?.dispose()
      this.flashes = this.flashes.filter((flash) => flash.owner !== id)
      for (const obj of this.objects.values())
        if (obj.owner === id) this.removeObject(obj.id)
      for (const ally of this.entities.values()) {
        if (ally.barrier?.source === id) ally.barrier = undefined
        if (ally.healer?.source === id) ally.healer = undefined
      }
      enemy.dispose()
    }
  }
  nearby(at: Vec3, radius: number) {
    const found: Enemy[] = []
    this.ball.radius = radius
    this.physics.world.intersectionsWithShape(
      at,
      rotation,
      this.ball,
      (c) => {
        const enemy = this.hulls.get(c.handle)
        if (enemy && enemy.health > 0) found.push(enemy)
        return true
      },
      R.QueryFilterFlags.EXCLUDE_SOLIDS,
      undefined,
      undefined,
      undefined,
      (collider) => this.hulls.has(collider.handle),
    )
    return found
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
    context: AttackContext,
  ) {
    const decision = decide(e, dist, visible)
    e.intent = decision.intent
    if (
      e.phase !== 'move' ||
      !decision.attack ||
      this.now < e.ready ||
      (e.encounter && !e.encounter.canAttack)
    )
      return
    if (e.definition.largeWarning && this.marks.size >= 2) return
    e.aimPoint = context.target
    e.attack = decision.attack
    e.interval = e.definition.interval
    e.recovery = e.definition.recovery
    e.windupDuration = e.definition.windup
    e.windupStep = undefined
    e.anchor = undefined
    e.marks = []
    if (e.definition.prepare?.(context) === false) {
      e.ready = this.now + 0.12
      return
    }
    if (!e.definition.prepare) aim(e, player)
    e.phase = 'windup'
    e.timer = e.windupDuration
    e.actionAt = this.now
    e.strikePart = 0
    e.swingAt = Infinity
    if (e.definition.largeWarning) this.marks.add(e)
    if (e.timer > 0) this.signal(e, 'warn')
    else this.attack(context)
  }
  private updateSteering(
    e: Enemy,
    player: Vec3,
    targetCenter: Vec3,
    context: AttackContext,
    dt: number,
  ) {
    const dist = planar(e.center, targetCenter)
    const visible = this.nav.visible(e.center, targetCenter)
    if (
      visible &&
      (e.definition.group === 'melee' ||
        e.definition.group === 'mage' ||
        e.definition.group === 'ranger')
    ) {
      e.detour = 0
      e.stuck = 0
    }
    const direct = visible && !e.detour && (e.intent === 'chase' || dist < t.directRange)
    const target = direct ? player : this.nav.waypoint(e.position, player, e.detour)
    const ahead = direction(e.center, targetCenter)
    const sideways = vec(ahead.z * e.orbit, 0, -ahead.x * e.orbit)
    let goal =
      e.intent === 'retreat' && !e.detour
        ? offset(e.position, ahead, -1.4)
        : e.intent === 'orbit' && !e.detour
          ? offset(e.position, sideways, 1.4)
          : direct
            ? player
            : target
    if (
      !e.detour &&
      (e.intent === 'orbit' || e.intent === 'retreat') &&
      !this.space.canStand(e, goal)
    ) {
      if (this.now >= e.orbitAfter) {
        e.orbit *= -1
        e.orbitAfter = this.now + 0.45
      }
      goal = offset(e.position, sideways, -1.4)
      if (!this.space.canStand(e, goal))
        goal = this.nav.retreat(e.position, player)
    }
    const preferred = e.definition.reposition?.(context)
    if (preferred && this.space.canStand(e, preferred)) goal = preferred
    const d = direction(e.center, above(goal, e.height * 0.5))
    if (e.definition.group === 'heroi' && e.encounter) {
      const slot = e.definition.slot!
      const h = settings.hero
      if (!e.orbitAfter) e.orbitAfter = this.now + h.sideInterval
      if (this.now >= e.orbitAfter && e.phase === 'move') {
        e.orbit *= -1
        e.orbitAfter = this.now + h.sideInterval
      }
      e.orbitBlend += Math.max(-h.sideResponse * dt,
        Math.min(h.sideResponse * dt, e.orbit - e.orbitBlend))
      const lateral = vec(ahead.z * e.orbitBlend, 0, -ahead.x * e.orbitBlend)
      const radius = h.preferredDistance[slot] * U
      const radial = Math.max(-1, Math.min(1, (dist - radius) / U))
      d.x = ahead.x * radial + lateral.x * h.orbitWeight[slot]
      d.z = ahead.z * radial + lateral.z * h.orbitWeight[slot]
      if (slot === 1 && e.encounter.state === 'armored') {
        const minions = [...e.encounter.links]
          .map((id) => this.entities.get(id))
          .filter((ally): ally is Enemy => !!ally && ally.health > 0)
        if (minions.length) {
          const center = vec(
            minions.reduce((sum, ally) => sum + ally.position.x, 0) / minions.length,
            e.position.y,
            minions.reduce((sum, ally) => sum + ally.position.z, 0) / minions.length,
          )
          const safe = offset(center, direction(player, center), 1.7 * U)
          const toward = direction(e.position, safe)
          d.x = toward.x + lateral.x * 0.25
          d.z = toward.z + lateral.z * 0.25
        }
      }
      if (slot === 2 && e.encounter.state === 'armored') {
        const pillars = [...this.objects.values()]
          .filter((obj) => obj.owner === e.id && obj.kind === 'pillar' && !obj.used)
        const pillar = pillars.sort((a, b) =>
          planar(a.at, player) - planar(b.at, player))[0]
        if (pillar) {
          const alignment = offset(player, direction(pillar.at, player), 3 * U)
          const toward = direction(e.position, alignment)
          d.x = toward.x
          d.z = toward.z
        } else {
          d.x = ahead.x
          d.z = ahead.z
        }
      }
      if ((slot === 3 || slot === 4) && e.encounter.state === 'armored') {
        const focus = e.encounter.focus
        if (focus) {
          const safe = offset(focus, direction(player, focus),
            slot === 4 ? 1.8 * U : 1.2 * U)
          const toward = direction(e.position, safe)
          const weight = slot === 4 && e.encounter.fuseActive ? 1 : 0.6
          d.x = toward.x * weight + lateral.x * (1 - weight)
          d.z = toward.z * weight + lateral.z * (1 - weight)
        }
      }
      if (!visible) {
        const route = direction(e.position, target)
        d.x = route.x + lateral.x * 0.4
        d.z = route.z + lateral.z * 0.4
      }
    }
    if (e.definition.group === 'suporte' && preferred) {
      const toAlly = direction(e.center, above(preferred, e.height * 0.5))
      const near = planar(e.position, preferred)
      const weight = Math.min(1, near / (0.7 * U))
      d.x = toAlly.x * weight
      d.z = toAlly.z * weight
      if (!this.nav.visible(e.center, above(preferred, e.height * 0.5))) {
        const side = vec(toAlly.z * e.orbit, 0, -toAlly.x * e.orbit)
        d.x += side.x * 0.65
        d.z += side.z * 0.65
      }
    }
    if (e.definition.group === 'tank') {
      const slot = e.definition.slot!
      if (slot === 1 && preferred) {
        const guard = direction(e.center, above(preferred, e.height * 0.5))
        d.x = guard.x
        d.z = guard.z
      }
      if (slot === 3 && visible && dist <= e.definition.range + 0.5 * U) {
        d.x = ahead.x * 0.45 + sideways.x * 0.55
        d.z = ahead.z * 0.45 + sideways.z * 0.55
      }
      if (slot === 4 && visible && !preferred) {
        d.x += sideways.x * settings.tank.flankWeight
        d.z += sideways.z * settings.tank.flankWeight
        const aheadPoint = offset(e.position, d, settings.tank.wallLookahead)
        if (!this.space.canStand(e, aheadPoint)) {
          const left = offset(e.position, sideways, settings.tank.wallLookahead)
          const right = offset(e.position, sideways, -settings.tank.wallLookahead)
          if (this.space.canStand(e, left)) {
            d.x = sideways.x
            d.z = sideways.z
          } else if (this.space.canStand(e, right)) {
            e.orbit *= -1
            d.x = -sideways.x
            d.z = -sideways.z
          }
        }
      }
    }
    if (e.definition.group === 'ranger') {
      const slot = e.definition.slot!
      const tuning = settings.rangerMovement
      const preferredRange = tuning.preferredDistance[slot] * U
      const clearShot = visible && this.nav.visible(muzzle(e), targetCenter)
      if (clearShot) {
        const radial = Math.max(
          -1,
          Math.min(1, (dist - preferredRange) / tuning.rangeMargin),
        )
        const lateral =
          tuning.orbitWeight[slot] * (e.phase === 'recover' ? 1.3 : 1)
        d.x = ahead.x * radial + sideways.x * lateral
        d.z = ahead.z * radial + sideways.z * lateral
        const look = offset(e.position, d, e.radius + U)
        if (!this.space.canStand(e, look) && this.now >= e.orbitAfter) {
          const alternate = offset(
            e.position,
            vec(
              ahead.x * radial - sideways.x * lateral,
              0,
              ahead.z * radial - sideways.z * lateral,
            ),
            e.radius + U,
          )
          if (this.space.canStand(e, alternate)) {
            e.orbit *= -1
            e.orbitAfter = this.now + 0.6
            d.x = ahead.x * radial - sideways.x * lateral
            d.z = ahead.z * radial - sideways.z * lateral
          }
        }
      } else {
        d.x += sideways.x * tuning.blockedSideWeight
        d.z += sideways.z * tuning.blockedSideWeight
      }
    }
    if (e.definition.group === 'mage') {
      const slot = e.definition.slot!
      const preferred = settings.mage.preferredDistance[slot] * U
      const margin = settings.mage.rangeMargin
      if (visible) {
        const radial =
          dist < preferred - margin
            ? -1
            : dist > preferred + margin
              ? 1
              : (dist - preferred) / margin
        const lateral =
          settings.mage.orbitWeight[slot] *
          (e.phase === 'recover' ? 1.25 : 1)
        d.x = ahead.x * radial + sideways.x * lateral
        d.z = ahead.z * radial + sideways.z * lateral
        const look = offset(e.position, d, e.radius + 0.8 * U)
        if (!this.space.canStand(e, look) && this.now >= e.orbitAfter) {
          const opposite = offset(
            e.position,
            vec(
              ahead.x * radial - sideways.x * lateral,
              0,
              ahead.z * radial - sideways.z * lateral,
            ),
            e.radius + 0.8 * U,
          )
          if (this.space.canStand(e, opposite)) {
            e.orbit *= -1
            e.orbitAfter = this.now + 0.6
            d.x = ahead.x * radial - sideways.x * lateral
            d.z = ahead.z * radial - sideways.z * lateral
          }
        }
      } else {
        // Keep the navigable route while sliding sideways to regain sight.
        d.x += sideways.x * 0.45
        d.z += sideways.z * 0.45
      }
      if (slot === 2) {
        for (const hazard of this.hazards) {
          if (hazard.owner !== e.id) continue
          const away = direction(hazard.mark.at, e.center)
          const clearance = hazard.mark.radius! + settings.mage.hazardClearance
          if (planar(hazard.mark.at, e.center) < clearance) {
            d.x += away.x * 1.5
            d.z += away.z * 1.5
          }
        }
      }
    }
    if (e.definition.group === 'melee') {
      const margin = settings.chase.margin
      if (visible && dist <= e.definition.range - margin) e.inAttackRange = true
      else if (!visible || dist >= e.definition.range + margin) e.inAttackRange = false
      if (e.definition.slot === 4 && visible && !e.detour) {
        if (!e.orbitAfter) e.orbitAfter = this.now + settings.chase.duelSideInterval
        if (this.now >= e.orbitAfter && e.phase === 'move') {
          e.orbit *= -1
          e.orbitAfter = this.now + settings.chase.duelSideInterval
        }
        e.orbitBlend += Math.max(-settings.chase.duelSideResponse * dt,
          Math.min(settings.chase.duelSideResponse * dt, e.orbit - e.orbitBlend))
        const tangent = dist <= 2.5 * U ? 0.7 : 0.35
        d.x = ahead.x * (1 - tangent) + ahead.z * e.orbitBlend * tangent
        d.z = ahead.z * (1 - tangent) - ahead.x * e.orbitBlend * tangent
      }
    }
    if (e.intent === 'hold') {
      d.x = 0
      d.z = 0
    }
    let separateX = 0, separateZ = 0
    for (const other of this.nearby(e.center, t.separation)) {
      if (other === e) continue
      const x = e.position.x - other.position.x,
        z = e.position.z - other.position.z,
        r = Math.hypot(x, z)
      if (r < 0.001) {
        separateX += e.life < other.life ? -1 : 1
      } else if (r < t.separation) {
        const weight = (t.separation - r) / r
        separateX += x * weight
        separateZ += z * weight
      }
    }
    const separationLength = Math.hypot(separateX, separateZ)
    if (separationLength > 0) {
      const strength = Math.min(settings.chase.separationWeight, separationLength)
      d.x += (separateX / separationLength) * strength
      d.z += (separateZ / separationLength) * strength
    }
    e.steering = unitXZ(d.x, d.z)
  }
  private attack(context: AttackContext) {
    const e = context.enemy
    e.attacks++
    const handler = e.definition.attacks[e.attack]
    if (!handler) throw Error('Ataque desconhecido: ' + e.attack)
    e.phase = 'recover'
    e.timer = e.recovery ?? e.definition.recovery
    this.signal(e, 'strike')
    e.impactUntil = this.now + 0.13
    e.swingAt = this.now
    e.attackStep = handler(context) ?? undefined
    if (e.phase === 'recover') this.recover(e)
  }
  private recover(e: Enemy) {
    this.cancelAttack(e)
    e.phase = 'recover'
    e.timer = e.recovery ?? e.definition.recovery
  }
  cancelAttack(e: Enemy) {
    this.marks.delete(e)
    e.attackStep = undefined
    e.windupStep = undefined
    e.marks = []
  }
  private move(e: Enemy, dt: number, now: number) {
    const healingBeam =
      e.phase === 'attack' &&
      e.definition.group === 'suporte' &&
      e.definition.slot === 0
    const conducting =
      e.phase === 'attack' && e.definition.group === 'heroi' && e.definition.slot === 4
    if (e.phase === 'attack' && e.definition.group && !healingBeam && !conducting) return
    const airborne = e.phase === 'attack' && !healingBeam && !conducting
    const walking =
      e.phase === 'move' ||
      healingBeam ||
      conducting ||
      (e.phase === 'recover' &&
        (e.intent === 'retreat' ||
          e.definition.group === 'mage' ||
          e.definition.group === 'ranger' ||
          e.definition.group === 'suporte' ||
          (e.definition.group === 'heroi' && e.definition.slot === 4) ||
          (e.definition.group === 'melee' && e.definition.slot === 0)))
    const speed = walking
      ? e.speed *
        (e.buffUntil > now ? settings.support.speed[0] : 1) *
        e.slow *
        (conducting ? settings.hero.sequenceSpeed : 1) *
        (e.definition.group === 'melee' && e.inAttackRange
          ? settings.chase.attackSpeed
          : e.definition.group === 'mage' && e.phase === 'recover'
            ? settings.mage.recoverySpeed
            : e.definition.group === 'ranger' && e.phase === 'recover'
              ? settings.rangerMovement.recoverySpeed
            : 1)
      : 0
    if (!airborne) {
      const dx = e.steering.x * speed - e.velocity.x
      const dz = e.steering.z * speed - e.velocity.z
      const acceleration =
        e.definition.group === 'tank'
          ? dx * e.velocity.x + dz * e.velocity.z < 0
            ? settings.tank.braking[e.definition.slot!]
            : settings.tank.acceleration[e.definition.slot!]
          : e.definition.group === 'melee' && e.definition.slot === 1
          ? dx * e.velocity.x + dz * e.velocity.z < 0
            ? settings.chase.heavyBraking
            : settings.chase.heavyAcceleration
          : settings.chase.acceleration
      const scale =
        e.phase === 'windup'
          ? 1
          : Math.min(
              1,
              (acceleration * dt) / (Math.hypot(dx, dz) || 1),
            )
      e.velocity.x += dx * scale
      e.velocity.z += dz * scale
    }
    e.velocity.y = Math.max(-t.fallLimit, e.velocity.y - t.gravity * dt)
    if (
      e.definition.group === 'melee' &&
      e.definition.slot === 2 &&
      e.phase === 'move' &&
      now >= e.hopAfter &&
      Math.abs(e.velocity.y) < 0.01 &&
      Math.hypot(e.velocity.x, e.velocity.z) > e.speed * 0.3
    ) {
      e.velocity.y = settings.chase.hopImpulse
      e.hopAfter = now + settings.chase.hopInterval
    }
    const delta = vec(e.velocity.x * dt, e.velocity.y * dt, e.velocity.z * dt)
    const p = e.position
    const supported = (x: number, z: number) => {
      this.floor.origin = vec(p.x + x, p.y + 0.5, p.z + z)
      return !!this.physics.world.castRay(this.floor, t.floorProbe, true, scenery)
    }
    if ((delta.x || delta.z) && !supported(delta.x, delta.z)) {
      if (!supported(delta.x, 0)) delta.x = 0
      if (!supported(0, delta.z)) delta.z = 0
    }
    this.motor.computeColliderMovement(e.hull, delta, scenery)
    const moved = this.motor.computedMovement()
    e.travel += Math.hypot(moved.x, moved.z)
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
  }
  step(dt: number, now: number, hurt: (n: number) => void) {
    this.now = now
    const player = this.physics.feet,
      to = above(player, this.physics.height * 0.5)
    if ((this.fieldTimer -= dt) <= 0) {
      this.nav.target(player)
      this.fieldTimer = t.decisionInterval
    }
    for (const e of this.entities.values()) {
      if (e.health <= 0) continue
      e.now = now
      if (e.breaks) {
        this.signal(e, 'break', e.breaks)
        e.breaks = 0
      }
      if (e.barrier && e.barrier.end <= now) e.barrier = undefined
      e.encounter?.tick(now)
      if (e.position.y < (this.arena.killY ?? -13)) {
        const safe = this.space.nearPoint(player, 3 * U, e.radius)
        if (safe) this.space.teleport(e, safe)
      }
      const context = {
        enemy: e,
        horde: this,
        target: to,
        damage: e.power,
        now,
        hurt,
      }
      Object.assign(e.previous, e.position)
      Object.assign(e.previousFacing, e.facing)
      const prior = e.phase
      e.timer -= dt
      if (e.phase === 'spawn' && e.timer > 0) continue
      if ((e.phase === 'spawn' || e.phase === 'recover') && e.timer <= 1e-8) {
        if (e.phase === 'recover')
          e.ready = Math.max(e.ready, now + (e.interval ?? 0))
        e.phase = 'move'
        e.think = 0
      }
      if (e.phase === 'windup') {
        e.windupStep?.(to)
        if (e.timer <= 1e-8) this.attack(context)
      }
      if (e.phase === 'move' || e.phase === 'recover') {
        aim(
          e,
          to,
          (e.definition.group === 'tank'
            ? settings.tank.turn
            : settings.chase.turn) * dt,
        )
        if ((e.think -= dt) <= 0) {
          const dist = e.definition.group
            ? planar(e.center, to)
            : distance(e.center, to)
          this.steer(e, player, dist, this.nav.visible(e.center, to), context)
          e.think = t.decisionInterval + (e.life % 5) * t.decisionOffset
        }
        if (e.phase === 'move' || e.phase === 'recover')
          this.updateSteering(e, player, to, context, dt)
      }
      if (e.phase === 'attack' &&
        ((e.definition.group === 'suporte' && e.definition.slot === 0) ||
         (e.definition.group === 'heroi' && e.definition.slot === 4)))
        this.updateSteering(e, player, to, context, dt)
      this.move(e, dt, now)
      if (e.phase === 'attack' && prior === 'attack') {
        const finish = e.attackStep?.(context, dt)
        if (e.phase === 'attack' && (finish || e.timer <= 1e-8)) this.recover(e)
      }
      e.sync()
    }
    for (const obj of this.objects.values()) {
      obj.now = now
      if (obj.health <= 0 || obj.expires <= now) this.removeObject(obj.id)
      else obj.tick?.(now)
    }
    for (const hazard of this.hazards) {
      hazard.step(now, to, hurt)
      if (hazard.end <= now + 1e-8) this.hazards.delete(hazard)
    }
    this.bolts.step(dt, hurt)
    if (this.flashes.length)
      this.flashes = this.flashes.filter((flash) => flash.end > now)
  }

  get playerVelocity() {
    return this.physics.resolvedVelocity
  }
  get playerFeet() {
    return this.physics.feet
  }
  signal(e: Enemy, cue: GameEvents['ENEMY_SOUND']['cue'], index = 0) {
    if (
      e.definition.group &&
      (cue === 'expose' ||
        cue === 'ricochet' ||
        planar(e.position, this.physics.feet) < 18 * U)
    )
      this.sound?.({
        group: e.definition.group,
        slot: e.definition.slot ?? 0,
        cue,
        index,
      })
  }
  addObject(
    owner: Enemy,
    kind: ObjectKind,
    at: Vec3,
    size: Vec3,
    hp: number,
    radians = 0,
    expires = Infinity,
  ) {
    const life = ++this.sequence,
      id = 'hostile-object-' + life
    const cube = () =>
      R.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setTranslation(at.x, at.y, at.z)
        .setRotation({
          x: 0,
          y: Math.sin(radians / 2),
          z: 0,
          w: Math.cos(radians / 2),
        })
    const desc =
      kind === 'fuse'
        ? R.ColliderDesc.ball(size.x / 2).setTranslation(at.x, at.y, at.z)
        : cube()
    const collider = this.physics.world.createCollider(desc.setSensor(true))
    const solid =
      kind === 'pillar' ? this.physics.world.createCollider(cube()) : undefined
    const object = new FieldObject(
      id,
      life,
      owner.id,
      kind,
      at,
      size,
      hp,
      collider,
      solid,
      radians,
      expires,
    )
    if (kind !== 'pillar')
      this.boxes.set(collider.handle, {
        target: object,
        region: { kind: 'body' },
      })
    this.objects.set(id, object)
    return object
  }
  removeObject(id: string) {
    const obj = this.objects.get(id)
    if (!obj) return
    this.objects.delete(id)
    this.boxes.delete(obj.collider.handle)
    this.physics.world.removeCollider(obj.collider, false)
    if (obj.solid) this.physics.world.removeCollider(obj.solid, false)
    for (const e of this.entities.values())
      if (e.barrier?.source === id) e.barrier = undefined
  }
  eliminateAuxiliary(id: string) {
    const e = this.entities.get(id),
      object = this.objects.get(id)
    const owner = e?.owner ?? object?.owner
    if (!owner) return false
    if (e) this.remove(id)
    if (object) this.removeObject(id)
    const source = this.entities.get(owner)
    source?.encounter?.eliminated(id)
    if (source && object?.kind === 'panel') this.signal(source, 'break')
    return true
  }
  flash(e: Enemy, mark: Mark) {
    this.flashes.push({ mark, end: this.now + 0.15, owner: e.id })
  }
  *fieldMarks(): Iterable<Mark> {
    for (const hazard of this.hazards) yield hazard.mark
    for (const flash of this.flashes) yield flash.mark
  }
  clearThreats() {
    this.hazards.clear()
    this.flashes.length = 0
    this.bolts.active.clear()
  }
  dispose() {
    for (const id of this.entities.keys()) this.remove(id)
    this.clearThreats()
    this.nav.dispose?.()
    this.bolts.active.clear()
    this.physics.world.removeCharacterController(this.motor)
  }
}
