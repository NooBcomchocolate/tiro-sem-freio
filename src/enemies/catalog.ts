export const archetypes = {
  rusher: {hp:100, cost:1, wave:1, speed:6.1, range:1.8, windup:.44, recovery:.85, damage:10, radius:.44, height:1.55, color:0xdc4937},
  leaper: {hp:150, cost:2, wave:3, speed:4.2, range:10, windup:.65, recovery:1.35, damage:17, radius:.43, height:1.95, color:0xf6ae31},
  shooter: {hp:100, cost:3, wave:5, speed:3.5, range:24, windup:.85, recovery:1.8, damage:13, radius:.48, height:1.8, color:0x369cdc},
  tank: {hp:600, cost:5, wave:7, speed:2.7, range:2.7, windup:.95, recovery:1.8, damage:30, radius:.8, height:2.6, color:0x8b929b},
  support: {hp:200, cost:4, wave:9, speed:4.1, range:10, windup:.65, recovery:1.8, damage:5, radius:.5, height:1.7, color:0xb07ce0}
}
export type Kind = keyof typeof archetypes
export const kinds = Object.keys(archetypes) as Kind[]
export type Rank = 'normal'|'elite'|'boss'
export interface Spawn {kind:Kind; rank:Rank}
export const hostileTuning = {
  eliteHealth:1.65, elitePower:1.25, bossHealth:2.4, bossPower:1.1,
  healthGrowth:.025, powerGrowth:.08, speedGrowth:.04, spawnWarning:.8,
  auraRadius:9, auraPower:1.3, auraDuration:2.5, armorFactor:.4, weakFactor:2.5,
  boltSpeed:11, boltLife:4, bossRange:26, bossFan:[-.29,0,.29], leapTime:.82, gravity:24,
  decisionInterval:.2, separation:1.4
}
