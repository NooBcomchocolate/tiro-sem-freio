import R from '@dimforge/rapier3d-compat'
import { gameConfig } from '../config/game'
import { unitXZ, radians, clamp, vec, type Vec3 } from '../shared/math'
import type { EnemyDefinition } from './catalog'
import type { Enemy } from './Enemy'
import type { AttackHandler } from './attacks'
import { above, rotation, scenery } from './Navigation'
import { meleeVisual } from './meleeVisual'

export const U = gameConfig.physics.radius * 2
const V = gameConfig.movement.base
export function turn(e: Enemy, target: Vec3, limit: number) {
  const a = Math.atan2(e.facing.x, e.facing.z)
  const b = Math.atan2(target.x - e.position.x, target.z - e.position.z)
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  const yaw = a + clamp(diff, -limit, limit)
  e.facing = vec(Math.sin(yaw), 0, Math.cos(yaw))
  return Math.abs(diff)
}
function begin(e: Enemy, duration: number) {
  e.phase = 'attack'
  e.timer = duration
  e.velocity = vec()
}
const slash: AttackHandler = ({ enemy: e }) => {
  begin(e, 0.1)
  let hit = false
  return ({ target, horde, damage, hurt }) => {
    const dir = unitXZ(target.x - e.position.x, target.z - e.position.z)
    const distance = Math.hypot(
      target.x - e.position.x,
      target.z - e.position.z,
    )
    if (
      !hit &&
      distance <= e.definition.range &&
      Math.abs(target.y - e.center.y) < e.height * 0.5 + U / 2 &&
      dir.x * e.facing.x + dir.z * e.facing.z >=
        Math.cos(radians(e.attack === 'corte' ? 50 : 55)) &&
      horde.nav.visible(e.center, target)
    ) {
      hit = true
      hurt(damage)
    }
    if (
      e.timer <= 0 &&
      e.attack !== 'corte' &&
      distance <= 3 * U &&
      horde.nav.visible(e.center, target)
    ) {
      e.attack = e.attack === 'primeiro' ? 'segundo' : 'estocada'
      e.phase = 'windup'
      e.timer = e.attack === 'segundo' ? 0.22 : 0.26
      turn(e, target, radians(25))
    }
  }
}
const dash: AttackHandler = ({ enemy: e }) => {
  const barrel = e.attack === 'tambor',
    thrust = e.attack === 'estocada'
  const speed = (barrel ? 2.7 : thrust ? 2.5 : 3.4) * V
  let hit = false
  begin(e, barrel ? 0.65 : 1)
  e.travelLeft = (barrel ? 5 : thrust ? 1.8 : 2.8) * U
  e.velocity = vec(e.facing.x * speed, 0, e.facing.z * speed)
  return ({ horde, hurt, damage }, dt) => {
    const dx = e.position.x - e.previous.x,
      dz = e.position.z - e.previous.z
    const travel = dx * e.facing.x + dz * e.facing.z
    const expected = Math.min(e.travelLeft, speed * dt)
    e.travelLeft -= expected
    const width = barrel ? e.radius * 0.86 : U * 0.13
    const reach = e.radius + (thrust ? 0.6 * U : barrel ? 0 : 0.55 * U)
    const start = above(e.previous, e.height * 0.5)
    const contact = horde.physics.world.castShape(
      start,
      rotation,
      e.facing,
      new R.Ball(width),
      0,
      Math.max(0, travel) + reach,
      true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,
    )
    if (
      !hit &&
      (horde.physics.feet.x - start.x) * e.facing.x +
        (horde.physics.feet.z - start.z) * e.facing.z >=
        0 &&
      contact?.collider.handle === horde.physics.playerCollider.handle
    ) {
      hit = true
      hurt(damage * (thrust ? 13 / 7 : 1))
    }
    return (
      travel < expected - 0.01 ||
      Math.hypot(dx - e.facing.x * travel, dz - e.facing.z * travel) > 0.025 ||
      e.travelLeft <= 0.00001
    )
  }
}
const jump: AttackHandler = ({ enemy: e, horde,now }) => {
  e.landed = false
  const reposition=()=>{
    e.phase='move';e.detour=1+(e.life+e.detour)%4
    e.detourUntil=now+.4;e.nextAttack=e.detourUntil;e.think=0
  }
  const p = horde.physics,
    feet = p.feet
  const point = vec(
    feet.x + 0.15 * p.resolvedVelocity.x,
    feet.y,
    feet.z + 0.15 * p.resolvedVelocity.z,
  )
  const floor = p.world.castRayAndGetNormal(
    new R.Ray(above(point, 0.4), vec(0, -1, 0)),
    3,
    true,
    scenery,
  )
  if (!floor || floor.normal.y < 0.76) return reposition()
  point.y += 0.43 - floor.timeOfImpact
  if (
    p.world.intersectionWithShape(
      above(point, e.height / 2),
      rotation,
      e.hull.shape,
      scenery,
    )
  )
    return reposition()
  const t = 0.46
  // Sweep the actual capsule along a segmented ballistic arc before takeoff.
  let last = above(e.center, 0.04)
  for (let i = 1; i <= 8; i++) {
    const f = i / 8
    const next = vec(
      e.position.x + (point.x - e.position.x) * f,
      last.y,
      e.position.z + (point.z - e.position.z) * f,
    )
    next.y =
      e.center.y +
      0.04 +
      (point.y - e.position.y) * f +
      12 * t * t * f * (1 - f)
    const delta = vec(next.x - last.x, next.y - last.y, next.z - last.z)
    if (
      p.world.castShape(
        last,
        rotation,
        delta,
        e.hull.shape,
        0,
        1,
        true,
        scenery,
      )
    )
      return reposition()
    last = next
  }
  begin(e, t + 0.1)
  e.aimPoint = point
  e.velocity = vec(
    (point.x - e.position.x) / t,
    (point.y - e.position.y) / t + (24 * t) / 2,
    (point.z - e.position.z) / t,
  )
  return ({ target, hurt, damage }, dt) => {
    const moved = Math.hypot(
      e.position.x - e.previous.x,
      e.position.z - e.previous.z,
    )
    if (moved + 0.025 < Math.hypot(e.velocity.x, e.velocity.z) * dt) return true
    if (e.velocity.y === 0) {
      e.landed = true
      horde.attackSound?.(e)
      if (
        Math.hypot(e.position.x - point.x, e.position.z - point.z) < 0.2 &&
        Math.abs(e.position.y - point.y) < 0.16 &&
        Math.hypot(target.x - point.x, target.z - point.z) <= 1.1 * U + U / 2 &&
        Math.abs(p.feet.y - point.y) < 0.5 &&
        horde.nav.visible(above(point, 0.2), target)
      )
        hurt(damage)
      return true
    }
  }
}
const handlers = {
  corte: slash,
  primeiro: slash,
  segundo: slash,
  estocada: dash,
  tambor: dash,
  lanca: dash,
  pouso: jump,
}
type Profile = Pick<
  EnemyDefinition,
  | 'hp'
  | 'speed'
  | 'damage'
  | 'radius'
  | 'height'
  | 'windup'
  | 'recovery'
  | 'interval'
  | 'wave'
  | 'cost'
