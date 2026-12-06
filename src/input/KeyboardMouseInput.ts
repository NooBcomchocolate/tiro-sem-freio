import { gameConfig, type Action } from '../config/game'
import type { ActionBuffer } from './ActionBuffer'

export class KeyboardMouseInput {
  private abort = new AbortController()
  private active = false
  private wantsLock = false
  private dragging = false
  private request = 0

  constructor(
    private canvas: HTMLCanvasElement,
    actions: ActionBuffer,
    look: (dx: number, dy: number) => void,
    pause: () => void,
    private notice: (text: string) => void,
  ) {
    const signal = this.abort.signal
    const keys: Partial<Record<string, Action>> = gameConfig.input.bindings
    window.addEventListener(
      'keydown',
      (e) => {
        const action = keys[e.code]
        if (!this.active || !action) return
        e.preventDefault()
        if (e.repeat) return
        if (action === 'Pause') pause()
        else actions.press(action, e.code)
      },
      { signal },
    )
    window.addEventListener(
      'keyup',
      (e) => {
        const action = keys[e.code]
        if (!this.active || !action) return
        e.preventDefault()
        actions.release(action, e.code)
      },
      { signal },
    )
    document.addEventListener(
      'mousemove',
      (e) => {
        if (
          this.active &&
          (document.pointerLockElement === canvas || this.dragging)
        )
          look(e.movementX, e.movementY)
      },
      { signal },
    )
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (this.active && e.pointerType === 'mouse') this.dragging = true
      },
      { signal },
    )
    const stopDrag = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') this.dragging = false
    }
    window.addEventListener('pointerup', stopDrag, { signal })
    window.addEventListener('pointercancel', stopDrag, { signal })
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (document.pointerLockElement === canvas) {
          if (this.active && this.wantsLock) this.notice('')
          else document.exitPointerLock()
        } else if (this.active && this.wantsLock) pause()
      },
      { signal },
    )
    document.addEventListener(
      'pointerlockerror',
      () => this.useDrag(this.request),
      { signal },
    )
  }

  private useDrag(request: number) {
    if (this.active && this.wantsLock && this.request === request)
      this.notice('Mouse livre · segure e arraste para olhar.')
  }

  start(lock: boolean) {
    this.active = true
    this.wantsLock = lock
    const request = ++this.request
    if (!lock || document.pointerLockElement === this.canvas) return
    try {
      if (!this.canvas.requestPointerLock) this.useDrag(request)
      else this.canvas.requestPointerLock()?.catch(() => this.useDrag(request))
    } catch {
      this.useDrag(request)
    }
  }

  freePointer() {
    this.request++
    this.wantsLock = false
    this.dragging = false
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  stop() {
    this.active = false
    this.freePointer()
  }

  dispose() {
    this.stop()
    this.abort.abort()
  }
}
