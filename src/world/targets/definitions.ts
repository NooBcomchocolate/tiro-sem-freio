import { combatConfig } from '../../config/combat'
import { vec, type Vec3 } from '../../shared/math'
import type { HitRegion } from '../../combat/damage/contracts'

export interface TargetRegion {
  region: HitRegion
  offset: Vec3
  size: Vec3
}

export interface TargetDefinition {
  id: string
  at: Vec3
  health: number
  regions: readonly TargetRegion[]
  respawn: number | null
  movement?: { offset: Vec3; period: number }
}

const standardRegions: readonly TargetRegion[] = [
  {
    region: { kind: 'body' },
    offset: vec(0, 0.96, 0),
    size: vec(0.88, 1.44, 0.52),
  },
  {
    region: { kind: 'head' },
    offset: vec(0, 1.94, 0),
    size: vec(0.5, 0.52, 0.48),
  },
]
const resistantRegions: readonly TargetRegion[] = [
  ...standardRegions,
  {
    region: {
      kind: 'weak',
      id: 'core',
      multiplier: combatConfig.targets.weakPoint,
    },
    offset: vec(0, 1.19, 0.29),
    size: vec(0.3, 0.34, 0.13),
  },
]

export function trainingTarget(
  id: string,
  at: Vec3,
  options: Partial<Omit<TargetDefinition, 'id' | 'at'>> = {},
): TargetDefinition {
  return {
    id,
    at,
    health: 100,
    respawn: combatConfig.targets.respawn,
    regions: standardRegions,
    ...options,
  }
}

export const solarTargets: readonly TargetDefinition[] = [
  trainingTarget('standard', vec(-5, 0, 13)),
  trainingTarget('armored', vec(6.3, 0, 1.5), {
    health: 600,
    regions: resistantRegions,
  }),
  trainingTarget('mobile', vec(7.5, 0, -13), {
    movement: { offset: vec(3, 0, 0), period: 4.8 },
  }),
  trainingTarget('lane-a', vec(0, 0, 7)),
  trainingTarget('lane-b', vec(0, 0, -1)),
  trainingTarget('lane-c', vec(0, 0, -11)),
  trainingTarget('upper-stage', vec(6, 3.2, -21)),
  trainingTarget('upper-west', vec(-21, 3, -11)),
]
