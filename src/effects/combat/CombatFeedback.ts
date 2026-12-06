import { Vector3, type PerspectiveCamera } from 'three'
import { combatConfig } from '../../config/combat'
import type { EventBus } from '../../core/events'
import type { DamageResult } from '../../combat/damage/contracts'
import type { ReloadResult } from '../../combat/reload/ActiveReload'
import type { Trickshot } from '../../combat/ShotContext'
import type { Preferences } from '../../services/preferences'
import { radians } from '../../shared/math'

const config = combatConfig.feedback

export class CombatFeedback {
  private off: (() => void)[]
  private markerUntil = 0
  private shotUntil = 0
  private pulseUntil = 0
  private reloadUntil = 0
  private trickUntil = 0
  private marker: 'body' | 'critical' = 'body'
  private pulse: 'critical' | 'perfect' = 'critical'
  private reload: ReloadResult | null = null
  private tricks: readonly Trickshot[] = []
  private numbers: DamageResult[] = []
  private projection = new Vector3()
  private kick = 0
  private shake = 0
  private phase = 0
  private direction = 1

  constructor(events: EventBus) {
    this.off = [
      events.on('WEAPON_FIRED', ({ shot }) => {
        this.shotUntil = shot.ads ? 0 : shot.time + config.hitMarker * 0.6
        this.kick = 1
        this.direction = shot.id % 2 === 0 ? -1 : 1
        this.shake = 0.55
        this.tricks = shot.tricks
        this.trickUntil = shot.time + config.trickshot
      }),
      events.on('HIT_CONFIRMED', (hit) => {
        if (hit.context.time >= this.markerUntil || hit.critical) {
          this.marker = hit.critical ? 'critical' : 'body'
        }
        this.markerUntil = hit.context.time + config.hitMarker
      }),
      events.on('DAMAGE_APPLIED', (hit) => {
        if (this.numbers.length >= config.maxDamageNumbers) this.numbers.shift()
        this.numbers.push(hit)
      }),
      events.on('TARGET_ELIMINATED', (hit) => {
        if (!hit.critical) return
        this.shake = 1
        this.pulse = 'critical'
        this.pulseUntil = hit.context.time + config.pulse
      }),
      events.on('RELOAD_STARTED', () => {
        this.reloadUntil = 0
      }),
      events.on('RELOAD_FAILED', ({ time }) => {
        this.reload = 'failed'
        this.reloadUntil = time + config.reloadNotice
      }),
      events.on('RELOAD_COMPLETED', ({ time, result }) => {
        this.reload = result
        this.reloadUntil = time + config.reloadNotice
        if (result === 'perfect') {
          this.pulse = 'perfect'
          this.pulseUntil = time + config.pulse
        }
      }),
    ]
  }

  cameraRoll(dt: number, p: Preferences) {
    const decay = Math.exp(-config.cameraDecay * dt)
    this.kick *= decay
    this.shake *= decay
    this.phase += dt * 95
    return radians(
      this.kick * this.direction * config.kick * p.cameraKick +
        Math.sin(this.phase) * this.shake * config.shake * p.shake,
    )
  }

  read(now: number, camera: PerspectiveCamera, prefs: Preferences) {
    while (
      this.numbers.length &&
      now >= this.numbers[0].context.time + config.damageNumber
    )
      this.numbers.shift()
    const numbers = prefs.damageNumbers
      ? this.numbers.flatMap((hit, index) => {
          const { x, y, z } = hit.context.impact.position
          const age = (now - hit.context.time) / config.damageNumber
          const pos = this.projection.set(x, y, z).project(camera)
          if (
            pos.z < -1 ||
            pos.z > 1 ||
            Math.abs(pos.x) > 1 ||
            Math.abs(pos.y) > 1
          )
            return []
          return [
            {
              id: hit.context.source.effectId + '/' + hit.entityId,
              x: (1 + pos.x) * 50,
              y: (1 - pos.y) * 50 - 2 - age * 7 - index * 1.9,
              damage: Math.round(hit.finalDamage),
              opacity: Math.min(1, (1 - age) * 2.5),
              critical: hit.critical,
            },
          ]
        })
      : []
    return {
      marker: now < this.markerUntil ? this.marker : null,
      noScope: now < this.shotUntil,
      pulse: now < this.pulseUntil ? this.pulse : null,
      pulseOpacity:
        Math.max(0, (this.pulseUntil - now) / config.pulse) * prefs.combatPulse,
      reload: now < this.reloadUntil ? this.reload : null,
      tricks: now < this.trickUntil ? this.tricks : [],
      numbers,
    }
  }

  reset() {
    this.markerUntil =
      this.shotUntil =
      this.pulseUntil =
      this.trickUntil =
      this.reloadUntil =
        0
    this.numbers.length = 0
    this.kick = this.shake = this.phase = 0
  }

  dispose() {
    this.off.forEach((fn) => fn())
    this.reset()
  }
}
