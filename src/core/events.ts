import type { DamageResult } from '../combat/damage/contracts'
import type { ShotTrace } from '../combat/hitDetection/contracts'
import type { ReloadResult } from '../combat/reload/ActiveReload'
import type { Vec3 } from '../shared/math'
interface WeaponEvent {
  weaponId: string
  time: number
}
interface ReloadEvent extends WeaponEvent {
  ammo: number
  progress: number
  remaining: number
  result: ReloadResult | null
}

export interface GameEvents {
  ENEMY_SOUND: {
    group: import('../enemies/roster').EnemyClass
    slot: number
    cue: 'warn' | 'strike' | 'pulse' | 'break' | 'expose' | 'ricochet'
    index: number
  }
  PLAYER_HURT: { hp: number; amount: number }
  WAVE_CLEARED: { wave: number; boss: boolean }
  RUN_ENDED: { seed: string; wave: number; kills: number; elapsed: number }
  WEAPON_FIRED: ShotTrace
  WEAPON_DRY_FIRE: WeaponEvent & { ammo: number }
  ADS_STARTED: WeaponEvent
  ADS_ENDED: WeaponEvent
  RELOAD_STARTED: ReloadEvent
  RELOAD_PERFECT: ReloadEvent
  RELOAD_GOOD: ReloadEvent
  RELOAD_FAILED: ReloadEvent
  RELOAD_COMPLETED: ReloadEvent
  HIT_CONFIRMED: DamageResult
  CRITICAL_HIT: DamageResult
  DAMAGE_APPLIED: DamageResult
  TARGET_ELIMINATED: DamageResult
  PLAYER_JUMPED: { kind: 'jump' | 'double' | 'hop'; speed: number }
  PLAYER_LANDED: { speed: number }
  PLAYER_DASHED: { charges: number }
  PLAYER_SLIDE_STARTED: { speed: number }
  PLAYER_SLIDE_ENDED: undefined
  PLAYER_WALL_JUMPED: { surface: string; normal: Vec3 }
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
