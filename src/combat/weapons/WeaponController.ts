import { combatConfig, type WeaponDefinition } from '../../config/combat'
import type { EventBus } from '../../core/events'
import { clamp } from '../../shared/math'
import {
  ActiveReload,
  timeTolerance,
  type ReloadResult,
} from '../reload/ActiveReload'
import {
  orderWeaponModifiers,
  type WeaponModifier,
} from '../modifiers/WeaponModifier'

export class WeaponController {
  private definition: WeaponDefinition
  private ammo: number
  private capacity: number
  private bonus = 1
  private readyAt = 0
  private reload: ActiveReload | null = null
  private lastReload: ReloadResult | null = null
  private aimedAt: number | null = null
  aimBlend = 0
  private previousBlend = 0
  modifiers: readonly WeaponModifier[]

  constructor(
    private base: WeaponDefinition,
    private events: EventBus,
    modifiers: readonly WeaponModifier[] = [],
  ) {
    this.modifiers = orderWeaponModifiers(modifiers)
    this.definition = this.tune()
    this.ammo = this.capacity = this.definition.capacity
  }

  setModifiers(modifiers: readonly WeaponModifier[]) {
    this.modifiers = orderWeaponModifiers(modifiers)
  }
  refund(amount: number) {
    this.ammo = Math.min(this.capacity, this.ammo + amount)
  }
  private tune() {
    if (this.modifiers.length === 0) return this.base
    return this.modifiers.reduce(
      (definition, modifier) => modifier.tune?.(definition) ?? definition,
      { ...this.base, reload: { ...this.base.reload } },
    )
  }

  reset() {
    this.definition = this.tune()
    this.ammo = this.capacity = this.definition.capacity
    this.bonus = 1
    this.readyAt = 0
    this.reload = null
    this.lastReload = null
    this.aimedAt = null
    this.previousBlend = this.aimBlend = 0
  }

  get aiming() {
    return this.aimedAt !== null
  }

  sampleAim(alpha: number) {
    return this.previousBlend + (this.aimBlend - this.previousBlend) * alpha
  }

  reloadProgress(now: number) {
    return this.reload?.progress(now)
  }

  read(now: number) {
    const reload = this.reload
    return {
      ammo: this.ammo,
      capacity: this.definition.capacity,
      reserve: this.definition.reserve,
      cooldown: Math.max(0, this.readyAt - now),
      interval: this.definition.interval,
      ads: this.aiming,
      aimBlend: this.aimBlend,
      bonus: this.bonus,
      lastReload: this.lastReload,
      reload: reload
        ? {
            progress: reload.progress(now),
            timeline: clamp((now - reload.started) / reload.duration, 0, 1),
            nominalShare: reload.tuning.duration / reload.duration,
            result: reload.result,
            good: reload.tuning.good,
            perfect: reload.tuning.perfect,
            remaining: Math.max(0, reload.end - now),
          }
        : null,
    }
  }

  setAim(on: boolean, now: number) {
    if (on === (this.aimedAt !== null)) return
    this.aimedAt = on ? now : null
    this.events.emit(on ? 'ADS_STARTED' : 'ADS_ENDED', {
      weaponId: this.definition.id,
      time: now,
    })
  }

  update(now: number, dt: number, aim: boolean, reload: boolean) {
    // Keep the running cycle's duration and windows until it completes.
    const definition = this.tune()
    if (definition.capacity !== this.capacity) {
      this.capacity = definition.capacity
      this.ammo = Math.min(this.ammo, this.capacity)
    }
    this.definition = definition
    this.setAim(aim, now)
    this.previousBlend = this.aimBlend
    this.aimBlend = clamp(
      this.aimBlend + (aim ? dt : -dt) / combatConfig.aim.transition,
      0,
      1,
    )
    if (this.reload?.complete(now)) this.completeReload(now)
    if (!reload) return
    if (!this.reload) {
      this.startReload(now)
      return
    }
    const result = this.reload.attempt(now)
    const event =
      result === 'perfect'
        ? 'RELOAD_PERFECT'
        : result === 'good'
          ? 'RELOAD_GOOD'
          : result === 'failed'
            ? 'RELOAD_FAILED'
            : null
    if (event) this.events.emit(event, this.reloadEvent(now))
    if (this.reload.complete(now)) this.completeReload(now)
  }

  private reloadEvent(time: number) {
    return {
      time,
      weaponId: this.definition.id,
      ammo: this.ammo,
      progress: this.reload?.progress(time) ?? 1,
      remaining: this.reload ? Math.max(0, this.reload.end - time) : 0,
      result: this.reload ? this.reload.result : this.lastReload,
    }
  }

  private startReload(now: number) {
    if (this.ammo >= this.definition.capacity) return
    this.reload = new ActiveReload(now, { ...this.definition.reload })
    this.events.emit('RELOAD_STARTED', this.reloadEvent(now))
  }

  private completeReload(now: number) {
    if (!this.reload) return
    this.lastReload = this.reload.result ?? 'normal'
    if (this.lastReload === 'perfect')
      this.bonus = this.reload.tuning.perfectDamage
    this.ammo = this.definition.capacity
    const report = {
      ...this.reloadEvent(now),
      remaining: 0,
      result: this.lastReload,
    }
    this.reload = null
    this.events.emit('RELOAD_COMPLETED', report)
  }

  fire(now: number) {
    if (this.reload) return null
    if (!this.ammo) {
      this.events.emit('WEAPON_DRY_FIRE', {
        time: now,
        weaponId: this.definition.id,
        ammo: this.ammo,
      })
      this.startReload(now)
      return null
    }
    if (now + timeTolerance < this.readyAt) return null
    this.ammo--
    this.readyAt = now + this.definition.interval
    const shot = {
      definition: this.definition,
      ammo: this.ammo,
      perfect: this.bonus,
      adsAge: this.aimedAt === null ? null : now - this.aimedAt,
    }
    this.bonus = 1
    return shot
  }
}
