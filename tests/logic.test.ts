import { it, expect, describe } from 'vitest'
import { GameStateMachine } from '../src/core/state'
import { EventBus } from '../src/core/events'
import { ActionBuffer } from '../src/input/InputManager'
import { parsePreferences, defaults } from '../src/services/preferences'
import { DashCharges } from '../src/player/movement/Mobility'
import { integrateMomentum } from '../src/player/movement/momentum'
import { emptyContacts } from '../src/player/movement/contracts'
import { gameConfig } from '../src/config/game'
import { vec, unitXZ, horizontal } from '../src/shared/math'
import { dt } from './fixture'
const c = { ...gameConfig.movement }
describe('lógica isolada', () => {
  it('respeita transições, reinício e recuperação', () => {
    const m = new GameStateMachine()
    expect(m.transition('PLAYING')).toBe(false)
    for (const s of [
      'MENU',
      'PLAYING',
      'PAUSED',
      'PLAYING',
      'MENU',
      'ERROR',
      'INITIALIZING',
      'MENU',
    ] as const)
      expect(m.transition(s)).toBe(true)
    expect(m.transition('PAUSED')).toBe(false)
  })
  it('cancela subscriptions de forma idempotente', () => {
    const b = new EventBus()
    let count = 0
    const off = b.on('PLAYER_JUMPED', () => count++)
    b.emit('PLAYER_JUMPED', { kind: 'jump', speed: 1 })
    off()
    off()
    b.emit('PLAYER_JUMPED', { kind: 'double', speed: 1 })
    expect(count).toBe(1)
  })
  it('conserva edges entre ticks e limpa teclas presas', () => {
    const a = new ActionBuffer()
    a.press('Jump')
    a.press('Jump')
    expect(a.sample().pressed.size).toBe(1)
    a.press('Jump')
    expect(a.sample().pressed.size).toBe(0)
    a.release('Jump')
    a.press('Dash')
    a.release('Dash')
    const f = a.sample()
    expect(f.released.has('Dash') && f.pressed.has('Dash')).toBe(true)
    expect(f.released.has('Jump')).toBe(true)
    a.press('MoveForward')
    a.clear()
    expect(a.sample().held.size).toBe(0)
  })
  it('normaliza diagonal, acelera progressivamente e limita momentum', () => {
    const dir = unitXZ(1, -1),
      v = vec(),
      ground = { ...emptyContacts(), grounded: true },
      i = {
        x: dir.x,
        z: dir.z,
        crouch: false,
        crouchPressed: false,
        jump: false,
        dash: false,
      }
    expect(horizontal(dir)).toBeCloseTo(1)
    integrateMomentum(v, i, ground, false, dt, c)
    expect(horizontal(v)).toBeCloseTo(c.groundAccel * dt)
    for (let n = 0; n < 150; n++) integrateMomentum(v, i, ground, false, dt, c)
    expect(horizontal(v)).toBeCloseTo(10, 2)
    v.x = 200
    integrateMomentum(v, i, ground, true, dt, c)
    expect(horizontal(v)).toBeCloseTo(c.max)
    const before = v.x
    integrateMomentum(v, { ...i, x: -1, z: 0 }, ground, false, dt, c)
    expect(v.x).toBeLessThan(before)
  })
  it('recarrega slots de dash em paralelo e preserva excesso de velocidade', () => {
    const d = new DashCharges(c),
      v = vec(0, 0, -32)
    expect(d.use(v, 0, 0, 0)).toBe(true)
    expect(v.z).toBe(-32)
    d.tick(0.5)
    expect(d.use(v, 1, 0, 0)).toBe(true)
    expect(d.available).toBe(0)
    expect(d.use(v, 1, 0, 0)).toBe(false)
    d.tick(1.51)
    expect(d.available).toBe(1)
    d.tick(0.5)
    expect(d.available).toBe(2)
  })
  it('valida preferências salvas e dados corrompidos', () => {
    expect(parsePreferences('broken')).toEqual(defaults)
    expect(parsePreferences('null')).toEqual(defaults)
    expect(
      parsePreferences(
        '{"volume":7,"fov":"90","quality":"constructor","debug":1}',
      ),
    ).toEqual({ ...defaults, volume: 1 })
  })
})
