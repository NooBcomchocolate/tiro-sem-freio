import { describe, expect, it } from 'vitest'
import { FixedClock } from '../src/core/fixedClock'
import { classifyShot } from '../src/combat/ShotContext'
import type { GameEvents } from '../src/core/events'
import { vec, horizontal } from '../src/shared/math'
import { block, fixture, dt } from './fixture'

describe('movimentação e combate no mesmo passo', () => {
  it('Dash → No-Scope com ADS disponível no dash e classes independentes', () => {
    const f = fixture()
    f.step({ dash: true, fire: true, z: -1 })
    const shot = f.s.combat.lastTrace!.shot
    expect(shot.tricks).toEqual(['No-Scope', 'Dash Shot', 'High-Speed Shot'])
    expect(shot.movement.speed).toBeCloseTo(25, 3)
    f.step({ aim: true })
    expect(f.s.player.dash.active).toBeGreaterThan(0)
    expect(f.s.combat.weapon.read(f.s.combat.time)).toMatchObject({
      ads: true,
      ammo: 4,
    })
  })

  it('baseia o cinético no deslocamento mesmo quando o dash colide', () => {
    const f = fixture({}, [block('wall', 0.7, 1.5, 0, 0.2, 3, 10)])
    const start = f.s.physics.feet.x
    f.step({ dash: true, fire: true, x: 1 })
    const shot = f.s.combat.lastTrace!.shot
    expect(shot.movement.dash).toBe(true)
    expect(shot.movement.speed).toBeCloseTo((f.s.physics.feet.x - start) / dt)
    expect(shot.movement.speed).toBeLessThan(15)
    expect(shot.kinetic).toBeCloseTo(Math.max(0, shot.movement.speed - 10) / 25)
  })

  it('Slide → Quick-Scope sem sair do slide', () => {
    const f = fixture()
    f.run(35, { z: -1 })
    f.step({ crouch: true, crouchPressed: true, aim: true })
    f.run(6, { crouch: true, aim: true })
    f.step({ crouch: true, aim: true, fire: true })
    expect(f.s.player.sliding).toBe(true)
    expect(f.s.combat.lastTrace?.shot.tricks).toEqual([
      'Quick-Scope',
      'Slide Shot',
    ])
  })

  it('Bunny Hop → disparo usa a velocidade horizontal resolvida', () => {
    const f = fixture()
    f.run(6)
    f.step({ dash: true, z: -1 })
    f.step({ jump: true })
    f.until(
      () =>
        f.s.player.velocity.y < -3 &&
        f.s.physics.contacts.groundDistance < 0.55,
    )
    f.step({ jump: true })
    f.until(() => f.log.includes('hop'))
    f.step({ fire: true })
    const { movement, kinetic } = f.s.combat.lastTrace!.shot
    expect(movement.speed).toBeCloseTo(horizontal(f.s.physics.resolvedVelocity))
    expect(kinetic).toBeCloseTo((movement.speed - 10) / 25)
    expect(kinetic).toBeGreaterThan(0.3)
  })

  it('Jump Pad → Wall Jump → disparo aéreo com recarga e ADS preservados', () => {
    const f = fixture(
      {
        pads: [
          {
            id: 'p',
            at: vec(0, 0, -2),
            radius: 0.8,
            impulse: vec(3, 15, 0),
            carry: 0.7,
          },
        ],
      },
      [block('wall', 3.3, 5, -3, 1, 10, 25)],
    )
    f.run(8)
    f.step({ dash: true, z: -1 })
    f.until(() => f.log.includes('pad'))
    f.until(() => !!f.s.physics.contacts.wall, { x: 1 })
    f.step({ jump: true, fire: true, aim: true })
    expect(f.log).toEqual(['dash', 'pad', 'wall'])
    expect(f.s.player.airJumps).toBe(1)
    expect(f.s.combat.lastTrace?.shot.tricks).toEqual([
      'Quick-Scope',
      'Airborne Shot',
      'Wall Jump Shot',
    ])
    f.step({ reload: true, aim: true })
    expect(f.s.combat.weapon.read(f.s.combat.time).reload).not.toBeNull()
  })

  it('Ground Slam → Slam Bounce → Double Jump → disparo sem bônus vertical', () => {
    const f = fixture()
    f.run(6)
    f.step({ jump: true })
    f.run(14)
    f.step({ crouchPressed: true, crouch: true })
    f.until(() => f.s.physics.contacts.groundDistance < 1.1, { crouch: true })
    f.step({ jump: true, crouch: true })
    f.until(() => f.log.includes('bounce'))
    f.step({ jump: true, fire: true })
    expect(f.log).toEqual(['jump', 'slam', 'bounce', 'double'])
    expect(f.s.player.airJumps).toBe(0)
    expect(f.s.combat.lastTrace?.shot.tricks).toEqual([
      'No-Scope',
      'Airborne Shot',
      'Slam Bounce Shot',
    ])
    expect(f.s.combat.lastTrace?.shot.kinetic).toBe(0)
  })

  it('permite recarga ativa ao inverter direções e dispara assim que pousa', () => {
    const launch = () => {
      const f = fixture()
      f.run(5)
      f.step({ fire: true, dash: true, z: -1 })
      f.step({ reload: true })
      f.run(38, { x: 1 })
      f.run(35, { x: -1 })
      f.step({ reload: true, jump: true })
      return f
    }
    const reference = launch()
    const liftoff = reference.s.combat.time
    reference.until(() => reference.s.physics.contacts.grounded)
    const flightTicks = Math.round((reference.s.combat.time - liftoff) / dt)
    const f = launch()
    const landings: number[] = []
    f.events.on('PLAYER_LANDED', () => landings.push(f.s.combat.time))
    expect(f.s.combat.weapon.read(f.s.combat.time).lastReload).toBe('perfect')
    expect(f.s.player.velocity.x).toBeLessThan(0)
    f.run(flightTicks - 1)
    expect(f.s.physics.contacts.grounded).toBe(false)
    f.step({ fire: true })
    const shot = f.s.combat.lastTrace!.shot
    expect(shot.time).toBe(landings.at(-1))
    expect(shot.movement.airborne).toBe(false)
    expect(shot.perfect).toBe(1.3)
    expect(f.s.combat.weapon.read(f.s.combat.time).bonus).toBe(1)
  })

  it('classifica Quick-Scope até a borda e mantém as outras classes independentes', () => {
    const motion = {
      speed: 22,
      airborne: true,
      slide: false,
      dash: true,
      slam: false,
      sinceWallJump: 0,
      sinceSlamBounce: Infinity,
    }
    expect(classifyShot(motion, 0.3)).toContain('Quick-Scope')
    expect(classifyShot(motion, 0.301)).toEqual([
      'Airborne Shot',
      'Dash Shot',
      'Wall Jump Shot',
      'High-Speed Shot',
    ])
  })

  it('reinicia a recarga e o ADS sem recriar ouvintes de impacto', () => {
    const f = fixture()
    let fired = 0,
      ads = 0,
      reload = 0
    f.events.on('WEAPON_FIRED', () => fired++)
    f.events.on('ADS_STARTED', () => ads++)
    f.events.on('RELOAD_STARTED', () => reload++)
    for (let i = 0; i < 4; i++) {
      f.s.reset()
      expect(f.s.combat.lastTrace).toBeNull()
      expect(f.s.combat.weapon.read(0)).toMatchObject({
        ammo: 5,
        ads: false,
        reload: null,
        bonus: 1,
      })
      f.step({ fire: true, aim: true })
      f.step({ reload: true, aim: true })
    }
    expect([fired, ads, reload]).toEqual([4, 4, 4])
  })

  it('conserva disparos, ADS, munição e recarga a 30, 60 e 144 FPS', () => {
    function simulate(fps: number) {
      const f = fixture()
      const clock = new FixedClock()
      const effects: unknown[] = []
      f.events.on('WEAPON_FIRED', ({ shot }) => {
        const { id, ...context } = shot
        effects.push({ id, ...context })
      })
      f.events.on('RELOAD_COMPLETED', (e) => effects.push(e))
      let tick = 0
      for (let frame = 0; frame < 4 * fps; frame++) {
        clock.advance(1 / fps, () => {
          tick++
          f.step({
            z: -1,
            dash: tick === 2,
            aim: tick > 60 && tick < 120,
            fire: [2, 70, 200].includes(tick),
            reload: tick === 100 || tick === 175,
          })
        })
      }
      const state = f.s.combat.weapon.read(f.s.combat.time)
      return { tick, time: f.s.combat.time, state, effects }
    }
    expect(simulate(30)).toEqual(simulate(60))
    expect(simulate(144)).toEqual(simulate(60))
    expect(simulate(60)).toMatchObject({
      tick: 240,
      state: { ammo: 4, lastReload: 'perfect' },
    })
  })

  it('fixa os dados do disparo para consumidores assíncronos', () => {
    const f = fixture()
    let trace: GameEvents['WEAPON_FIRED'] | undefined
    f.events.on('WEAPON_FIRED', (e) => {
      trace = e
    })
    f.step({ fire: true, dash: true })
    const at = { ...trace!.shot.origin }
    const shotTime = trace!.shot.time
    f.run(120, { x: 1 })
    expect(trace?.shot.origin).toEqual(at)
    expect(trace?.shot.time).toBe(dt)
    expect(trace?.shot.time).toBe(shotTime)
  })
})
