export const hostileTuning = {
  eliteHealth: 1.65,
  elitePower: 1.25,
  bossHealth: 2.4,
  bossPower: 1.1,
  healthGrowth: 0.025,
  powerGrowth: 0.08,
  speedGrowth: 0.04,
  growthInterval: 5,
  spawnWarning: 0.8,
  directRange: 4,
  fallLimit: 35,
  floorProbe: 32,
  stuckRatio: 0.25,
  stuckDecay: 0.5,
  stuckDelay: 0.4,
  detourDuration: 0.8,
  decisionOffset: 0.007,
  spawnClearance: 2,
  gravity: 24,
  decisionInterval: 0.2,
  separation: 1.4,
}

export const rankScale = (rank: string) =>
  rank === 'boss' ? 1.4 : rank === 'elite' ? 1.13 : 1
