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
  cancel(a: Action) {
    this.held.delete(a)
    this.down.delete(a)
    this.up.delete(a)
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
export interface CombatInput {
  fire: boolean
  aim: boolean
  reload: boolean
}
export type PlayerInput = MovementInput & Partial<CombatInput>

export interface PlayerInputSource {
  start(): void
  stop(): void
  read(yaw: number): PlayerInput
  dispose(): void
}
export class InputManager implements PlayerInputSource {
  private actions = new ActionBuffer()
  private abort = new AbortController()
  private fallback = false
  private dragButton: number | null = null
  private dragDistance = 0
  private dragFire = false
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
        if (!this.active || (e.button !== 0 && e.button !== 2)) return
        const action = gameConfig.input.buttons[e.button]
        if (document.pointerLockElement === canvas) {
          this.actions.press(action)
        } else if (this.fallback) {
          if (this.dragButton === null) {
            this.dragButton = e.button
            this.dragDistance = 0
          }
          if (action === 'Aim') this.actions.press(action)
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
        if (this.dragButton === e.button) {
          this.dragButton = null
          if (
            this.active &&
            this.fallback &&
            action === 'Fire' &&
            this.dragFire &&
            this.dragDistance < 4 &&
            e.target === canvas
          )
            this.actions.press(action)
        } else if (
          this.active &&
          this.fallback &&
          this.dragButton === 2 &&
          this.dragFire &&
          action === 'Fire' &&
          e.target === canvas
        ) {
          // A left click while the right button is used to aim.
          this.actions.press(action)
        }
        if (action === 'Fire') this.dragFire = false
        this.actions.release(action)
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
        if (!this.active) return
        if (document.pointerLockElement === canvas) {
          this.fallback = false
          this.dragButton = null
          this.dragFire = false
          this.actions.cancel('Fire')
          this.actions.cancel('Aim')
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
    this.dragButton = null
    this.dragFire = false
    this.actions.clear()
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }
  read(yaw: number): PlayerInput {
    const { held, pressed } = this.actions.sample()
    const axis = unitXZ(
      Number(held.has('MoveRight')) - Number(held.has('MoveLeft')),
      Number(held.has('MoveBackward')) - Number(held.has('MoveForward')),
    )
    const combatReady =
      this.active &&
      (this.fallback || document.pointerLockElement === this.canvas)
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    return {
      x: axis.x * c + axis.z * s,
      z: -axis.x * s + axis.z * c,
      jump: pressed.has('Jump'),
      dash: pressed.has('Dash'),
      crouch: held.has('Crouch'),
      crouchPressed: pressed.has('Crouch'),
      fire: combatReady && pressed.has('Fire'),
      aim: combatReady && held.has('Aim'),
      reload: combatReady && pressed.has('Reload'),
    }
  }
  dispose() {
    this.stop()
    this.abort.abort()
  }
}
