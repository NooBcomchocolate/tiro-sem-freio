import { gameConfig, type Action } from '../config/game'
import { unitXZ } from '../shared/math'
export class ActionBuffer {
  held = new Set<Action>()
  private down = new Set<Action>()
  private up = new Set<Action>()
  private previousDown = new Set<Action>()
  private previousUp = new Set<Action>()
  press(a: Action) {
    if (!this.held.has(a)) this.down.add(a)
    this.held.add(a)
  }
  release(a: Action) {
    if (this.held.delete(a)) this.up.add(a)
  }
  sample() {
    const pressed = this.down,
      released = this.up
    this.down = this.previousDown
    this.up = this.previousUp
    this.down.clear()
    this.up.clear()
    this.previousDown = pressed
    this.previousUp = released
    return { held: this.held, pressed, released }
  }
  clear() {
    this.held.clear()
    this.down.clear()
    this.up.clear()
  }
}
export interface MovementInput {
  x: number
  z: number
  jump: boolean
  dash: boolean
  crouch: boolean
  crouchPressed: boolean
}
export interface PlayerInputSource {
  start(): void
  stop(): void
  read(yaw: number): MovementInput
  dispose(): void
}
export class InputManager implements PlayerInputSource {
  private actions = new ActionBuffer()
  private abort = new AbortController()
  private fallback = false
  private dragging = false
  active = false
  constructor(
    private canvas: HTMLCanvasElement,
    look: (x: number, y: number) => void,
    private pause: () => void,
    private notice: (s: string) => void,
  ) {
    const signal = this.abort.signal
    const keys: Partial<Record<string, Action>> = gameConfig.input.bindings
    window.addEventListener(
      'keydown',
      (e) => {
        const a = keys[e.code]
        if (!this.active || !a) return
        e.preventDefault()
        if (e.repeat) return
        if (a === 'Pause') {
          this.pause()
          return
        }
        this.actions.press(a)
      },
      { signal },
    )
    window.addEventListener(
      'keyup',
      (e) => {
        const a = keys[e.code]
        if (this.active && a) {
          e.preventDefault()
          this.actions.release(a)
        }
      },
      { signal },
    )
    document.addEventListener(
      'mousemove',
      (e) => {
        if (
          this.active &&
          (document.pointerLockElement === canvas ||
            (this.fallback && this.dragging))
        )
          look(e.movementX, e.movementY)
      },
      { signal },
    )
    canvas.addEventListener(
      'mousedown',
      () => {
        this.dragging = true
      },
      { signal },
    )
    window.addEventListener(
      'mouseup',
      () => {
        this.dragging = false
      },
      { signal },
    )
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!this.active) return
        if (document.pointerLockElement === canvas) {
          this.fallback = false
          this.notice('')
        } else this.pause()
      },
      { signal },
    )
    document.addEventListener('pointerlockerror', () => this.useDrag(), {
      signal,
    })
    window.addEventListener(
      'blur',
      () => {
        this.actions.clear()
        if (this.active) this.pause()
      },
      { signal },
    )
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden && this.active) this.pause()
      },
      { signal },
    )
  }
  private useDrag() {
    if (this.active) {
      this.fallback = true
      this.notice('Mouse livre · segure e arraste para olhar.')
    }
  }
  start() {
    this.actions.clear()
    this.active = true
    this.fallback = false
    if (document.pointerLockElement === this.canvas) return
    try {
      if (!this.canvas.requestPointerLock) {
        this.useDrag()
        return
      }
      this.canvas.requestPointerLock()?.catch(() => this.useDrag())
    } catch {
      this.useDrag()
    }
  }
  stop() {
    this.active = false
    this.dragging = false
    this.actions.clear()
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }
  read(yaw: number): MovementInput {
    const { held, pressed } = this.actions.sample()
    const axis = unitXZ(
      Number(held.has('MoveRight')) - Number(held.has('MoveLeft')),
      Number(held.has('MoveBackward')) - Number(held.has('MoveForward')),
    )
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    return {
      x: axis.x * c + axis.z * s,
      z: -axis.x * s + axis.z * c,
      jump: pressed.has('Jump'),
      dash: pressed.has('Dash'),
      crouch: held.has('Crouch'),
      crouchPressed: pressed.has('Crouch'),
    }
  }
  dispose() {
    this.stop()
    this.abort.abort()
  }
}
