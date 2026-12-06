import { gameConfig, type Action } from '../config/game'
import type { ActionBuffer } from './ActionBuffer'

export class KeyboardMouseInput {
  private abort = new AbortController()
  private active = false
  private wantsLock = false
  private fallback = false
  private dragButton: number | null = null
  private dragDistance = 0
  private dragFire = false
  private request = 0

  constructor(
    private canvas: HTMLCanvasElement,
    private actions: ActionBuffer,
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
        if (action === 'Reload' && !this.combatReady) return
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
        if (!this.active) return
        if (document.pointerLockElement === canvas) {
          look(e.movementX, e.movementY)
        } else if (this.fallback && this.dragButton !== null) {
          this.dragDistance += Math.abs(e.movementX) + Math.abs(e.movementY)
          look(e.movementX, e.movementY)
        }
      },
      { signal },
    )
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.combatReady || (e.button !== 0 && e.button !== 2)) return
        const action = gameConfig.input.buttons[e.button]
        if (document.pointerLockElement === canvas) {
          actions.press(action, 'mouse')
        } else {
          if (this.dragButton === null) {
            this.dragButton = e.button
            this.dragDistance = 0
          }
          if (action === 'Aim') actions.press(action, 'mouse')
          else this.dragFire = true
        }
        e.preventDefault()
      },
      { signal },
    )
    window.addEventListener(
      'mouseup',
      (e) => {
        if (e.button !== 0 && e.button !== 2) return
        const action = gameConfig.input.buttons[e.button]
        if (this.fallback && action === 'Fire') {
          if (
            this.dragFire &&
            e.target === canvas &&
            (this.dragButton === 2 || this.dragDistance < 4)
          )
            actions.press(action, 'mouse')
          this.dragFire = false
        }
        if (e.button === this.dragButton) this.dragButton = null
        actions.release(action, 'mouse')
      },
      { signal },
    )
    window.addEventListener(
      'pointercancel',
      (e) => {
        if (e.pointerType === 'mouse') this.clearMouse()
      },
      { signal },
    )
    canvas.addEventListener(
      'contextmenu',
      (e) => {
        if (this.active) e.preventDefault()
      },
      { signal },
    )
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (document.pointerLockElement === canvas) {
          if (this.active && this.wantsLock) {
            this.fallback = false
            this.clearMouse()
            this.notice('')
          } else document.exitPointerLock()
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

  private get combatReady() {
    return (
      this.active &&
      (this.fallback || document.pointerLockElement === this.canvas)
    )
  }

  private clearMouse() {
    this.dragButton = null
    this.dragFire = false
    this.actions.cancel('Fire', 'mouse')
    this.actions.cancel('Aim', 'mouse')
  }

  private useDrag(request: number) {
    if (this.active && this.wantsLock && this.request === request) {
      this.fallback = true
      this.notice('Mouse livre · segure e arraste para olhar.')
    }
  }

  start(lock: boolean) {
    this.active = true
    this.wantsLock = lock
    this.fallback = !lock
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
    this.fallback = this.active
    this.clearMouse()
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
