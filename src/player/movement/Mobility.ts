import type { MovementTuning } from '../../config/game'
import { capHorizontal, horizontal, unitXZ, type Vec3 } from '../../shared/math'
export class DashCharges {
  readonly remaining: number[]
  active = 0
  constructor(private config: MovementTuning) {
    this.remaining = Array.from({ length: config.dashCharges }, () => 0)
  }
  restoreOne() {
    const index = this.remaining.indexOf(Math.max(...this.remaining))
    if (index >= 0) this.remaining[index] = 0
  }
  get available() {
    let ready = 0
    for (const time of this.remaining) if (time === 0) ready++
    return ready
  }
  tick(dt: number) {
    this.active = Math.max(0, this.active - dt)
    for (let i = 0; i < this.remaining.length; i++)
      this.remaining[i] = Math.max(0, this.remaining[i] - dt)
  }
  use(v: Vec3, x: number, z: number, yaw: number) {
    const slot = this.remaining.indexOf(0)
    if (slot < 0 || this.active > 0) return false
    const c = this.config
    const dir = x || z ? unitXZ(x, z) : unitXZ(-Math.sin(yaw), -Math.cos(yaw))
    const speed = horizontal(v)
    const target = Math.max(c.dashSpeed, speed)
    const blended = unitXZ(
      dir.x * target + v.x * c.dashCarry,
      dir.z * target + v.z * c.dashCarry,
    )
    v.x = blended.x * target
    v.z = blended.z * target
    v.y = Math.max(0, v.y)
    this.remaining[slot] = c.dashRecharge
    this.active = c.dashTime
    return true
  }
}
export function redirect(v: Vec3, x: number, z: number, fraction: number) {
  if (!x && !z) return
  const speed = horizontal(v)
  const dir = unitXZ(
    v.x * (1 - fraction) + speed * x * fraction,
    v.z * (1 - fraction) + speed * z * fraction,
  )
  v.x = dir.x * speed
  v.z = dir.z * speed
}
export function hopBoost(v: Vec3, x: number, z: number, c: MovementTuning) {
  const dir = horizontal(v) > 0.1 ? unitXZ(v.x, v.z) : unitXZ(x, z)
  v.x += dir.x * c.hopGain
  v.z += dir.z * c.hopGain
  capHorizontal(v, c.max)
}
