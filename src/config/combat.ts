export interface ReloadTuning {
  duration: number
  good: readonly [number, number]
  perfect: readonly [number, number]
  failureFraction: number
  perfectDamage: number
}

export interface WeaponDefinition {
  readonly id: string
  readonly reserve: 'infinite'
  damage: number
  capacity: number
  interval: number
  range: number
  critical: number
  penetration: number
  retention: number
  reload: ReloadTuning
}

const sniper: WeaponDefinition = {
  id: 'sniper',
  reserve: 'infinite',
  damage: 100,
  capacity: 5,
  interval: 0.65,
  range: 150,
  critical: 3,
  penetration: 2,
  retention: 0.7,
  reload: {
    duration: 1.8,
    good: [0.55, 0.9],
    perfect: [0.65, 0.8],
    failureFraction: 0.4,
    perfectDamage: 1.3,
  },
}

export const combatConfig = {
  sniper,
  kinetic: { threshold: 10, span: 25, maxBonus: 1 },
  aim: {
    transition: 0.14,
    quickScope: 0.3,
    zoom: 0.44,
    assistRadius: 0.1,
    assistAngle: 0.75,
  },
  trickshots: { recent: 0.45, highSpeed: 20 },
  damage: { maxSecondaryDepth: 2 },
  targets: { respawn: 3, flash: 0.12, weakPoint: 4 },
  feedback: {
    hitstop: 0.04,
    kick: 1.1,
    shake: 0.55,
    cameraDecay: 19,
    muzzle: 0.055,
    tracer: 0.11,
    impact: 0.28,
    fragments: 0.57,
    fragmentGravity: 14,
    maxTracers: 6,
    maxParticles: 144,
    maxVoices: 12,
    hitMarker: 0.22,
    pulse: 0.24,
    trickshot: 1.05,
    damageNumber: 0.6,
    maxDamageNumbers: 5,
    reloadNotice: 0.85,
  },
}

export const copySniper = (): WeaponDefinition => ({
  ...sniper,
  reload: { ...sniper.reload },
})
