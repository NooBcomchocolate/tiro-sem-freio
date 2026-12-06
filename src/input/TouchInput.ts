import type { Action } from '../config/game'
import type { MobilePreferences } from '../services/mobilePreferences'
import { clamp } from '../shared/math'
import type { ActionBuffer } from './ActionBuffer'
import { touchBinding } from './touchControls'

interface Point {
  x: number
  y: number
}
interface Stick {
  origin: Point
  radius: number
}
type Role =
  | { kind: 'move'; stick: Stick }
  | { kind: 'look' }
  | { kind: 'action'; action: Action; look?: boolean }

interface Pointer {
  role: Role
  point: Point
  target?: HTMLElement
  graphics?: HTMLElement
}

export function stickAxis(
  x: number,
  y: number,
  radius: number,
  deadzone: number,
) {
  const distance = Math.hypot(x, y)
  if (distance <= radius * deadzone || distance === 0) return { x: 0, z: 0 }
  const factor =
    clamp((distance / radius - deadzone) / (1 - deadzone), 0, 1) / distance
  return { x: x * factor, z: y * factor }
}

export const isTouchPointer = (type: string) =>
  type === 'touch' || type === 'pen'

export class TouchInput {
  readonly axis = { x: 0, z: 0 }
  private pointers = new Map<number, Pointer>()
  private mover: number | null = null
  private viewer: number | null = null

  constructor(
    private actions: ActionBuffer,
    private prefs: () => MobilePreferences,
    private look: (x: number, y: number) => void,
  ) {}

  bind(
    root: HTMLElement,
    canvas: HTMLCanvasElement,
    enable: () => boolean,
    signal: AbortSignal,
  ) {
    root.addEventListener(
      'pointerdown',
      (e) => {
        if (!isTouchPointer(e.pointerType) || e.button !== 0) return
        const target =
          e.target instanceof Element
            ? e.target.closest<HTMLElement>('[data-touch]')
            : null
        if ((!target && e.target !== canvas) || !enable()) return
        const prefs = this.prefs()
        const point = { x: e.clientX, y: e.clientY }
        const id = target?.dataset.touch
        const binding = touchBinding(id)
        let role: Role
        let graphics = target ?? undefined
        let floatingOrigin: Point | undefined
        if (id === 'joystick' || id === 'floating') {
          graphics =
            root.querySelector<HTMLElement>('[data-touch="joystick"]') ??
            undefined
          if (!graphics) return
          const box = graphics.getBoundingClientRect()
          const center = {
            x: box.left + box.width / 2,
            y: box.top + box.height / 2,
          }
          const floating = prefs.joystick === 'floating'
          if (floating) {
            const area = graphics.parentElement!.getBoundingClientRect()
            const half = area.left + area.width / 2
            const left = prefs.handedness === 'left' ? half : area.left
            const right = prefs.handedness === 'left' ? area.right : half
            floatingOrigin = {
              x:
                clamp(point.x, left + box.width / 2, right - box.width / 2) -
                center.x,
              y:
                clamp(
                  point.y,
                  area.top + 56 + box.height / 2,
                  area.bottom - box.height / 2,
                ) - center.y,
            }
          }
          role = {
            kind: 'move',
            stick: {
              origin: floating ? { ...point } : center,
              radius: box.width * 0.36,
            },
          }
        } else if (binding) {
          role = {
            kind: 'action',
            action: binding.action,
            look: binding.lookWhileHeld,
          }
        } else if (!target) {
          const area = canvas.getBoundingClientRect()
          const left = point.x < area.left + area.width / 2
          if (left !== (prefs.handedness === 'left')) return
          role = { kind: 'look' }
        } else return

        const capture = target ?? canvas
        e.preventDefault()
        if (!this.begin(e.pointerId, role, point, capture, graphics)) return
        try {
          capture.setPointerCapture(e.pointerId)
        } catch {
          // Os listeners de janela também encerram o gesto sem captura.
        }
        if (graphics && floatingOrigin) {
          graphics.style.setProperty('--float-x', `${floatingOrigin.x}px`)
          graphics.style.setProperty('--float-y', `${floatingOrigin.y}px`)
        }
        if (role.kind === 'action' && prefs.haptics) {
          try {
            navigator.vibrate?.(9)
          } catch {
            /* Feedback opcional. */
          }
        }
      },
      { signal },
    )
    window.addEventListener(
      'pointermove',
      (e) => this.move(e.pointerId, e.clientX, e.clientY),
      { signal },
    )
    window.addEventListener('pointerup', (e) => this.end(e.pointerId), {
      signal,
    })
    window.addEventListener(
      'pointercancel',
      (e) => this.end(e.pointerId, true),
      { signal },
    )
    window.addEventListener(
      'lostpointercapture',
      (e) => this.end(e.pointerId, true),
      { signal, capture: true },
    )
  }

  begin(
    id: number,
    role: Role,
    point: Point,
    target?: HTMLElement,
    graphics?: HTMLElement,
  ) {
    if (this.pointers.has(id)) return false
    if (role.kind === 'move' && this.mover !== null) return false
    if (role.kind === 'look' && this.viewer !== null) return false
    if (
      graphics &&
      [...this.pointers.values()].some((p) => p.graphics === graphics)
    )
      return false
    const pointer = { role, point, target, graphics }
    this.pointers.set(id, pointer)
    if (graphics) graphics.dataset.pressed = 'true'
    if (role.kind === 'move') {
      this.mover = id
      this.move(id, point.x, point.y)
    } else if (role.kind === 'look') this.viewer = id
    else this.actions.press(role.action, id)
    return true
  }

  move(id: number, x: number, y: number) {
    const pointer = this.pointers.get(id)
    if (!pointer) return
    const { role, point, graphics } = pointer
    if (role.kind === 'move') {
      const dx = x - role.stick.origin.x,
        dy = y - role.stick.origin.y
      const radius = role.stick.radius
      Object.assign(this.axis, stickAxis(dx, dy, radius, this.prefs().deadzone))
      const scale = radius / Math.max(radius, Math.hypot(dx, dy))
      graphics?.style.setProperty('--stick-x', `${dx * scale}px`)
      graphics?.style.setProperty('--stick-y', `${dy * scale}px`)
    } else if (role.kind === 'look' || role.look) {
      // Um único dono da câmera evita somar o arraste de dois dedos.
      if (role.kind === 'look' || this.viewer === null)
        this.look(x - point.x, y - point.y)
    }
    point.x = x
    point.y = y
  }

  end(id: number, cancelled = false) {
    const pointer = this.pointers.get(id)
    if (!pointer) return
    this.pointers.delete(id)
    const { role, target, graphics } = pointer
    if (role.kind === 'move') {
      this.mover = null
      this.axis.x = this.axis.z = 0
      for (const name of ['--stick-x', '--stick-y', '--float-x', '--float-y'])
        graphics?.style.removeProperty(name)
    } else if (role.kind === 'look') this.viewer = null
    else if (cancelled) this.actions.cancel(role.action, id)
    else this.actions.release(role.action, id)
    if (graphics) delete graphics.dataset.pressed
    if (target?.hasPointerCapture(id)) {
      try {
        target.releasePointerCapture(id)
      } catch {
        /* O navegador já encerrou o toque. */
      }
    }
  }

  clear() {
    for (const id of this.pointers.keys()) this.end(id, true)
  }
}
