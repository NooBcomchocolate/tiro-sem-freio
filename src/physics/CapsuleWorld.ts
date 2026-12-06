import R from '@dimforge/rapier3d-compat'
import { gameConfig } from '../config/game'
import type { Arena } from '../world/arenas/contracts'
import { vec, radians, type Vec3 } from '../shared/math'
import {
  emptyContacts,
  type Contacts,
  type WallContact,
} from '../player/movement/contracts'
const p = gameConfig.physics
const upRotation = { x: 0, y: 0, z: 0, w: 1 }
const floorCos = Math.cos(radians(p.slope))
const directions = Array.from({ length: 8 }, (_, i) =>
  vec(Math.sin((i * Math.PI) / 4), 0, Math.cos((i * Math.PI) / 4)),
)
export class CapsuleWorld {
  readonly world = new R.World(vec(0, -gameConfig.movement.gravity, 0))
  private motor = this.world.createCharacterController(p.skin)
  private body: R.RigidBody
  private collider: R.Collider
  private colliders = new Map<number, string>()
  private shapes = {
    standing: new R.Capsule(p.standing / 2 - p.radius, p.radius),
    low: new R.Capsule(p.low / 2 - p.radius, p.radius),
  }
  private eyeShape = new R.Ball(gameConfig.camera.eyeRadius)
  private ray = new R.Ray(vec(), vec(0, -1, 0))
  readonly resolvedVelocity = vec()
  height: number = p.standing
  feet = vec()
  contacts = emptyContacts()
  constructor(arena: Arena) {
    this.world.timestep = 1 / p.hz
    for (const b of arena.blocks) {
      const s = b.size,
        c = this.world.createCollider(
          R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2)
            .setTranslation(b.at.x, b.at.y, b.at.z)
            .setRotation({
              x: Math.sin(b.pitch / 2) * Math.cos((b.roll ?? 0) / 2),
              y: -Math.sin(b.pitch / 2) * Math.sin((b.roll ?? 0) / 2),
              z: Math.cos(b.pitch / 2) * Math.sin((b.roll ?? 0) / 2),
              w: Math.cos(b.pitch / 2) * Math.cos((b.roll ?? 0) / 2),
            }),
        )
      this.colliders.set(c.handle, b.id)
    }
    this.body = this.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased(),
    )
    this.collider = this.world.createCollider(
      new R.ColliderDesc(this.shapes.standing),
      this.body,
    )
    this.motor.setMaxSlopeClimbAngle(radians(p.slope))
    this.motor.setMinSlopeSlideAngle(radians(p.slope + 2))
    this.motor.enableSnapToGround(p.snap)
    this.teleport(arena.spawn)
  }
  get playerCollider() {
    return this.collider
  }
  teleport(feet: Vec3) {
    Object.assign(this.resolvedVelocity, vec())
    this.height = p.standing
    this.collider.setShape(this.shapes.standing)
    this.feet = { ...feet }
    this.body.setTranslation(
      vec(feet.x, feet.y + this.height / 2, feet.z),
      true,
    )
    this.body.setNextKinematicTranslation(this.body.translation())
    this.world.step()
    this.contacts = this.probe(false)
    this.contacts.grounded = this.supported(this.contacts)
  }
  private supported(c: Contacts) {
    return c.groundDistance <= p.skin + 0.014 + p.radius * (1 / c.normal.y - 1)
  }
  private cast(at: Vec3, dir: Vec3, dist: number) {
    this.ray.origin = at
    this.ray.dir = dir
    return this.world.castRayAndGetNormal(
      this.ray,
      dist,
      true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.collider,
    )
  }
  private surface(handle: number, n: Vec3): WallContact {
    return {
      id:
        (this.colliders.get(handle) ?? String(handle)) +
        '/' +
        Math.round(n.x) +
        ',' +
        Math.round(n.z),
      normal: { ...n },
    }
  }
  private probe(grounded: boolean): Contacts {
    const f = this.feet,
      origin = vec(f.x, f.y + this.height / 2, f.z)
    const floor = this.cast(origin, vec(0, -1, 0), this.height / 2 + 5)
    const valid = floor && floor.normal.y >= floorCos
    const dist = valid
      ? Math.max(0, floor.timeOfImpact - this.height / 2)
      : Infinity
    let wall: WallContact | null = null
    if (!grounded) {
      let nearest = p.wallReach as number
      for (const d of directions) {
        const hit = this.cast(origin, d, nearest)
        if (hit && Math.abs(hit.normal.y) < 0.22) {
          nearest = hit.timeOfImpact
          wall = this.surface(hit.collider.handle, hit.normal)
        }
      }
    }
    return {
      grounded,
      normal: valid ? { ...floor.normal } : vec(0, 1, 0),
      groundDistance: dist,
      wall,
    }
  }
  eyeClearance(x: number, feetY: number, z: number, wanted: number) {
    const start = this.height - gameConfig.camera.eyeMargin
    if (wanted <= start) return wanted
    const hit = this.world.castShape(
      vec(x, feetY + start, z),
      upRotation,
      vec(0, 1, 0),
      this.eyeShape,
      p.skin,
      wanted - start,
      true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.collider,
    )
    return hit ? start + Math.max(0, hit.time_of_impact - p.skin) : wanted
  }
  posture(wantsLow: boolean) {
    const height = wantsLow ? p.low : p.standing
    if (this.height === height) return
    const shape = wantsLow ? this.shapes.low : this.shapes.standing
    const center = vec(this.feet.x, this.feet.y + height / 2, this.feet.z)
    if (
      !wantsLow &&
      this.world.intersectionWithShape(
        center,
        upRotation,
        shape,
        R.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        this.collider,
      )
    )
      return
    this.collider.setShape(shape)
    this.body.setTranslation(center, true)
    this.height = height
  }
  move(v: Vec3, dt: number) {
    const n = this.contacts.normal
    const follow =
      this.contacts.grounded && v.y <= 0
        ? -(n.x * v.x + n.z * v.z) / Math.max(n.y, floorCos)
        : 0
    this.motor.computeColliderMovement(
      this.collider,
      vec(v.x * dt, (v.y + follow) * dt, v.z * dt),
      R.QueryFilterFlags.EXCLUDE_SENSORS,
    )
    const move = this.motor.computedMovement(),
      wasDescending = v.y <= 0
    let floorNormal: Vec3 | null = null,
      wall: WallContact | null = null
    for (let i = 0; i < this.motor.numComputedCollisions(); i++) {
      const hit = this.motor.computedCollision(i)
      if (!hit) continue
      const n = hit.normal1
      if (n.y >= floorCos) {
        floorNormal = { ...n }
        continue
      }
      if (n.y < -0.6 && v.y > 0) v.y = 0
      if (Math.abs(n.y) < 0.22 && hit.collider) {
        wall = this.surface(hit.collider.handle, n)
        const into = v.x * n.x + v.z * n.z
        if (into < 0) {
          v.x -= n.x * into
          v.z -= n.z * into
        }
      }
    }
    this.resolvedVelocity.x = move.x / dt
    this.resolvedVelocity.y = move.y / dt
    this.resolvedVelocity.z = move.z / dt
    const center = this.body.translation()
    center.x += move.x
    center.y += move.y
    center.z += move.z
    this.body.setNextKinematicTranslation(center)
    this.world.step()
    this.feet.x = center.x
    this.feet.y = center.y - this.height / 2
    this.feet.z = center.z
    const next = this.probe(
      wasDescending && (this.motor.computedGrounded() || !!floorNormal),
    )
    if (wasDescending && this.supported(next)) next.grounded = true
    if (floorNormal) next.normal = floorNormal
    if (wall) next.wall = wall
    this.contacts = next
  }
  dispose() {
    this.world.free()
  }
}
let ready: Promise<void> | null = null
export const initPhysics = () => (ready ??= R.init())
