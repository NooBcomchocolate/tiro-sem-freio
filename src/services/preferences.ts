import { gameConfig, type Quality } from '../config/game'
import { clamp } from '../shared/math'
export interface Preferences {
  sensitivity: number
  fov: number
  effects: number
  volume: number
  quality: Quality
  debug: boolean
  adsSensitivity: number
  aimAssist: boolean
  cameraKick: number
  shake: number
  combatPulse: number
  hitstop: boolean
  damageNumbers: boolean
  debugRays: boolean
  debugHitboxes: boolean
  debugWeakPoints: boolean
  debugPenetration: boolean
}
export const defaults: Preferences = {
  sensitivity: 1,
  fov: 90,
  effects: 0.7,
  volume: 0.55,
  quality: 'Média',
  debug: gameConfig.debug.enabled,
  adsSensitivity: 0.5,
  aimAssist: true,
  cameraKick: 0.65,
  shake: 0.45,
  combatPulse: 0.65,
  hitstop: true,
  damageNumbers: true,
  debugRays: false,
  debugHitboxes: false,
  debugWeakPoints: false,
  debugPenetration: false,
}
const key = 'tsf.preferences.v1'
export function parsePreferences(raw: string | null): Preferences {
  let data: Partial<Preferences> = {}
  try {
    const obj = JSON.parse(raw ?? '{}')
    if (obj && typeof obj === 'object') data = obj
  } catch {
    /* A damaged record uses defaults. */
  }
  const number = (
    field:
      | 'sensitivity'
      | 'fov'
      | 'effects'
      | 'volume'
      | 'adsSensitivity'
      | 'cameraKick'
      | 'shake'
      | 'combatPulse',
    min: number,
    max: number,
  ) => {
    const v = data[field]
    return typeof v === 'number' && Number.isFinite(v)
      ? clamp(v, min, max)
      : defaults[field]
  }
  return {
    sensitivity: number('sensitivity', 0.2, 3),
    fov: number('fov', 65, 115),
    effects: number('effects', 0, 1),
    volume: number('volume', 0, 1),
    quality:
      data.quality && Object.hasOwn(gameConfig.render.profiles, data.quality)
        ? data.quality
        : defaults.quality,
    debug: data.debug === true,
    adsSensitivity: number('adsSensitivity', 0.15, 1.5),
    aimAssist: data.aimAssist !== false,
    cameraKick: number('cameraKick', 0, 1),
    shake: number('shake', 0, 1),
    combatPulse: number('combatPulse', 0, 1),
    hitstop: data.hitstop !== false,
    damageNumbers: data.damageNumbers !== false,
    debugRays: data.debugRays === true,
    debugHitboxes: data.debugHitboxes === true,
    debugWeakPoints: data.debugWeakPoints === true,
    debugPenetration: data.debugPenetration === true,
  }
}
export function readPreferences() {
  try {
    return parsePreferences(localStorage.getItem(key))
  } catch {
    return { ...defaults }
  }
}
export function savePreferences(p: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(p))
  } catch {
    /* Private storage can be unavailable. */
  }
}
