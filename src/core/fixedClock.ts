import { gameConfig } from '../config/game'
export class FixedClock {
  readonly step = 1 / gameConfig.physics.hz
  private accumulator = 0
  reset() {
    this.accumulator = 0
  }
  advance(delta: number, update: (dt: number) => void) {
    this.accumulator += Math.min(
      Math.max(delta, 0),
      gameConfig.physics.maxDelta,
    )
    let count = 0
    while (
      this.accumulator + 1e-10 >= this.step &&
      count < gameConfig.physics.maxSteps
    ) {
      update(this.step)
      this.accumulator = Math.max(0, this.accumulator - this.step)
      count++
    }
    if (this.accumulator >= this.step) this.accumulator %= this.step
    return this.accumulator / this.step
  }
}
