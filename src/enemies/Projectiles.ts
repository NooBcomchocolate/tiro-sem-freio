import R from '@dimforge/rapier3d-compat'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import { vec, type Vec3 } from '../shared/math'
import { dot, offset } from './attacks'
import { distance, rotation, scenery } from './Navigation'

export interface Ricochet {
  handle: number
  at: Vec3
  next: Vec3
}
interface Bolt {
  position: Vec3
  direction: Vec3
  speed: number
  radius: number
  damage: number
  life: number
  event: { hit: boolean }
  owner?: string
  ricochet?: Ricochet
}
export class Projectiles {
  readonly active = new Set<Bolt>()
  private shape = new R.Ball(0.15)
  constructor(
    private physics: CapsuleWorld,
    private bounced: (owner?: string) => void,
  ) {}

  wall(at: Vec3, dir: Vec3, range: number, radius: number) {
    this.shape.radius = radius
    return this.physics.world.castShape(
      at,
      rotation,
      dir,
      this.shape,
      0,
      range,
      true,
      scenery,
    )
  }

  launch(
    at: Vec3,
    to: Vec3,
    damage: number,
    spread = 0,
    speed = 21,
    radius = 0.112,
    range = 7.2,
    event = { hit: false },
    owner?: string,
    ricochet?: Ricochet,
  ) {
    const d = distance(at, to)
    if (d < 0.001) return
    const x = (to.x - at.x) / d,
      z = (to.z - at.z) / d
    this.active.add({
      position: { ...at },
      damage,
      speed,
      radius,
      life: range / speed,
      event,
      owner,
      ricochet,
      direction: vec(
        x * Math.cos(spread) - z * Math.sin(spread),
        (to.y - at.y) / d,
        z * Math.cos(spread) + x * Math.sin(spread),
      ),
    })
  }

  step(dt: number, hurt: (amount: number) => void) {
    const { world, playerCollider } = this.physics
    for (const bolt of this.active) {
      let remaining = Math.min(dt, bolt.life) * bolt.speed
      bolt.life -= dt
      while (remaining > 1e-7 && this.active.has(bolt)) {
        const { position, direction, radius } = bolt
        const wall = this.wall(position, direction, remaining, radius)
        const player = world.castShape(
          position,
          rotation,
          direction,
          this.shape,
          0,
          remaining,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (c) => c.handle === playerCollider.handle,
        )
        if (
          player &&
          (!wall || player.time_of_impact < wall.time_of_impact - 1e-6)
        ) {
          if (!bolt.event.hit) {
            bolt.event.hit = true
            hurt(bolt.damage)
          }
          this.active.delete(bolt)
        } else if (wall) {
          const ricochet = bolt.ricochet
          const at = offset(position, direction, wall.time_of_impact)
          if (
            !ricochet ||
            wall.collider.handle !== ricochet.handle ||
            distance(at, ricochet.at) > 0.12
          ) {
            this.active.delete(bolt)
            break
          }
          const n = wall.normal1,
            component = 2 * dot(direction, n)
          bolt.direction = offset(direction, n, -component)
          bolt.position = offset(at, n, 0.009)
          bolt.ricochet = undefined
          remaining -= wall.time_of_impact
          this.bounced(bolt.owner)
        } else {
          bolt.position = offset(position, direction, remaining)
          break
        }
      }
      if (bolt.life <= 0) this.active.delete(bolt)
    }
  }
}
