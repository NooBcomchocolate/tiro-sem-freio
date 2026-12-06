import { combatConfig } from '../config/combat'
import type { Vec3 } from '../shared/math'

export interface ShotMovement {
  speed: number
  airborne: boolean
  dash: boolean
  slide: boolean
  slam: boolean
  sinceWallJump: number
  sinceSlamBounce: number
}

export type Trickshot =
  | 'No-Scope'
  | 'Quick-Scope'
  | 'Airborne Shot'
  | 'Dash Shot'
  | 'Slide Shot'
  | 'Wall Jump Shot'
  | 'Slam Bounce Shot'
  | 'High-Speed Shot'

export interface ShotContext {
  readonly id: number
  readonly weaponId: string
  readonly time: number
  readonly ads: boolean
  readonly movement: Readonly<ShotMovement>
  readonly tricks: readonly Trickshot[]
  readonly kinetic: number
  readonly perfect: number
  readonly origin: Readonly<Vec3>
  readonly direction: Readonly<Vec3>
}

export function classifyShot(m: ShotMovement, adsAge: number | null) {
  const tricks: Trickshot[] = []
  const { recent, highSpeed } = combatConfig.trickshots
  if (adsAge === null) tricks.push('No-Scope')
  else if (adsAge <= combatConfig.aim.quickScope + 1e-9)
    tricks.push('Quick-Scope')
  if (m.airborne) tricks.push('Airborne Shot')
  if (m.dash) tricks.push('Dash Shot')
  if (m.slide) tricks.push('Slide Shot')
  if (m.airborne && m.sinceWallJump <= recent) tricks.push('Wall Jump Shot')
  if (m.airborne && m.sinceSlamBounce <= recent) tricks.push('Slam Bounce Shot')
  if (m.speed >= highSpeed) tricks.push('High-Speed Shot')
  return tricks
}
