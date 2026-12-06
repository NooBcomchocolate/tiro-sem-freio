import type { MobilePreferences } from '../services/mobilePreferences'
import { ActionBuffer } from './ActionBuffer'
import { KeyboardMouseInput } from './KeyboardMouseInput'
import { TouchInput } from './TouchInput'

export { ActionBuffer } from './ActionBuffer'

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
export type InputFrame = MovementInput & CombatInput
export interface PlayerInputSource {
  start(useTouch?: boolean): void
  stop(): void
  read(yaw: number): InputFrame
  dispose(): void
}
export class InputManager implements PlayerInputSource {
  private actions = new ActionBuffer()
  private abort = new AbortController()
  private keyboard: KeyboardMouseInput
  private touch: TouchInput
  private active = false
  constructor(
    root: HTMLElement,
    canvas: HTMLCanvasElement,
    mouseLook: (x: number, y: number) => void,
    touchLook: (x: number, y: number) => void,
    prefs: () => MobilePreferences,
    acceptTouch: () => boolean,
    pause: () => void,
    notice: (s: string) => void,
  ) {
    this.keyboard = new KeyboardMouseInput(
      canvas,
      this.actions,
      mouseLook,
      pause,
      notice,
    )
    this.touch = new TouchInput(this.actions, prefs, touchLook)
    this.touch.bind(
      root,
      canvas,
      () => this.active && acceptTouch(),
      this.abort.signal,
    )
  }
  start(useTouch = false) {
    this.actions.clear()
    this.active = true
    this.keyboard.start(!useTouch)
  }
  useTouch() {
    this.keyboard.freePointer()
  }
  clearTouch() {
    this.touch.clear()
  }
  stop() {
    this.active = false
    this.keyboard.stop()
    this.touch.clear()
    this.actions.clear()
  }
  read(yaw: number): InputFrame {
    const actions = this.actions.sample()
    const { held, pressed } = actions
    const keyX = Number(held.has('MoveRight')) - Number(held.has('MoveLeft'))
    const keyZ =
      Number(held.has('MoveBackward')) - Number(held.has('MoveForward'))
    const axis = keyX || keyZ ? { x: keyX, z: keyZ } : this.touch.axis
    const length = Math.max(1, Math.hypot(axis.x, axis.z))
    const x = axis.x / length,
      z = axis.z / length
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    return {
      x: x * c + z * s,
      z: -x * s + z * c,
      jump: pressed.has('Jump'),
      dash: pressed.has('Dash'),
      crouch: held.has('Crouch'),
      crouchPressed: pressed.has('Crouch'),
      fire: pressed.has('Fire'),
      aim: held.has('Aim'),
      reload: pressed.has('Reload'),
    }
  }
  dispose() {
    this.stop()
    this.keyboard.dispose()
    this.abort.abort()
  }
}
