import { archetypes, kinds, type Kind, type Spawn } from '../enemies/catalog'
import { Random } from '../run/Random'

export const waveTuning = {
  initial: 10,
  increment: 5,
  eliteEvery: 5,
  eliteExtra: 2,
  bossEvery: 10,
  bossCost: 12,
  eventChance: 0.35,
  eventWeight: 4,
  spawnInterval: 0.56,
  prepare: 1.25,
  spawnDistance: 10,
}
export const waveEvents: { name: string; favored: Kind }[] = [
  { name: 'Invasão de Rushers', favored: 'rusher' },
  { name: 'Incursão de Leapers', favored: 'leaper' },
  { name: 'Cerco de Shooters', favored: 'shooter' },
  { name: 'Formação blindada', favored: 'tank' },
  { name: 'Rede de Supports', favored: 'support' },
]
export class WaveDirector {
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
    this.wave++
    let remaining = (this.budget = t.initial + (this.wave - 1) * t.increment)
    const available = kinds.filter((k) => archetypes[k].wave <= this.wave)
    const special =
      this.random.next() < t.eventChance
        ? this.random.pick(
            waveEvents.filter((e) => available.includes(e.favored)),
          )
        : undefined
    this.event = special?.name ?? ''
    this.queue = []
    this.cursor = 0
    this.timer = 0
    if (this.wave % t.bossEvery === 0) {
      this.queue.push({ kind: 'tank', rank: 'boss' })
      remaining -= t.bossCost
    } else if (this.wave % t.eliteEvery === 0) {
      const kind = this.random.pick(available)
      this.queue.push({ kind, rank: 'elite' })
      remaining -= archetypes[kind].cost + t.eliteExtra
    }
    // Guarantee the debut when budget permits.
    const debut = available.find((k) => archetypes[k].wave === this.wave)
    if (debut && remaining >= archetypes[debut].cost) {
      this.queue.push({ kind: debut, rank: 'normal' })
      remaining -= archetypes[debut].cost
    }
    while (remaining > 0) {
      const options = available.filter((k) => archetypes[k].cost <= remaining)
      const weights = options.map((k) =>
        k === special?.favored ? t.eventWeight : 1,
      )
      let roll = this.random.next() * weights.reduce((a, b) => a + b, 0)
      const kind =
        options[options.findIndex((_, i) => (roll -= weights[i]) < 0)]
      this.queue.push({ kind, rank: 'normal' })
      remaining -= archetypes[kind].cost
    }
    return true
  }
  step(dt: number, spawn: (spec: Spawn) => string | undefined) {
    this.timer -= dt
    if (!this.pending || this.timer > 0) return
    const id = spawn(this.queue[this.cursor])
    if (id) {
      this.live.add(id)
      this.cursor++
    }
    this.timer = this.tuning.spawnInterval
  }
  eliminated(id: string) {
    return this.live.delete(id)
  }
}
