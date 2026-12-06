import { gameConfig } from '../config/game'
import type { Vec3 } from '../shared/math'
import type { JumpPad } from './arenas/contracts'
export class JumpPads {
  private occupied: string | null = null
  private lock = 0
  constructor(private pads: readonly JumpPad[]) {}
  check(feet: Vec3, grounded: boolean, dt: number) {
    this.lock = Math.max(0, this.lock - dt)
    const pad = this.pads.find(
      (p) =>
        Math.abs(feet.y - p.at.y) < 0.27 &&
        Math.hypot(feet.x - p.at.x, feet.z - p.at.z) <= p.radius,
    )
    if (!pad) {
      this.occupied = null
      return
    }
    if (!grounded || this.lock > 0 || this.occupied === pad.id) return
    this.occupied = pad.id
    this.lock = gameConfig.arena.padLock
    return pad
  }
}
