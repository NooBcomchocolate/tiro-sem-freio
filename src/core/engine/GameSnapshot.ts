import type { WeaponController } from '../../combat/weapons/WeaponController'
import type { CombatFeedback } from '../../effects/combat/CombatFeedback'
import { readPreferences, type Preferences } from '../../services/preferences'
import {
  readMobilePreferences,
  type MobilePreferences,
} from '../../services/mobilePreferences'
import type { GameState } from '../state'

export interface DebugData {
  fps: number
  frame: number
  physics: number
  position: string
  velocity: string
  vertical: number
  grounded: boolean
  mode: string
  cooldowns: string
  objects: number
  base: number
  gravity: number
  direction: string
  renderProfile: string
  combat: readonly string[]
}
export interface CombatSnapshot {
  weapon: ReturnType<WeaponController['read']>
  feedback: ReturnType<CombatFeedback['read']>
  kinetic: number
}
export interface Snapshot {
  arenaName: string
  run: ReturnType<
    import('../../run/SurvivalRun').SurvivalRun['snapshot']
  > | null
  state: GameState
  prefs: Preferences
  mobilePrefs: MobilePreferences
  touchAvailable: boolean
  mobile: boolean
  portrait: boolean
  restoring: boolean
  dashProgress: readonly number[]
  dashReady: boolean
  sliding: boolean
  speed: number
  charges: number
  totalCharges: number
  jumps: number
  ability: string
  notice: string
  debug: DebugData | null
  combat: CombatSnapshot | null
}
export const initialSnapshot: Snapshot = {
  arenaName: '',
  state: 'INITIALIZING',
  run: null,
  prefs: readPreferences(),
  mobilePrefs: readMobilePreferences(),
  touchAvailable: false,
  mobile: false,
  portrait: false,
  restoring: false,
  dashProgress: [],
  dashReady: true,
  sliding: false,
  speed: 0,
  charges: 2,
  totalCharges: 2,
  jumps: 1,
  ability: '',
  notice: '',
  debug: null,
  combat: null,
}
