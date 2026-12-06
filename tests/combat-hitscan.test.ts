import { describe, expect, it } from 'vitest'
import type { DamageResult } from '../src/combat/damage/contracts'
import { solarYard } from '../src/world/arenas/solarYard'
import { trainingTarget } from '../src/world/targets/definitions'
import { vec } from '../src/shared/math'
import { block, fixture } from './fixture'

const drill = (z: number, id: string, x = 0, health = 600) =>
  trainingTarget(id, vec(x, 0, z), { health, respawn: null })

describe('hitscan Rapier', () => {
  it('ordena impactos, mantém a perda de 30% e encerra a trilha no segundo alvo', () => {
    const f = fixture({
      targets: [drill(-10, 'far'), drill(-6, 'second'), drill(-3, 'first')],
    })
    const hits: DamageResult[] = []
    f.events.on('HIT_CONFIRMED', (hit) => hits.push(hit))
    f.step({ fire: true })
    expect(hits.map((h) => h.entityId)).toEqual(['first', 'second'])
    expect(hits.map((h) => h.applied)).toEqual([100, 70])
    expect(hits[0].context.shot).toBe(hits[1].context.shot)
    expect(f.s.combat.lastTrace?.end).toEqual(hits[1].context.impact.position)
    expect(f.s.targets.entities.get('far')?.health).toBe(600)
  })

  it('bloqueia penetração após o primeiro alvo quando há uma parede sólida', () => {
    const f = fixture(
      { targets: [drill(-6, 'hidden'), drill(-2, 'visible')] },
      [block('wall', 0, 2, -4, 5, 4, 0.4)],
    )
    f.step({ fire: true }, { assist: true })
    expect(f.s.combat.lastDamage.map((hit) => hit.entityId)).toEqual([
      'visible',
    ])
    expect(f.s.combat.lastTrace?.surface?.position.z).toBeCloseTo(-3.8)
    expect(f.s.targets.entities.get('hidden')?.health).toBe(600)
  })

  it('respeita parede rente à câmera e não usa o cano como origem', () => {
    const f = fixture({ targets: [drill(-6, 'hidden')] }, [
      block('wall', 0, 1.5, -0.58, 4, 3, 0.12),
    ])
    f.step({ fire: true }, { assist: true })
    expect(f.s.combat.lastTrace?.surface?.position.z).toBeCloseTo(-0.52)
    expect(f.s.combat.lastDamage).toEqual([])
  })

  it('identifica cabeça pelo pitch e ponto vulnerável à frente do corpo', () => {
    const armored = solarYard.targets!.find(({ id }) => id === 'armored')!
    const f = fixture({
      targets: [{ ...armored, at: vec(0, 0, -6), respawn: null }],
    })
    f.step({ fire: true }, { pitch: Math.atan2(1.94 - 1.64, 6) })
    expect(f.s.combat.lastDamage).toMatchObject([
      { region: { kind: 'head' }, finalDamage: 300 },
    ])
    f.run(39)
    f.step({ fire: true }, { pitch: Math.atan2(1.19 - 1.64, 5.7) })
    expect(f.s.combat.lastDamage).toMatchObject([
      {
        region: { kind: 'weak', id: 'core' },
        finalDamage: 400,
        applied: 300,
        eliminated: true,
      },
    ])
  })

  it('deduplica regiões perfeitamente sobrepostas e respeita a prioridade vulnerável', () => {
    const target = drill(-6, 'stacked')
    const shape = { offset: vec(0, 1.4, 0), size: vec(1, 1, 1) }
    const f = fixture({
      targets: [
        {
          ...target,
          regions: [
            { ...shape, region: { kind: 'body' } },
            { ...shape, region: { kind: 'weak', id: 'plate', multiplier: 2 } },
          ],
        },
      ],
    })
    f.step({ fire: true })
    expect(f.s.combat.lastDamage).toMatchObject([{ finalDamage: 200 }])
    expect(f.s.targets.entities.get('stacked')?.health).toBe(400)
  })

  it('corrige um quase acerto dentro da tolerância só quando a opção está ativa', () => {
    const f = fixture({ targets: [drill(-12, 'near', 0.48)] })
    f.step({ fire: true })
    expect(f.s.combat.lastDamage).toHaveLength(0)
    f.run(39)
    f.step({ fire: true }, { assist: true })
    expect(f.s.combat.lastTrace?.assisted).toBe(true)
    expect(f.s.combat.lastDamage.map(({ entityId }) => entityId)).toEqual([
      'near',
    ])
  })

  it('ignora candidatos fora da tolerância ou ocultos', () => {
    const f = fixture(
      { targets: [drill(-12, 'hidden', 0.48), drill(-4, 'outside', 0.59)] },
      [block('shield', 0.2, 1.4, -10, 0.36, 2.8, 0.5)],
    )
    f.step({ fire: true }, { assist: true })
    expect(f.s.combat.lastDamage).toHaveLength(0)
    expect(f.s.combat.lastTrace?.assisted).toBe(false)
  })

  it('permite atravessar alvos com o jogador e rearma uma nova vida após o respawn', () => {
    const f = fixture({
      targets: [
        trainingTarget('respawn', vec(0, 0, -3), { respawn: 0.2 }),
        drill(-7, 'walkthrough'),
      ],
    })
    const lives: number[] = []
    f.events.on('TARGET_ELIMINATED', (hit) => lives.push(hit.life))
    f.step({ fire: true })
    const firstLife = f.s.targets.entities.get('respawn')!.life
    expect(f.s.targets.entities.get('respawn')?.health).toBe(0)
    f.run(39)
    expect(f.s.targets.entities.get('respawn')?.health).toBe(100)
    f.step({ fire: true })
    expect(lives).toEqual([firstLife, firstLife + 1])
    f.run(100, { z: -1 })
    expect(f.s.physics.feet.z).toBeLessThan(-10)
  })

  it('desloca o collider móvel no passo fixo junto com sua região de impacto', () => {
    const f = fixture({
      targets: [
        {
          ...drill(-10, 'mobile'),
          movement: { offset: vec(3, 0, 0), period: 4 },
        },
      ],
    })
    f.run(59)
    f.step({ fire: true }, { yaw: -Math.atan2(3, 10) })
    expect(f.s.targets.entities.get('mobile')?.position.x).toBeCloseTo(3)
    expect(f.s.combat.lastDamage.map(({ entityId }) => entityId)).toEqual([
      'mobile',
    ])
  })
})