> & { asset: string; attack: keyof typeof handlers; min: number; max: number }
function define({
  asset,
  attack,
  min,
  max,
  speed,
  ...profile
}: Profile): EnemyDefinition {
  return {
    ...profile,
    speed: speed * V,
    range: max,
    color: 0xf28c28,
    attacks: handlers,
    createVisual: meleeVisual(asset),
    decide: (e, dist, visible) =>
      visible &&
      (dist < min || (e.intent === 'retreat' && dist < min + 0.12 * U))
        ? { intent: 'retreat' }
        : visible && dist <= e.definition.range
          ? { intent: 'hold', attack }
          : { intent: 'chase' },
  }
}
export const melees = {
  perseguidor: define({
    asset: 'Perseguidor',
    attack: 'corte',
    hp: 100,
    speed: 0.88,
    damage: 8,
    radius: 0.46,
    height: 1.75,
    min: 0,
    max: 0.46 + 0.85 * U + U / 2,
    windup: 0.26,
    recovery: 0.28,
    interval: 0.3,
    wave: 1,
    cost: 1,
  }),
  investidor: define({
    asset: 'Investidor',
    attack: 'tambor',
    hp: 170,
    speed: 0.64,
    damage: 17,
    radius: 0.73,
    height: 1.9,
    min: 2 * U,
    max: 5 * U,
    windup: 0.52,
    recovery: 0.65,
    interval: 0.85,
    wave: 2,
    cost: 2,
  }),
  saltador: define({
    asset: 'Saltador',
    attack: 'pouso',
    hp: 135,
    speed: 0.76,
    damage: 14,
    radius: 0.41,
    height: 2.1,
    min: 0,
    max: 4 * U,
    windup: 0.36,
    recovery: 0.55,
    interval: 0.75,
    wave: 4,
    cost: 2,
  }),
  avancador: define({
    asset: 'Avancador',
    attack: 'lanca',
    hp: 85,
    speed: 1,
    damage: 12,
    radius: 0.37,
    height: 1.36,
    min: 1.2 * U,
    max: 2.8 * U,
    windup: 0,
    recovery: 0.55,
    interval: 1,
    wave: 6,
    cost: 3,
  }),
  duelista: define({
    asset: 'Duelista',
    attack: 'primeiro',
    hp: 230,
    speed: 0.98,
    damage: 7,
    radius: 0.37,
    height: 2.55,
    min: 0,
    max: 0.37 + 1.05 * U + U / 2,
    windup: 0.32,
    recovery: 0.72,
    interval: 0.9,
    wave: 8,
    cost: 4,
  }),
}
