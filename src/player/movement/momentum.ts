import type { MovementTuning } from '../../config/game'
import type { MovementInput } from '../../input/InputManager'
import { capHorizontal, horizontal, type Vec3 } from '../../shared/math'
import type { Contacts } from './contracts'
export function integrateMomentum(
  v: Vec3,
  input: MovementInput,
  contact: Contacts,
  slide: boolean,
  dt: number,
  c: MovementTuning,
) {
  const { x, z } = input
  const moving = x !== 0 || z !== 0
  const speed = horizontal(v)
  if (slide) {
    const n = contact.normal
    v.x += c.gravity * n.x * n.y * dt
    v.z += c.gravity * n.z * n.y * dt
    const dot = v.x * x + v.z * z
    if (moving && speed > 0) {
      const lateralX = x - (v.x * dot) / (speed * speed),
        lateralZ = z - (v.z * dot) / (speed * speed)
      v.x += lateralX * c.slideTurn * dt
      v.z += lateralZ * c.slideTurn * dt
    }
    const drag = Math.max(0, 1 - (c.slideDrag * dt) / Math.max(speed, 0.01))
    v.x *= drag
    v.z *= drag
  } else {
    const drag = contact.grounded ? c.groundDrag : c.airDrag
    // Ground control converges on cruise speed while excess momentum decays separately.
    const decay = Math.exp(-drag * dt * (moving && contact.grounded ? 0.18 : 1))
    v.x *= decay
    v.z *= decay
    if (moving) {
      const strength = Math.min(1, Math.hypot(x, z))
      const along = (v.x * x + v.z * z) / strength
      const add = Math.min(
        Math.max(0, c.base * strength - along) / strength,
        (contact.grounded ? c.groundAccel : c.airAccel) * dt,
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
