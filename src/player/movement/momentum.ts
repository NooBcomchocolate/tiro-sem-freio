import type { MovementTuning } from '../../config/game'
import type { MovementInput } from '../../input/InputManager'
import { capHorizontal, clamp, horizontal, type Vec3 } from '../../shared/math'
import type { Contacts } from './contracts'

function steer(v: Vec3, x: number, z: number, limit: number) {
  const cross = v.x * z - v.z * x
  const dot = v.x * x + v.z * z
  const angle = clamp(Math.atan2(cross || 0, dot), -limit, limit)
  const { x: vx, z: vz } = v
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  v.x = vx * cos - vz * sin
  v.z = vx * sin + vz * cos
}

export function integrateMomentum(
  v: Vec3,
  input: MovementInput,
  contact: Contacts,
  slide: boolean,
  dt: number,
  c: MovementTuning,
) {
  const { x, z } = input
  const strength = Math.min(1, Math.hypot(x, z))
  const speed = horizontal(v)
  if (!contact.grounded) {
    const decay = Math.exp(-c.airDrag * dt)
    v.x *= decay
    v.z *= decay
    if (strength > 0) {
      if (speed > 0)
        steer(v, x, z, c.airSteer * strength * Math.min(1, speed / c.base) * dt)
      const target = c.base * strength
      const add = Math.min(
        c.airAccel * strength * dt,
        Math.max(0, target - horizontal(v)),
      )
      v.x += (x / strength) * add
      v.z += (z / strength) * add
    }
  } else if (slide && speed >= c.slideMin) {
    const n = contact.normal
    v.x += c.gravity * n.x * n.y * dt
    v.z += c.gravity * n.z * n.y * dt
    if (strength > 0) steer(v, x, z, (c.slideTurn * strength * dt) / speed)
    const drag = Math.max(0, 1 - (c.slideDrag * dt) / Math.max(speed, 0.01))
    v.x *= drag
    v.z *= drag
  } else {
    // Ground control converges on cruise speed while excess momentum decays separately.
    const decay = Math.exp(-c.groundDrag * dt * (strength > 0 ? 0.18 : 1))
    v.x *= decay
    v.z *= decay
    if (strength > 0) {
      const along = (v.x * x + v.z * z) / strength
      const add = Math.min(
        Math.max(0, c.base * strength - along) / strength,
        c.groundAccel * dt,
      )
      if (along < 0) {
        const loss = Math.exp(-c.turnLoss * dt)
        v.x *= loss
        v.z *= loss
      }
      v.x += x * add
      v.z += z * add
    }
  }
  capHorizontal(v, c.max)
}
