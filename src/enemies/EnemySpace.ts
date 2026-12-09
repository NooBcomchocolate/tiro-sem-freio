import R from '@dimforge/rapier3d-compat'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import type { Arena } from '../world/arenas/contracts'
import { vec, type Vec3 } from '../shared/math'
import { dot, offset, planar } from './attacks'
import type { Enemy } from './Enemy'
import {
  above,
  distance,
  rotation,
  scenery,
  type NavigationField,
} from './Navigation'
import type { FieldObject } from './objects'
import type { Projectiles } from './Projectiles'
import { U } from './roster'

/** Spatial queries and swept movement shared by hostile abilities. */
export class EnemySpace {
  private ray = new R.Ray(vec(), vec())
  private floor = new R.Ray(vec(), vec(0, -1, 0))
  private chargeShape = new R.Ball(0.1)
  private plowShape = new R.Cuboid(0.62, 0.27, 0.13)
  private movedShape = new R.Capsule(0.3, 0.4)
  constructor(
    private physics: CapsuleWorld,
    private arena: Arena,
    private nav: NavigationField,
    private bolts: Projectiles,
    private neighbors: (at: Vec3, radius: number) => Enemy[],
    private objects: () => Iterable<FieldObject>,
  ) {}
  groundEffect(at: Vec3, target: Vec3) {
    const feetY = this.physics.feet.y
    return (
      Math.abs(at.y - feetY) <= 0.68 * U &&
      this.nav.visible(above(at, 0.24), vec(target.x, feetY + 0.24, target.z))
    )
  }
  floorAt(at: Vec3, clearance = 0) {
    this.floor.origin = above(at, 0.2)
    const hit = this.physics.world.castRayAndGetNormal(
      this.floor,
      3,
      true,
      scenery,
    )
    if (!hit || hit.normal.y < 0.7) return
    const floor = above(at, 0.215 - hit.timeOfImpact)
    if (
      clearance &&
      this.physics.world.intersectionWithShape(
        above(floor, clearance + 0.08),
        rotation,
        new R.Ball(clearance),
        scenery,
      )
    )
      return
    return floor
  }
  nearPoint(at: Vec3, min: number, clearance: number, exclude: Vec3[] = []) {
    let best: Vec3 | undefined,
      score = Infinity
    for (const node of this.nav.reachable) {
      const p = node.at,
        d = distance(at, p)
      if (
        d < min ||
        d >= score ||
        Math.abs(at.y - p.y) > 1.25 ||
        planar(p, this.physics.feet) < clearance + 1.2 * U ||
        exclude.some((q) => planar(q, p) < 2 * U) ||
        this.neighbors(above(p, 1), clearance).length ||
        !this.floorAt(p, clearance)
      )
        continue
      best = p
      score = d
    }
    if (best && score <= Math.max(min + 1.1 * U, 1.7 * U)) return best
    for (
      let r = Math.max(min, 0.65 * U);
      r <= (best ? score : Math.max(min + 4 * U, 4 * U));
      r += 0.65 * U
    ) {
      for (let i = 0; i < 12; i++) {
        const theta = (i * Math.PI) / 6
        const p = this.floorAt(
          above(offset(at, vec(Math.cos(theta), 0, Math.sin(theta)), r), 0.24),
          clearance,
        )
        if (
          !p ||
          Math.abs(at.y - p.y) > 0.75 ||
          planar(p, this.physics.feet) < clearance + 1.2 * U ||
          exclude.some((q) => planar(q, p) < 2 * U) ||
          this.neighbors(above(p, 0.7), clearance).length ||
          !this.nav.visible(above(at, 0.65), above(p, 0.65))
        )
          continue
        return p
      }
    }
    return best
  }
  canStand(e: Enemy, at: Vec3, ignored?: Enemy) {
    this.movedShape.radius = e.radius - 0.025
    this.movedShape.halfHeight = e.height * 0.5 - e.radius
    const floor = this.floorAt(above(at, 0.24))
    return (
      !!floor &&
      Math.abs(floor.y - at.y) < 0.43 &&
      !this.physics.world.intersectionWithShape(
        above(floor, e.height * 0.5),
        rotation,
        this.movedShape,
        scenery,
      ) &&
      (ignored === undefined ||
        this.neighbors(above(floor, e.height / 2), e.radius).every(
          (other) => other === ignored || other === e,
        ))
    )
  }
  teleport(e: Enemy, at: Vec3) {
    Object.assign(e.position, at)
    Object.assign(e.previous, at)
    e.velocity = vec()
    e.sync()
  }
  clip(at: Vec3, to: Vec3) {
    this.ray.origin = at
    this.ray.dir = vec(to.x - at.x, to.y - at.y, to.z - at.z)
    const wall = this.physics.world.castRay(this.ray, 1, true, scenery)
    return offset(at, this.ray.dir, wall?.timeOfImpact ?? 1)
  }
  reflection(origin: Vec3, target: Vec3, radius: number, range: number) {
    const surfaces = this.arena.reflectiveBlocks
    if (!surfaces?.length) return
    let best: import('./Projectiles').Ricochet | undefined
    let shortest = range
    for (const block of this.arena.blocks) {
      if (!surfaces.includes(block.id) || block.pitch || block.roll) continue
      for (const axis of ['x', 'z'] as const)
        for (const side of [-1, 1]) {
          const plane = block.at[axis] + side * (block.size[axis] / 2 + radius)
          if (
            (origin[axis] - plane) * side <= radius ||
            (target[axis] - plane) * side <= radius
          )
            continue
          const mirror = { ...target, [axis]: 2 * plane - target[axis] }
          const length = distance(origin, mirror)
          if (length >= shortest) continue
          const dir = vec(
            (mirror.x - origin.x) / length,
            (mirror.y - origin.y) / length,
            (mirror.z - origin.z) / length,
          )
          if (Math.abs(dir[axis]) < 0.2) continue
          const hit = this.bolts.wall(origin, dir, length, radius)
          if (
            !hit ||
            this.physics.surfaceId(hit.collider.handle) !== block.id ||
            Math.abs(hit.normal1[axis] - side) > 0.08
          )
            continue
          const at = offset(origin, dir, hit.time_of_impact)
          const outgoing = offset(dir, hit.normal1, -2 * dot(dir, hit.normal1))
          const after = offset(at, hit.normal1, 0.009)
          const to = distance(at, target)
          if (this.bolts.wall(after, outgoing, to, radius)) continue
          shortest = length
          best = {
            handle: hit.collider.handle,
            at,
            next: offset(at, outgoing, range - hit.time_of_impact),
          }
        }
    }
    return best
  }
  clearTravel(e: Enemy, facing: Vec3, length: number, allowPillar = false) {
    const hit = this.physics.world.castShape(
      above(e.center, 0.04),
      rotation,
      facing,
      e.hull.shape,
      0,
      length,
      true,
      scenery,
    )
    if (hit)
      return (
        allowPillar &&
        [...this.objects()].some((o) => o.solid?.handle === hit.collider.handle)
      )
    return this.canStand(e, offset(e.position, facing, length))
  }
  advanceCharge(e: Enemy, facing: Vec3, length: number, halfWidth: number) {
    const { world, playerCollider } = this.physics
    const at = above(e.center, 0.04)
    const body = world.castShape(
      at,
      rotation,
      facing,
      e.hull.shape,
      0,
      length,
      true,
      scenery,
    )
    const limit = body?.time_of_impact ?? length
    const plow =
      e.spec.kind === 'tank_trator' || e.spec.kind === 'heroi_rebatedor'
    const nose = offset(
      above(e.position, Math.min(0.72, e.height * 0.55)),
      facing,
      Math.max(0, e.radius - (plow ? 0.1 : halfWidth * 0.45)),
    )
    const angle = Math.atan2(facing.x, facing.z) / 2
    const heading = plow
      ? { x: 0, y: Math.sin(angle), z: 0, w: Math.cos(angle) }
      : rotation
    this.plowShape.halfExtents.x = halfWidth
    this.chargeShape.radius = halfWidth
    const shape = plow ? this.plowShape : this.chargeShape
    const wall = world.castShape(
      nose,
      heading,
      facing,
      shape,
      0,
      limit,
      true,
      scenery,
    )
    const moved = Math.min(limit, wall?.time_of_impact ?? limit)
    const hit = world.castShape(
      nose,
      heading,
      facing,
      shape,
      0,
      moved,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (collider) => collider.handle === playerCollider.handle,
    )
    const wallHit = wall ?? body
    const ground = this.floorAt(offset(e.position, facing, moved))
    if (!ground) return { length: 0, player: false, wall: -1 }
    Object.assign(e.position, ground)
    e.travel += moved
    return {
      length: moved,
      player: !!hit && (!wallHit || hit.time_of_impact < moved - 1e-6),
      wall: wallHit?.collider.handle,
    }
  }
  private jumpPoint(start: Vec3, destination: Vec3, t: number) {
    const p = offset(
      start,
      vec(destination.x - start.x, 0, destination.z - start.z),
      t,
    )
    p.y = start.y + (destination.y - start.y) * t + 0.83 * Math.sin(t * Math.PI)
    return p
  }

  private jumpBlocked(e: Enemy, from: Vec3, to: Vec3) {
    const delta = vec(to.x - from.x, to.y - from.y, to.z - from.z)
    return this.physics.world.castShape(
      above(from, e.height / 2 + 0.014),
      rotation,
      delta,
      e.hull.shape,
      0,
      1,
      true,
      scenery,
    )
  }

  clearJump(e: Enemy, destination: Vec3) {
    let from = e.position
    for (let n = 1; n <= 8; n++) {
      const next = this.jumpPoint(e.position, destination, n / 8)
      if (this.jumpBlocked(e, from, next)) return false
      from = next
    }
    return true
  }

  leap(
    e: Enemy,
    destination: Vec3,
    total: number,
    start: Vec3,
    elapsed: number,
  ) {
    const next = this.jumpPoint(
      start,
      destination,
      Math.min(1, elapsed / total),
    )
    if (this.jumpBlocked(e, e.position, next)) {
      this.teleport(e, this.floorAt(above(e.position, 0.1)) ?? start)
      return false
    }
    Object.assign(e.position, next)
    return true
  }
}
