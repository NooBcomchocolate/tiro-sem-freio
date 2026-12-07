import R from '@dimforge/rapier3d-compat'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import { vec, type Vec3 } from '../shared/math'
import { hostileTuning as t } from './catalog'
import { distance, rotation } from './Navigation'
interface Bolt {
  position: Vec3
  velocity: Vec3
  damage: number
  life: number
}
export class Projectiles {
  readonly active = new Set<Bolt>()
  private shape = new R.Ball(0.15)
  constructor(private physics: CapsuleWorld) {}
  launch(at: Vec3, to: Vec3, damage: number, spread = 0) {
    const d = distance(at, to) || 1,
      x = (to.x - at.x) / d,
      z = (to.z - at.z) / d
    this.active.add({
      position: { ...at },
      damage,
      life: t.boltLife,
      velocity: vec(
        (x * Math.cos(spread) - z * Math.sin(spread)) * t.boltSpeed,
        ((to.y - at.y) / d) * t.boltSpeed,
        (z * Math.cos(spread) + x * Math.sin(spread)) * t.boltSpeed,
      ),
    })
  }
  step(dt: number, hurt: (amount: number) => void) {
    for (const bolt of this.active) {
      const hit = this.physics.world.castShape(
        bolt.position,
        rotation,
        bolt.velocity,
        this.shape,
        0,
        dt,
        true,
        R.QueryFilterFlags.EXCLUDE_SENSORS,
      )
      if (hit || (bolt.life -= dt) <= 0) {
        this.active.delete(bolt)
        if (hit?.collider.handle === this.physics.playerCollider.handle)
          hurt(bolt.damage)
      } else {
        bolt.position.x += bolt.velocity.x * dt
        bolt.position.y += bolt.velocity.y * dt
        bolt.position.z += bolt.velocity.z * dt
      }
    }
  }
}
