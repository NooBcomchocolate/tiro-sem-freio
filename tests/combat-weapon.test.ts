import { describe, expect, it } from 'vitest'
import { copySniper } from '../src/config/combat'
import { EventBus } from '../src/core/events'
import { ActiveReload } from '../src/combat/reload/ActiveReload'
import { WeaponController } from '../src/combat/weapons/WeaponController'

const setup = () => {
  const definition = copySniper()
  const events = new EventBus()
  const weapon = new WeaponController(definition, events)
  const update = (time: number, reload = false, aim = false, dt = 1 / 60) =>
    weapon.update(time, dt, aim, reload)
  return { definition, weapon, events, update }
}

describe('sniper', () => {
  it('gasta uma bala por disparo válido e aceita exatamente o limite de cadência', () => {
    const { weapon } = setup()
    expect(weapon.fire(0)?.ammo).toBe(4)
    expect(weapon.fire(0)).toBeNull()
    expect(weapon.fire(0.6499)).toBeNull()
    expect(weapon.fire(0.65)?.ammo).toBe(3)
  })

  it('aciona recarga na tentativa sem munição e mantém reserva infinita', () => {
    const { weapon, events, update } = setup()
    let dry = 0
    events.on('WEAPON_DRY_FIRE', ({ ammo }) => {
      expect(ammo).toBe(0)
      dry++
    })
    for (let cycle = 0; cycle < 4; cycle++) {
      const start = cycle * 6
      for (let i = 0; i < 5; i++)
        expect(weapon.fire(start + i * 0.65)?.ammo).toBe(4 - i)
      expect(weapon.fire(start + 2.7)).toBeNull()
      expect(weapon.fire(start + 3)).toBeNull()
      update(start + 4.51)
      expect(weapon.read(start + 4.51)).toMatchObject({
        ammo: 5,
        reserve: 'infinite',
        lastReload: 'normal',
      })
    }
    expect(dry).toBe(4)
  })

  it('respeita o carregador cheio e limpa cadência, ADS e bônus no reinício', () => {
    const { weapon, update } = setup()
    update(0, true)
    expect(weapon.read(0).reload).toBeNull()
    weapon.fire(0.2)
    update(0.3, true, true)
    update(1.6, true, true)
    expect(weapon.read(1.6).bonus).toBe(1.3)
    weapon.reset()
    expect(weapon.read(0)).toMatchObject({
      ammo: 5,
      cooldown: 0,
      ads: false,
      aimBlend: 0,
      bonus: 1,
      reload: null,
      lastReload: null,
    })
    expect(weapon.fire(0)?.ammo).toBe(4)
  })

  it('aplica ajustes da arma em ordem crescente de prioridade e mantém a dos empates', () => {
    const weapon = new WeaponController(copySniper(), new EventBus(), [
      {
        id: 'multiply',
        priority: 9,
        tune: (d) => ({ ...d, damage: d.damage * 2 }),
      },
      {
        id: 'add',
        priority: 2,
        tune: (d) => ({ ...d, damage: d.damage + 10, capacity: 7 }),
      },
      { id: 'tie', priority: 2, tune: (d) => ({ ...d, damage: d.damage / 2 }) },
    ])
    expect(weapon.fire(0)).toMatchObject({
      ammo: 6,
      definition: { damage: 110 },
    })
  })
})

