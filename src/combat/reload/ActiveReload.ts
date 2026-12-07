import type { ReloadTuning } from '../../config/combat'
import { clamp } from '../../shared/math'

export type ReloadResult = 'normal' | 'perfect' | 'good' | 'failed'

// Simulation timestamps accumulate floating-point error at exact window boundaries.
export const timeTolerance = 1e-9

export class ActiveReload {
  result: ReloadResult | null = null

  constructor(
    readonly started: number,
    readonly tuning: Readonly<ReloadTuning>,
  ) {}

  private get failureDelay() {
    return this.result === 'failed'
      ? this.tuning.duration * this.tuning.failureFraction
      : 0
  }

  get duration() {
    return this.tuning.duration + this.failureDelay
  }

  get end() {
    return this.started + this.duration
  }

  progress(now: number) {
    return clamp((now - this.started) / this.tuning.duration, 0, 1)
  }

  attempt(now: number): ReloadResult | null {
    if (this.result || now + timeTolerance >= this.end) return null
    const progress = this.progress(now)
    const inside = ([min, max]: readonly [number, number]) =>
      progress >= min - timeTolerance && progress <= max + timeTolerance
    this.result = inside(this.tuning.perfect)
      ? 'perfect'
      : inside(this.tuning.good)
        ? 'good'
        : 'failed'
    return this.result
  }

  complete(now: number) {
    return (
      this.result === 'perfect' ||
      this.result === 'good' ||
      now + timeTolerance >= this.end
    )
  }
}
