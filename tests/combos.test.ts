import { describe, it, expect } from 'vitest'
import { block, fixture } from './fixture'
import { horizontal, vec } from '../src/shared/math'
import { gameConfig } from '../src/config/game'
import { solarYard } from '../src/world/arenas/solarYard'

function bufferHop(
  f: ReturnType<typeof fixture>,
  direction: { x: number; z: number },
) {
  f.until(
    () =>
      f.s.player.velocity.y < -3 && f.s.physics.contacts.groundDistance < 0.5,
    direction,
  )
  f.step({ ...direction, jump: true })
  f.until(() => f.s.player.velocity.y > 0, direction)
}

describe('sequências no controlador Rapier', () => {
  it('Dash → Slide → Bunny Hop alcança 35 m/s progressivamente na reta do Pátio Solar', () => {
    const f = fixture({ ...solarYard, spawn: vec(30, 0.04, 37) })
    const direction = { x: 0, z: -1 }
    f.run(5)
    f.step({ ...direction, dash: true })
    const dash = horizontal(f.s.player.velocity)
    f.step({ ...direction, crouch: true, crouchPressed: true })
    f.run(13, { ...direction, crouch: true })
    const slide = horizontal(f.s.player.velocity)
    expect(slide).toBeGreaterThan(dash - 0.2)
    f.step({ ...direction, jump: true, crouch: true })
    const hops = []
    for (let i = 0; i < 3; i++) {
      bufferHop(f, direction)
      hops.push(horizontal(f.s.player.velocity))
    }
    expect(hops[0]).toBeGreaterThan(slide)
    expect(hops[1]).toBeGreaterThan(hops[0])
    expect(hops[1]).toBeLessThan(gameConfig.movement.max)
    expect(hops[2]).toBeCloseTo(35, 5)
    expect(f.log).toEqual(['dash', 'slide', 'jump', 'hop', 'hop', 'hop'])
    expect(f.s.physics.feet.x).toBeCloseTo(30, 3)
  })

  it.each([45, 90, 180])(
    'redireciona bunny hop em %i° no Pátio Solar preservando momentum',
    (degrees) => {
      const f = fixture({ ...solarYard, spawn: vec(-19, 0.04, 17) })
      const east = { x: 1, z: 0 }
      f.run(5)
      f.step({ ...east, dash: true })
      f.step({ ...east, jump: true })
      bufferHop(f, east)
      const initial = horizontal(f.s.player.velocity)
      expect(initial).toBeGreaterThan(25)
      const angle = (degrees * Math.PI) / 180
      const direction = { x: Math.cos(angle), z: Math.sin(angle) }
      f.step(direction)
      const v = f.s.player.velocity
      expect(Math.atan2(v.z, v.x)).toBeGreaterThan(0)
      expect(Math.atan2(v.z, v.x)).toBeLessThan(
        gameConfig.movement.airSteer / 60 + 1e-6,
      )
      f.run(38, direction)
      expect(f.s.physics.contacts.grounded).toBe(false)
      expect(Math.atan2(v.z, v.x)).toBeCloseTo(angle, 4)
      expect(horizontal(v)).toBeGreaterThan(initial * 0.97)
      expect(horizontal(v)).toBeLessThanOrEqual(initial)
    },
  )

  it('dash → slide → salto e bunny hop com input antes do contato', () => {
    const f = fixture()
    f.run(6)
    f.step({ dash: true, z: -1 })
    f.step({ crouch: true, crouchPressed: true })
    f.run(6, { crouch: true })
    expect(f.s.physics.height).toBeLessThan(1.1)
    f.step({ jump: true, crouch: true })
    f.until(
      () =>
        f.s.player.velocity.y < -3 &&
        f.s.physics.contacts.groundDistance < 0.55,
    )
    const before = horizontal(f.s.player.velocity)
    f.step({ jump: true })
    f.until(() => f.log.includes('hop'))
    expect(f.log.slice(0, 2)).toEqual(['dash', 'slide'])
    expect(horizontal(f.s.player.velocity)).toBeGreaterThan(before)
    expect(f.s.player.airJumps).toBe(1)
  })
  it('jump pad → wall jump → dash sem recarga indevida', () => {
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
    expect(f.s.player.dash.available).toBe(1)
    f.until(() => !!f.s.physics.contacts.wall, { x: 1 })
    f.step({ jump: true })
    expect(f.s.player.airJumps).toBe(1)
    f.step({ dash: true, x: -1 })
    expect(f.log).toEqual(['dash', 'pad', 'wall', 'dash'])
    expect(f.s.player.dash.available).toBe(0)
    expect(f.s.player.velocity.x).toBeLessThan(-20)
  })
  it('slide no ar conserva a trajetória e mantém disponível o double jump', () => {
    const f = fixture()
    const control = fixture()
    for (const trial of [f, control]) {
      trial.run(24, { z: -1 })
      trial.step({ jump: true, z: -1 })
      trial.run(8, { z: -1 })
    }
    f.step({ crouchPressed: true, crouch: true, z: -1 })
    control.step({ z: -1 })
    expect(f.s.player.sliding).toBe(true)
    expect(f.s.physics.height).toBeLessThan(control.s.physics.height)
    expect(f.s.player.velocity).toEqual(control.s.player.velocity)
    expect(f.s.physics.feet.y).toBeCloseTo(control.s.physics.feet.y, 5)
    f.step({ jump: true, crouch: true, z: -1 })
    expect(f.log).toEqual(['jump', 'slide', 'double'])
    expect(f.s.player.airJumps).toBe(0)
  })

  it('slide → jump → air dash preserva velocidade', () => {
    const f = fixture()
    f.run(50, { z: -1 })
    f.step({ crouch: true, crouchPressed: true })
    const speed = horizontal(f.s.player.velocity)
    f.step({ jump: true, crouch: true })
    expect(f.s.player.sliding).toBe(false)
    expect(horizontal(f.s.player.velocity)).toBeCloseTo(speed, 2)
    f.step({ dash: true, x: 1 })
    expect(f.log).toEqual(['slide', 'jump', 'dash'])
    expect(f.s.player.velocity.x).toBeGreaterThan(20)
  })
  it('bunny hop → wall jump → double jump', () => {
    const f = fixture({}, [block('wall', 2.8, 5, 0, 0.5, 10, 80)])
    f.run(8)
    f.step({ jump: true })
    f.until(
      () =>
        f.s.player.velocity.y < -3 && f.s.physics.contacts.groundDistance < 0.5,
    )
    f.step({ jump: true })
    f.until(() => f.log.includes('hop'))
    f.until(() => !!f.s.physics.contacts.wall, { x: 1 })
    f.step({ jump: true, x: 1 })
    expect(f.s.player.airJumps).toBe(1)
    f.step({ jump: true })
    expect(f.log).toEqual(['jump', 'hop', 'wall', 'double'])
  })
})
