import {
  archetypes,
  type EnemyDefinition,
  type Spawn,
} from '../enemies/catalog'
import { Random } from '../run/Random'

import { waveTuning } from './tuning'
export { waveTuning } from './tuning'
function eventsFor(roster: Record<string, EnemyDefinition>) {
  return Object.entries(roster).flatMap(([favored, def]) =>
    def.event ? [{ name: def.event, favored }] : [],
  )
}
export const waveEvents = eventsFor(archetypes)
export class WaveDirector {
  spawned = 0
  wave = 0
  budget = 0
  event = ''
  private queue: Spawn[] = []
  private cursor = 0
  private live = new Set<string>()
  private timer = 0
  constructor(
    private random: Random,
    private tuning = waveTuning,
    private roster = archetypes,
  ) {}
  get pending() {
    return this.queue.length - this.cursor
  }
  get alive() {
    return this.live.size
  }
  get complete() {
    return this.wave > 0 && !this.pending && !this.alive
  }
  next() {
    if (this.wave && !this.complete) return false
    const t = this.tuning
    this.spawned = 0
    this.wave++
    let remaining = (this.budget = t.initial + (this.wave - 1) * t.increment)
    const available = Object.keys(this.roster).filter(
      (k) =>
        this.roster[k].wave <= this.wave &&
        Number.isSafeInteger(this.roster[k].cost) &&
        this.roster[k].cost > 0,
    )
    const special =
      this.random.next() < t.eventChance
        ? this.random.pick(
            eventsFor(this.roster).filter((e) => available.includes(e.favored)),
          )
        : undefined
    this.event = special?.name ?? ''
    this.queue = []
    this.cursor = 0
    this.timer = 0
    const encounters = available.filter((k) => this.roster[k].group === 'heroi')
    const bossIndex = Math.floor(this.wave / t.bossEvery) - 1
    const boss = encounters.length
      ? encounters[Math.max(0, bossIndex) % encounters.length]
      : available.find((k) => this.roster[k].boss)
    const normal = available.filter((k) => this.roster[k].group !== 'heroi')
    const elites = normal.filter(
      (k) => this.roster[k].cost + t.eliteExtra <= remaining,
    )
    if (boss && remaining >= t.bossCost && this.wave % t.bossEvery === 0) {
      this.queue.push({ kind: boss, rank: 'boss' })
      remaining -= t.bossCost
    } else if (elites.length && this.wave % t.eliteEvery === 0) {
      const kind = this.random.pick(elites)
      this.queue.push({ kind, rank: 'elite' })
      remaining -= this.roster[kind].cost + t.eliteExtra
    }
    for (const debut of normal.filter(
      (k) => this.roster[k].wave === this.wave,
    )) {
      if (
        remaining < this.roster[debut].cost ||
        this.queue.some((spawn) => spawn.kind === debut)
      )
        continue
      this.queue.push({ kind: debut, rank: 'normal' })
      remaining -= this.roster[debut].cost
    }
    while (remaining > 0) {
      const options = normal.filter((k) => this.roster[k].cost <= remaining)
      if (!options.length) break
      const weights = options.map((k) =>
        k === special?.favored ? t.eventWeight : 1,
      )
      let roll = this.random.next() * weights.reduce((a, b) => a + b, 0)
      const kind =
        options[options.findIndex((_, i) => (roll -= weights[i]) < 0)]
      this.queue.push({ kind, rank: 'normal' })
      remaining -= this.roster[kind].cost
    }
    return true
  }
  step(dt: number, spawn: (spec: Spawn) => string | undefined | null) {
    this.timer -= dt
    if (!this.pending || this.timer > 0) return
    const id = spawn(this.queue[this.cursor])
    if (id === null) this.cursor++
    if (id) {
      this.spawned++
      this.live.add(id)
      this.cursor++
    }
    this.timer = this.tuning.spawnInterval
  }
  eliminated(id: string) {
    return this.live.delete(id)
  }
}
