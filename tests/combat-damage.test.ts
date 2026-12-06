import { describe, expect, it } from 'vitest'
import {
  DamageAction,
  DamageResolver,
  kineticBonus,
} from '../src/combat/damage/DamageResolver'
import type { DamageRequest } from '../src/combat/damage/contracts'
import { EventBus } from '../src/core/events'
import { vec } from '../src/shared/math'

const setup = () => {
  const events = new EventBus()
  const resolver = new DamageResolver(events)
  const action = new DamageAction('shot-1', 'player', 'test')
  const request: DamageRequest = {
    context: {
      time: 10,
      source: action.root,
      impact: {
        position: vec(),
        direction: vec(0, 0, -1),
        normal: vec(0, 0, 1),
      },
      penetrationIndex: 0,
    },
    target: { id: 'target', health: 1500, life: 0 },
    region: { kind: 'body' },
    base: 100,
    headshot: 3,
  }
  return { events, action, request, resolver }
}

describe('pipeline de dano', () => {
  it.each([
    [0, 100],
    [10, 100],
    [15, 120],
    [20, 140],
    [25, 160],
    [30, 180],
    [35, 200],
    [120, 200],
  ])('calcula dano corporal a %s m/s', (speed, damage) => {
    const { resolver, action, request } = setup()
    expect(
      resolver.apply(action, { ...request, kinetic: kineticBonus(speed) })
        ?.finalDamage,
    ).toBeCloseTo(damage)
  })
  it('calcula cabeça e ponto vulnerável independentemente', () => {
    const { resolver, action, request } = setup()
    expect(
      resolver.apply(action, { ...request, region: { kind: 'head' } }),
    ).toMatchObject({
      finalDamage: 300,
      critical: true,
    })
    const target = { ...request.target, id: 'weak' }
    expect(
      resolver.apply(action, {
        ...request,
        target,
        region: { kind: 'weak', id: 'core', multiplier: 4 },
      }),
    ).toMatchObject({
      finalDamage: 400,
      critical: true,
    })
  })
  it('compõe ofensiva, cinético, recarga, região, penetração e defesa sem arredondar', () => {
    const { resolver, action, request } = setup()
    const value = resolver.apply(action, {
      ...request,
      context: { ...request.context, penetrationIndex: 1 },
      target: {
        ...request.target,
        defense: [{ id: 'armor', priority: 0, apply: (n) => n - 13 }],
      },
      offense: [
        { id: 'mult', priority: 10, apply: (n) => n * 1.29 },
        { id: 'add', priority: 3, apply: (n) => n + 10 },
      ],
      kinetic: 0.4,
      perfect: 1.3,
      retention: 0.7,
      region: { kind: 'head' },
    })!
    expect(value.factors.base).toBeCloseTo(141.9)
    expect(value.factors.kinetic).toBe(1.4)
    expect(value.finalDamage).toBeCloseTo(
      110 * 1.29 * 1.4 * 1.3 * 3 * 0.7 - 13,
      9,
    )
  })
  it('emite uma eliminação por vida, mesmo com pedidos duplicados ou reentrantes', () => {
    const { resolver, action, request, events } = setup()
    request.target.health = 90
    let eliminations = 0
    events.on('DAMAGE_APPLIED', () =>
      expect(resolver.apply(action, request)).toBeNull(),
    )
    events.on('TARGET_ELIMINATED', ({ applied, finalDamage, life }) => {
      expect(applied).toBe(90)
      expect(finalDamage).toBe(100)
      expect(life).toBe(0)
      eliminations++
    })
    expect(resolver.apply(action, request)?.eliminated).toBe(true)
    expect(
      resolver.apply(new DamageAction('shot-2', 'player', 'test'), request),
    ).toBeNull()
    expect(eliminations).toBe(1)
  })
  it('distingue efeitos secundários e limita a profundidade de cada ramo', () => {
    const { resolver, action, request } = setup()
    const area = action.secondary(action.root, 'area')!
    const chain = action.secondary(area, 'chain')!
    expect(chain).toMatchObject({
      depth: 2,
      parentEffectId: area.effectId,
      actorId: 'player',
    })
    expect(action.secondary(chain, 'loop')).toBeNull()
    expect(action.secondary({ ...chain }, 'foreign')).toBeNull()
    const secondary = {
      ...request,
      context: { ...request.context, source: area },
    }
    expect(resolver.apply(action, request)?.applied).toBe(100)
    expect(resolver.apply(action, secondary)?.applied).toBe(100)
    expect(resolver.apply(action, secondary)).toBeNull()
  })
})
