import { it, expect } from 'vitest'
import { fixture, block, dt } from './fixture'
import { gameConfig } from '../src/config/game'
import { EventBus } from '../src/core/events'
import { PlayerMovementController } from '../src/player/movement/PlayerMovementController'
import { emptyContacts } from '../src/player/movement/contracts'
import { vec } from '../src/shared/math'
import { JumpPads } from '../src/world/JumpPads'
import { solarYard } from '../src/world/arenas/solarYard'
it('bloqueia a mesma parede e emendas coplanares e rearma em parede oposta ou pouso', () => {
  const events = new EventBus(),
    motor = new PlayerMovementController(
      { ...gameConfig.movement, jumps: 3 },
      events,
    )
  const c = emptyContacts(),
    jump = {
      x: 0,
      z: 0,
      jump: true,
      dash: false,
      crouchPressed: false,
      crouch: false,
    },
    log: string[] = []
  events.on('PLAYER_WALL_JUMPED', (e) => log.push(e.surface))
  const wall = (id: string, x: number) =>
    motor.beforeMove(jump, { ...c, wall: { id, normal: vec(x, 0, 0) } }, 0, dt)
  wall('A', 1)
  expect(motor.airJumps).toBe(2)
  wall('A', 1)
  wall('emenda A', 1)
  expect(log).toEqual(['A'])
  wall('B', -1)
  wall('A', 1)
  expect(log).toEqual(['A', 'B', 'A'])
  motor.beforeMove({ ...jump, jump: false }, c, 0, dt)
  motor.afterMove(c, { ...c, grounded: true }, vec(), jump)
  expect(motor.airJumps).toBe(2)
  wall('A', 1)
  expect(log).toEqual(['A', 'B', 'A', 'A'])
})
it('dispara um pad uma vez por entrada e rearma após a saída e o bloqueio', () => {
  const pad = {
      id: 'test',
      at: vec(),
      radius: 1,
      impulse: vec(0, 15, 0),
      carry: 0.7,
    },
    pads = new JumpPads([pad])
  expect(pads.check(vec(), true, dt)).toBe(pad)
  for (let i = 0; i < 35; i++)
    expect(pads.check(vec(), true, dt)).toBeUndefined()
  expect(pads.check(vec(3, 0, 0), true, dt)).toBeUndefined()
  expect(pads.check(vec(), true, dt)).toBe(pad)
})
it('converte impacto em slide ao manter Ctrl e preserva a carga de salto', () => {
  const f = fixture()
  f.run(30, { z: -1 })
  f.step({ jump: true, z: -1 })
  f.run(12)
  f.step({ crouch: true, crouchPressed: true })
  f.until(() => f.log.includes('slam'), { crouch: true })
  expect(f.s.player.sliding).toBe(true)
  expect(f.s.player.slamming).toBe(false)
  expect(f.s.player.airJumps).toBe(1)
  f.step()
  expect(f.s.player.sliding).toBe(false)
})
it('um canto bloqueia dash diagonal sem penetrar em nenhuma face', () => {
  const f = fixture({}, [
    block('back', 0, 4, -3, 12, 8, 0.12),
    block('right', 3, 4, 0, 0.12, 8, 12),
  ])
  f.run(12)
  f.step({ dash: true, x: Math.SQRT1_2, z: -Math.SQRT1_2 })
  f.run(60, { x: Math.SQRT1_2, z: -Math.SQRT1_2 })
  expect(f.s.physics.feet.x).toBeLessThan(2.57)
  expect(f.s.physics.feet.z).toBeGreaterThan(-2.57)
})
it('encadeia o pad P-01, a parede oeste e um dash no Pátio Solar', () => {
  const f = fixture({ ...solarYard, spawn: vec(-5.6, 0.07, 4.8) })
  f.until(() => f.log.includes('pad'))
  f.until(() => !!f.s.physics.contacts.wall, { x: -1, z: 0 })
  f.step({ jump: true })
  f.step({ dash: true, z: -1 })
  expect(f.log).toEqual(['pad', 'wall', 'dash'])
  expect(f.s.player.airJumps).toBe(1)
})
