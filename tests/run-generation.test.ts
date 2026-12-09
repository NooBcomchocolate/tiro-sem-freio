import { describe, it, expect } from 'vitest'
import { Random } from '../src/run/Random'
import {
  WaveDirector,
  waveTuning as t,
  waveEvents,
} from '../src/waves/WaveDirector'
import { archetypes, kinds, type Spawn } from '../src/enemies/catalog'
import { Build } from '../src/roguelike/Build'
import { cards, cardIds } from '../src/roguelike/catalog'
import { Health } from '../src/survival/Health'

function waves(seed: string) {
  const d = new WaveDirector(new Random(seed, 'ondas')),
    result = []
  for (let wave = 1; wave <= 50; wave++) {
    expect(d.next()).toBe(true)
    const composition: Spawn[] = []
    let cost = 0
    d.step(1, () => undefined)
    expect(d.complete).toBe(false)
    while (d.pending)
      d.step(1, (spec) => {
        const def = archetypes[spec.kind]
        expect(def.wave).toBeLessThanOrEqual(wave)
        cost +=
          spec.rank === 'boss'
            ? t.bossCost
            : def.cost + (spec.rank === 'elite' ? t.eliteExtra : 0)
        composition.push(spec)
        return String(composition.length)
      })
    expect(cost).toBe(d.budget)
    expect(d.complete).toBe(false)
    expect(composition.some((e) => e.rank === 'boss')).toBe(wave % 10 === 0)
    expect(composition.some((e) => e.rank !== 'normal')).toBe(wave % 5 === 0)
    expect(d.next()).toBe(false)
    composition.forEach((_, i) => {
      expect(d.eliminated(String(i + 1))).toBe(true)
      expect(d.eliminated(String(i + 1))).toBe(false)
    })
    expect(d.complete).toBe(true)
    if (d.event)
      expect(
        archetypes[waveEvents.find((e) => e.name === d.event)!.favored].wave,
      ).toBeLessThanOrEqual(wave)
    result.push([d.event, composition])
  }
  return result
}
describe('geração', () => {
  it('reproduz composição, orçamento exato e eventos durante 50 ondas', () => {
    const first = waves('solar')
    expect(waves('solar')).toEqual(first)
    expect(waves('outra')).not.toEqual(first)
    const generated = first.flatMap(([, composition]) => composition as Spawn[])
    expect(new Set(generated.map((e) => e.kind))).toEqual(new Set(kinds))
    expect(
      generated.filter((e) => e.rank === 'boss').map((e) => e.kind),
    ).toEqual([
      'heroi_trinca',
      'heroi_marechal',
      'heroi_rebatedor',
      'heroi_ampulheta',
      'heroi_regente',
    ])
  })
  it('oferece cartas únicas e pondera raridade antes da quantidade de cartas', () => {
    const b = new Build(),
      random = new Random('teste', 'cartas'),
      counts = { Comum: 0, Rara: 0, Épica: 0, Lendária: 0 }
    for (let i = 0; i < 6000; i++) {
      const offer = b.offer(random, 1, false)
      expect(new Set(offer).size).toBe(3)
      const first = offer[0]
      if (first in cards) counts[cards[first as keyof typeof cards].rarity]++
    }
    for (const [i, r] of Object.values(counts).entries())
      expect(r / 6000).toBeCloseTo([0.5, 0.3, 0.15, 0.05][i], 1)
  })
  it('aplica limites individuais e garante escolha até o esgotamento', () => {
    const b = new Build(),
      rng = new Random('boss', 'cartas')
    for (const id of cardIds) {
      for (let lv = 0; lv < cards[id].max; lv++)
        expect(b.acquire(id)).toBe(true)
      expect(b.acquire(id)).toBe(false)
      expect(b.offer(rng, 10, true)).not.toContain(id)
    }
    expect(b.offer(rng, 80, true)).toEqual(['heal', 'refill', 'dash'])
    const fresh = new Build()
    for (let i = 0; i < 100; i++) {
      const id = fresh.offer(rng, 10, true)[0] as keyof typeof cards
      expect(['Épica', 'Lendária']).toContain(cards[id].rarity)
    }
  })
  it('mantém sorteios de cartas independentes dos spawns e do render', () => {
    const rng = new Random('teste', 'cartas'),
      other = new Random('teste', 'cartas'),
      spawns = new Random('teste', 'spawns'),
      b = new Build()
    for (let wave = 1; wave <= 100; wave++) {
      spawns.next()
      expect(b.offer(rng, wave, false)).toEqual(b.offer(other, wave, false))
    }
  })
})
describe('sobrevivência', () => {
  it('distingue eliminação comum e headshot, limita cura e consome Segunda Chance uma vez', () => {
    const b = new Build(),
      h = new Health(b)
    expect(h.hp).toBe(100)
    h.damage(50, false)
    h.kill(false)
    expect(h.hp).toBe(53)
    h.kill(true)
    expect(h.hp).toBe(58)
    b.acquire('vampire')
    h.kill(false)
    expect(h.hp).toBe(63)
    b.acquire('armor')
    h.damage(10, false)
    expect(h.hp).toBe(54)
    b.acquire('shield')
    h.damage(60, true)
    expect(h.hp).toBe(54)
    h.damage(10, true, true)
    expect(h.hp).toBe(45)
    b.acquire('vitality')
    h.heal(1000)
    expect(h.hp).toBe(125)
    b.acquire('revive')
    h.damage(1000, false)
    expect(h.hp).toBe(45)
    expect(b.acquire('revive')).toBe(false)
    h.damage(1000, false)
    h.heal(100)
    expect(h.hp).toBe(0)
  })
})
