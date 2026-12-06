import { isTouchPointer } from './TouchInput'

type LandscapeOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape') => Promise<void>
}

export class TouchViewport {
  private coarse = window.matchMedia('(pointer: coarse)')
  private anyCoarse = window.matchMedia('(any-pointer: coarse)')
  private fine = window.matchMedia('(pointer: fine)')
  private vertical = window.matchMedia('(orientation: portrait)')
  private observed = false
  private hadFullscreen = false
  private request = 0
  private pending = false
  private landscapeLocked = false

  constructor(private root: HTMLElement) {}

  get available() {
    return (
      this.observed ||
      this.coarse.matches ||
      this.anyCoarse.matches ||
      navigator.maxTouchPoints > 0
    )
  }
  get preferred() {
    return this.available && !this.fine.matches
  }
  get portrait() {
    return this.vertical.matches
  }

  bind(
    signal: AbortSignal,
    flags: () => void,
    orientation: (screenChanged: boolean) => void,
    onExit: () => void,
  ) {
    const sync = () => {
      flags()
      orientation(false)
    }
    this.root.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.observed && isTouchPointer(e.pointerType)) {
          this.observed = true
          flags()
        }
      },
      { signal, capture: true },
    )
    for (const query of [this.coarse, this.anyCoarse, this.fine])
      query.addEventListener('change', flags, { signal })
    this.vertical.addEventListener('change', sync, { signal })
    screen.orientation?.addEventListener(
      'change',
      () => {
        flags()
        orientation(true)
      },
      { signal },
    )
    window.addEventListener('resize', sync, { signal })
    document.addEventListener(
      'fullscreenchange',
      () => {
        const full = !!document.fullscreenElement
        if (this.hadFullscreen && !full) {
          this.releaseOrientation()
          onExit()
        }
        this.hadFullscreen = full
        sync()
      },
      { signal },
    )
  }

  async enter() {
    if (this.pending) return
    this.pending = true
    const request = ++this.request
    if (!document.fullscreenElement) {
      try {
        await this.root.requestFullscreen?.()
      } catch {
        /* A viewport continua disponível. */
      }
    }
    if (request !== this.request) return
    this.hadFullscreen ||= !!document.fullscreenElement
    try {
      const orientation: LandscapeOrientation | undefined = screen.orientation
      if (!this.landscapeLocked && orientation?.lock) {
        await orientation.lock('landscape')
        this.landscapeLocked = true
        if (request !== this.request && !this.pending) this.releaseOrientation()
      }
    } catch {
      /* A interface acompanha a rotação manual. */
    } finally {
      if (request === this.request) this.pending = false
    }
  }

  releaseOrientation() {
    this.request++
    this.pending = false
    if (this.landscapeLocked) {
      try {
        screen.orientation?.unlock?.()
      } catch {
        /* Pode ter sido liberada pelo navegador. */
      }
      this.landscapeLocked = false
    }
  }
}
