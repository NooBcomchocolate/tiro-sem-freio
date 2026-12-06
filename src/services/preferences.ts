import { gameConfig, type Quality } from '../config/game'
import { clamp } from '../shared/math'
export interface Preferences {
  sensitivity: number
  fov: number
  effects: number
  volume: number
  quality: Quality
  debug: boolean
}
export const defaults: Preferences = {
  sensitivity: 1,
  fov: 90,
  effects: 0.7,
  volume: 0.55,
  quality: 'Média',
  debug: gameConfig.debug.enabled,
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
    field: 'sensitivity' | 'fov' | 'effects' | 'volume',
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
