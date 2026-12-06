import type {
  MobilePreferences,
  MobileProfile,
} from '../services/mobilePreferences'
import type { Quality } from '../config/game'

export const mobileProfiles = {
  Baixo: {
    fps: 30,
    min: 0.5,
    max: 0.8,
    shadow: 0,
    scenery: 1,
    effects: 'Baixa',
  },
  Equilibrado: {
    fps: 60,
    min: 0.65,
    max: 1.25,
    shadow: 1024,
    scenery: 2,
    effects: 'Média',
  },
  Alto: {
    fps: 120,
    min: 0.8,
    max: 1.8,
    shadow: 2048,
    scenery: 3,
    effects: 'Alta',
  },
} as const

const order: MobileProfile[] = ['Baixo', 'Equilibrado', 'Alto']
const windowTime = 1.5

export class MobileQuality {
  profile: MobileProfile
  dpr: number
  private cap: number
  private frameTime = 0
  private frames = 0
  private work = 0
  private renders = 0
  private pressure = 0
  private headroom = 0
  private nextRender = 0
  private lastRender = 0

  constructor(
    private selection: MobilePreferences['quality'],
    maxDpr: number,
    deviceDpr: number,
  ) {
    this.profile = selection === 'Auto' ? 'Equilibrado' : selection
    this.cap = Math.min(maxDpr, deviceDpr)
    this.dpr = this.maximum
  }

  private get maximum() {
    return Math.min(this.cap, mobileProfiles[this.profile].max)
  }

  get effectsQuality(): Quality {
    return mobileProfiles[this.profile].effects
  }

  resetTiming() {
    this.frameTime = this.frames = this.work = this.renders = 0
    this.pressure = this.headroom = 0
    this.nextRender = this.lastRender = 0
  }

  /** Returns elapsed render time in seconds. A negative value skips only the draw. */
  drawDelta(now: number) {
    if (now + 0.75 < this.nextRender) return -1
    const step = 1000 / mobileProfiles[this.profile].fps
    const delta = this.lastRender
      ? Math.min(0.12, (now - this.lastRender) / 1000)
      : 0
    this.nextRender =
      this.nextRender && now - this.nextRender < step
        ? this.nextRender + step
        : now + step
    this.lastRender = now
    return delta
  }

  sample(dt: number, workMs: number | null) {
    if (dt <= 0) return false
    this.frameTime += Math.min(dt, 0.25)
    this.frames++
    if (workMs !== null) {
      this.renders++
      this.work += workMs
    }
    if (this.frameTime < windowTime || !this.renders) return false
    const frameMs = (this.frameTime * 1000) / this.frames
    const averageWork = this.work / this.renders
    this.frameTime = this.frames = this.work = this.renders = 0

    const previous = this.profile,
      previousDpr = this.dpr
    const low = this.profile === 'Baixo'
    const overloaded =
      frameMs > (low ? 38 : 20.5) || averageWork > (low ? 24 : 14)
    const spare = frameMs <= (low ? 20 : 17.8) && averageWork < (low ? 11 : 9)
    this.pressure = overloaded ? this.pressure + 1 : 0
    this.headroom = spare ? this.headroom + 1 : 0

    if (this.pressure >= 2) {
      const minimum = Math.min(this.cap, mobileProfiles[this.profile].min)
      if (this.dpr > minimum + 0.01)
        this.dpr = Math.max(minimum, this.dpr - 0.15)
      else if (this.selection === 'Auto' && !low) {
        this.profile = order[order.indexOf(this.profile) - 1]
        this.dpr = Math.min(this.dpr, this.maximum)
      }
      this.pressure = 0
    } else if (this.headroom >= 4 && this.dpr < this.maximum - 0.01) {
      this.dpr = Math.min(this.maximum, this.dpr + 0.1)
      this.headroom = 0
    } else if (
      this.headroom >= 6 &&
      this.selection === 'Auto' &&
      this.profile !== 'Alto'
    ) {
      this.profile = order[order.indexOf(this.profile) + 1]
      this.nextRender = 0
      this.headroom = 0
    }
    return this.profile !== previous || this.dpr !== previousDpr
  }
}
