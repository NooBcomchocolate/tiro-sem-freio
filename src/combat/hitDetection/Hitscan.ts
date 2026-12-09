import R from '@dimforge/rapier3d-compat'
import { combatConfig, type WeaponDefinition } from '../../config/combat'
import type { CapsuleWorld } from '../../physics/CapsuleWorld'
import { radians, vec, type Vec3 } from '../../shared/math'
import type { AimRay, TargetHitbox, TargetImpact } from './contracts'

const pointAt = (p: Vec3, d: Vec3, t: number) =>
  vec(p.x + d.x * t, p.y + d.y * t, p.z + d.z * t)

export function cameraDirection(yaw: number, pitch: number) {
  const cos = Math.cos(pitch)
  return vec(-Math.sin(yaw) * cos, Math.sin(pitch), -Math.cos(yaw) * cos)
}

const assist = combatConfig.aim
const rotation = { x: 0, y: 0, z: 0, w: 1 }

export class Hitscan {
  private ray = new R.Ray(vec(), vec(0, 0, -1))
  private assistShape = new R.Ball(assist.assistRadius)

  constructor(
    private physics: CapsuleWorld,
    private hitboxes: ReadonlyMap<number, TargetHitbox>,
  ) {}

  private collect({ origin, direction }: AimRay, range: number, limit: number) {
    const { world, playerCollider } = this.physics
    this.ray.origin = origin
    this.ray.dir = direction
    const wall = world.castRayAndGetNormal(
      this.ray,
      range,
      true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      playerCollider,
      undefined,
      (collider) => !this.hitboxes.has(collider.handle),
    )
    const wallDistance = wall?.timeOfImpact ?? range
    const hits: TargetImpact[] = []
    world.intersectionsWithRay(
      this.ray,
      wallDistance,
      true,
      (hit) => {
        const hitbox = this.hitboxes.get(hit.collider.handle)
        if (hitbox && (!wall || hit.timeOfImpact < wallDistance)) {
          hits.push({
            ...hitbox,
            distance: hit.timeOfImpact,
            position: pointAt(origin, direction, hit.timeOfImpact),
            normal: hit.normal,
            direction,
          })
        }
        return true
      },
      undefined,
      undefined,
      playerCollider,
      undefined,
      (collider) =>
        (this.hitboxes.get(collider.handle)?.target.health ?? 0) > 0,
    )
    const regionPriority = { weak: 0, head: 1, body: 2 }
    hits.sort(
      (a, b) =>
        a.distance - b.distance ||
        regionPriority[a.region.kind] - regionPriority[b.region.kind] ||
        (a.target.id < b.target.id ? -1 : Number(a.target.id > b.target.id)),
    )
    const unique = new Set<string>()
    const targets: TargetImpact[] = []
    let slots = 0
    for (const hit of hits) {
      if (slots >= limit) break
      if (unique.has(hit.target.id)) continue
      unique.add(hit.target.id)
      targets.push(hit)
      if (!hit.target.interceptsOverflow) slots++
    }

    if (slots >= limit && targets.length > 0)
      return {
        targets,
        surface: null,
        end: targets[targets.length - 1].position,
      }
    const end = pointAt(origin, direction, wallDistance)
    return {
      targets,
      surface: wall ? { position: end, normal: wall.normal, direction } : null,
      end,
    }
  }

  private correction({ origin, direction }: AimRay, range: number) {
    const hit = this.physics.world.castShape(
      origin,
      rotation,
      direction,
      this.assistShape,
      0,
      range,
      true,
      undefined,
      undefined,
      this.physics.playerCollider,
      undefined,
      (c) => (this.hitboxes.get(c.handle)?.target.health ?? 0) > 0,
    )
    if (!hit) return null
    const center = hit.collider.translation()
    const dx = center.x - origin.x,
      dy = center.y - origin.y,
      dz = center.z - origin.z
    const distance = Math.hypot(dx, dy, dz)
    if (distance === 0) return null
    // Limit both world-space and angular correction toward the region.
    const projected = dx * direction.x + dy * direction.y + dz * direction.z
    if (projected <= 0) return null
    const offset = vec(
      dx - projected * direction.x,
      dy - projected * direction.y,
      dz - projected * direction.z,
    )
    const length = Math.hypot(offset.x, offset.y, offset.z)
    if (length === 0) return null
    const maximum = Math.min(
      assist.assistRadius,
      projected * Math.tan(radians(assist.assistAngle)),
    )
    const factor = Math.min(1, maximum / length)
    const x = projected * direction.x + offset.x * factor
    const y = projected * direction.y + offset.y * factor
    const z = projected * direction.z + offset.z * factor
    const norm = Math.hypot(x, y, z)
    return {
      direction: vec(x / norm, y / norm, z / norm),
      target: this.hitboxes.get(hit.collider.handle)!.target.id,
    }
  }

  trace(aim: AimRay, weapon: WeaponDefinition, magnetism: boolean) {
    const straight = this.collect(aim, weapon.range, weapon.penetration)
    if (magnetism && straight.targets.length === 0 && weapon.penetration > 0) {
      const { origin } = aim
      const limit = straight.surface
        ? Math.hypot(
            straight.end.x - origin.x,
            straight.end.y - origin.y,
            straight.end.z - origin.z,
          )
        : weapon.range
      const corrected = limit > 0 ? this.correction(aim, limit) : null
      if (corrected) {
        const path = this.collect(
          { origin: aim.origin, direction: corrected.direction },
          weapon.range,
          weapon.penetration,
        )
        if (path.targets[0]?.target.id === corrected.target)
          return { ...path, direction: corrected.direction, assisted: true }
      }
    }
    return { ...straight, direction: aim.direction, assisted: false }
  }
}
