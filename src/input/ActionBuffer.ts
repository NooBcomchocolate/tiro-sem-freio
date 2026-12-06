import type { Action } from '../config/game'

type Source = string | number
export interface ActionFrame {
  held: ReadonlySet<Action>
  pressed: ReadonlySet<Action>
  released: ReadonlySet<Action>
}

export class ActionBuffer {
  readonly held = new Set<Action>()
  private owners = new Map<Action, Set<Source>>()
  private pending = new Map<Action, Set<Source>>()
  private pressed = new Set<Action>()
  private released = new Set<Action>()
  private previousUp = new Set<Action>()

  press(action: Action, source: Source = action) {
    let group = this.owners.get(action)
    if (!group) this.owners.set(action, (group = new Set()))
    if (group.has(source)) return
    group.add(source)
    this.held.add(action)
    let presses = this.pending.get(action)
    if (!presses) this.pending.set(action, (presses = new Set()))
    presses.add(source)
  }

  release(action: Action, source: Source = action) {
    const group = this.owners.get(action)
    if (!group?.delete(source) || group.size) return
    this.owners.delete(action)
    this.held.delete(action)
    this.released.add(action)
  }

  cancel(action: Action, source: Source) {
    const presses = this.pending.get(action)
    if (presses?.delete(source) && !presses.size) this.pending.delete(action)
    this.release(action, source)
  }

  sample(): ActionFrame {
    this.pressed.clear()
    for (const action of this.pending.keys()) this.pressed.add(action)
    this.pending.clear()
    const released = this.released
    this.released = this.previousUp
    this.released.clear()
    this.previousUp = released
    return { held: this.held, pressed: this.pressed, released }
  }

  clear() {
    this.held.clear()
    this.owners.clear()
    this.pending.clear()
    this.pressed.clear()
    this.released.clear()
    this.previousUp.clear()
  }
}
