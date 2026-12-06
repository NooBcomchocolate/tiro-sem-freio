import { controlIds, type ControlId } from '../input/touchControls'
import { clamp } from '../shared/math'

export interface ControlPosition {
  x: number
  y: number
  scale: number
}
export type TouchLayout = Record<ControlId, ControlPosition>
export type MobileProfile = 'Baixo' | 'Equilibrado' | 'Alto'
export interface MobilePreferences {
  horizontal: number
  vertical: number
  opacity: number
  buttonSize: number
  joystick: 'fixed' | 'floating'
  deadzone: number
  handedness: 'right' | 'left'
  haptics: boolean
  quality: 'Auto' | MobileProfile
  maxDpr: number
  layout: TouchLayout
}

export const mobileStorageKey = 'tsf.mobile'
export const mobileDefaults: MobilePreferences = {
  horizontal: 1,
  vertical: 0.85,
  opacity: 0.78,
  buttonSize: 48,
  joystick: 'fixed',
  deadzone: 0.12,
  handedness: 'right',
  haptics: false,
  quality: 'Auto',
  maxDpr: 1.5,
  layout: {
    joystick: { x: 0.135, y: 0.77, scale: 1 },
    jump: { x: 0.86, y: 0.75, scale: 1 },
    dash: { x: 0.27, y: 0.68, scale: 1 },
    crouch: { x: 0.27, y: 0.87, scale: 1 },
    fire: { x: 0.93, y: 0.55, scale: 1.1 },
    aim: { x: 0.74, y: 0.72, scale: 1 },
    reload: { x: 0.91, y: 0.92, scale: 1 },
  },
}

function record(data: unknown): Record<string, unknown> {
  return data && typeof data === 'object'
    ? (data as Record<string, unknown>)
    : {}
}
function bounded(data: unknown, fallback: number, min: number, max: number) {
  return typeof data === 'number' && Number.isFinite(data)
    ? clamp(data, min, max)
    : fallback
}
export function validateMobilePreferences(data: unknown): MobilePreferences {
  const p = record(data),
    defaults = mobileDefaults
  const layout = Object.fromEntries(
    controlIds.map((id) => {
      const base = defaults.layout[id],
        value = record(record(p.layout)[id])
      return [
        id,
        {
          x: bounded(value.x, base.x, 0, 1),
          y: bounded(value.y, base.y, 0, 1),
          scale: bounded(value.scale, base.scale, 0.75, 1.5),
        },
      ]
    }),
  ) as TouchLayout
  return {
    horizontal: bounded(p.horizontal, defaults.horizontal, 0.2, 3),
    vertical: bounded(p.vertical, defaults.vertical, 0.2, 3),
    opacity: bounded(p.opacity, defaults.opacity, 0.25, 1),
    buttonSize: bounded(p.buttonSize, defaults.buttonSize, 44, 72),
    joystick: p.joystick === 'floating' ? 'floating' : 'fixed',
    deadzone: bounded(p.deadzone, defaults.deadzone, 0, 0.35),
    handedness: p.handedness === 'left' ? 'left' : 'right',
    haptics: p.haptics === true,
    quality:
      p.quality === 'Baixo' ||
      p.quality === 'Equilibrado' ||
      p.quality === 'Alto'
        ? p.quality
        : 'Auto',
    maxDpr: bounded(p.maxDpr, defaults.maxDpr, 0.75, 2),
    layout,
  }
}
export function parseMobilePreferences(raw: string | null) {
  try {
    const data = record(JSON.parse(raw ?? 'null'))
    return validateMobilePreferences(
      data.version === 1 ? data.preferences : null,
    )
  } catch {
    return validateMobilePreferences(null)
  }
}
export function readMobilePreferences() {
  try {
    return parseMobilePreferences(localStorage.getItem(mobileStorageKey))
  } catch {
    return parseMobilePreferences(null)
  }
}
export function saveMobilePreferences(preferences: MobilePreferences) {
  try {
    localStorage.setItem(
      mobileStorageKey,
      JSON.stringify({ version: 1, preferences }),
    )
  } catch {
    /* O jogo também funciona com armazenamento desabilitado. */
  }
}
