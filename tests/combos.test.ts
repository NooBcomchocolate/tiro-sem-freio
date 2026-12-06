import { describe, it, expect } from 'vitest'
import { block, fixture } from './fixture'
import { horizontal, vec } from '../src/shared/math'
describe('sequências no controlador Rapier', () => {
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
  it('ground slam → slam bounce → double jump com um evento por pressão', () => {
    const f = fixture()
    let impact = 0
    f.events.on('PLAYER_GROUND_SLAMMED', (e) => {
      impact = e.impactSpeed
      expect(e.normal.y).toBeGreaterThan(0.98)
      expect(e.position.y).toBeLessThan(0.1)
    })
    f.run(6)
    f.step({ jump: true })
    f.run(14)
    f.step({ crouchPressed: true, crouch: true })
    f.until(() => f.s.physics.contacts.groundDistance < 1.1, { crouch: true })
    f.step({ jump: true, crouch: true })
    f.until(() => f.log.includes('bounce'))
    expect(impact).toBeGreaterThan(30)
    expect(f.s.player.velocity.y).toBeGreaterThan(12)
    f.step({ jump: true })
    expect(f.log).toEqual(['jump', 'slam', 'bounce', 'double'])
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