describe('recarga ativa', () => {
  it.each([
    [0.5499, 'failed'],
    [0.55, 'good'],
    [0.6499, 'good'],
    [0.65, 'perfect'],
    [0.8, 'perfect'],
    [0.8001, 'good'],
    [0.9, 'good'],
    [0.9001, 'failed'],
  ] as const)('classifica %s do progresso como %s', (progress, result) => {
    const settings = copySniper().reload
    const cycle = new ActiveReload(2, settings)
    expect(cycle.attempt(2 + settings.duration * progress)).toBe(result)
    expect(cycle.attempt(2 + settings.duration * 0.7)).toBeNull()
  })

  it('conclui normalmente no tempo previsto e o disparo durante a recarga é ignorado', () => {
    const { weapon, update } = setup()
    weapon.fire(0)
    update(0.1, true)
    update(1.89)
    expect(weapon.fire(1.89)).toBeNull()
    expect(weapon.read(1.89).ammo).toBe(4)
    update(1.9)
    expect(weapon.read(1.9)).toMatchObject({
      ammo: 5,
      lastReload: 'normal',
      reload: null,
    })
  })

  it('consome o bônus no próximo disparo válido', () => {
    const { weapon, update } = setup()
    weapon.fire(0)
    update(0.4, true)
    update(1.64, true)
    expect(weapon.read(1.64)).toMatchObject({
      bonus: 1.3,
      lastReload: 'perfect',
      ammo: 5,
    })
    expect(weapon.fire(1.7)?.perfect).toBe(1.3)
    expect(weapon.fire(1.8)).toBeNull()
    expect(weapon.fire(2.35)?.perfect).toBe(1)
  })

  it('substitui o bônus pendente de uma segunda recarga perfeita', () => {
    const { definition, weapon, update } = setup()
    weapon.fire(0)
    update(0.4, true)
    update(1.64, true)
    expect(weapon.read(1.64).bonus).toBe(1.3)
    definition.capacity = 6
    update(1.7, true)
    expect(weapon.read(1.7)).toMatchObject({
      lastReload: 'perfect',
      reload: { result: null },
    })
    update(2.96, true)
    expect(weapon.read(2.96)).toMatchObject({ ammo: 6, bonus: 1.3 })
  })

  it('encerra recarga boa imediatamente, sem bônus', () => {
    const { weapon, events, update } = setup()
    const log: string[] = []
    events.on('RELOAD_GOOD', ({ result }) => log.push(String(result)))
    events.on('RELOAD_COMPLETED', ({ result }) => log.push(String(result)))
    weapon.fire(0)
    update(0.1, true)
    update(1.1, true)
    expect(log).toEqual(['good', 'good'])
    expect(weapon.fire(1.1)?.perfect).toBe(1)
  })

  it('estende a recarga falha de 1,8 s para 2,52 s e ignora novas tentativas', () => {
    const { weapon, events, update } = setup()
    let count = 0
    events.on('RELOAD_FAILED', () => count++)
    weapon.fire(0)
    update(0.1, true)
    update(0.2, true)
    update(1.4, true)
    update(1.9)
    const nominal = weapon.read(1.9).reload!
    expect(nominal.remaining).toBeCloseTo(0.72)
    expect(nominal.timeline).toBeCloseTo(1 / 1.4)
    update(2.619)
    expect(weapon.read(2.619).reload?.result).toBe('failed')
    update(2.62)
    expect(weapon.read(2.62)).toMatchObject({
      lastReload: 'failed',
      reload: null,
      ammo: 5,
      bonus: 1,
    })
    expect(count).toBe(1)
  })

  it('usa a duração efetiva capturada no início com um modificador de arma', () => {
    const events = new EventBus()
    let duration = 3
    const weapon = new WeaponController(copySniper(), events, [
      {
        id: 'reload-duration',
        priority: 0,
        tune: (definition) => ({
          ...definition,
          reload: { ...definition.reload, duration },
        }),
      },
    ])
    weapon.fire(0)
    weapon.update(1, 1 / 60, false, true)
    duration = 2
    weapon.update(1.2, 1 / 60, false, true)
    expect(weapon.read(4).reload?.remaining).toBeCloseTo(1.2)
    weapon.update(5.2, 1 / 60, false, false)
    expect(weapon.read(5.2).lastReload).toBe('failed')
  })

  it('só avança quando o relógio da simulação volta a ser atualizado', () => {
    const { weapon, update } = setup()
    weapon.fire(0)
    update(0.1, true)
    update(0.8)
    const paused = weapon.read(0.8)
    expect(weapon.read(0.8)).toEqual(paused)
    update(1.27, true)
    expect(weapon.read(1.27).lastReload).toBe('perfect')
  })
})
