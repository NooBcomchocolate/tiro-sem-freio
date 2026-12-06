import type { Page } from '@playwright/test'

export const framesPerSecond = 30

export function installArenaClock(page: Page) {
  return page.addInitScript((fps) => {
    let time = 100
    let sequence = 0
    let callbacks = new Map<number, FrameRequestCallback>()
    window.requestAnimationFrame = (fn) => {
      callbacks.set(++sequence, fn)
      return sequence
    }
    window.cancelAnimationFrame = (id) => {
      callbacks.delete(id)
    }
    Object.assign(window, {
      advanceArena(frames: number) {
        for (let frame = 0; frame < frames; frame++) {
          const pending = callbacks
          callbacks = new Map()
          time += 1000 / fps
          pending.forEach((fn) => fn(time))
        }
      },
    })
  }, framesPerSecond)
}

export const advance = (page: Page, frames: number) =>
  page.evaluate((n) => Reflect.get(window, 'advanceArena')(n), frames)
