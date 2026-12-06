import type { Vec3 } from '../shared/math'
export interface GameEvents {
  PLAYER_JUMPED: { kind: 'jump' | 'double' | 'hop' | 'bounce'; speed: number }
  PLAYER_LANDED: { speed: number }
  PLAYER_DASHED: { charges: number }
  PLAYER_SLIDE_STARTED: { speed: number }
  PLAYER_SLIDE_ENDED: undefined
  PLAYER_WALL_JUMPED: { surface: string; normal: Vec3 }
  PLAYER_GROUND_SLAMMED: { position: Vec3; normal: Vec3; impactSpeed: number }
  JUMP_PAD_ACTIVATED: { id: string }
  PLAYER_RESPAWNED: { position: Vec3 }
  GAME_PAUSED: undefined
  GAME_RESUMED: undefined
}
export class EventBus<E extends object = GameEvents> {
  private listeners = new Map<keyof E, Set<(payload: never) => void>>()
  on<K extends keyof E>(key: K, handler: (payload: E[K]) => void) {
    let group = this.listeners.get(key)
    if (!group) {
      group = new Set()
      this.listeners.set(key, group)
    }
    group.add(handler)
    return () => {
      group.delete(handler)
    }
  }
  emit<K extends keyof E>(key: K, payload: E[K]) {
    this.listeners.get(key)?.forEach((fn) => fn(payload as never))
  }
  clear() {
    this.listeners.clear()
  }
}
