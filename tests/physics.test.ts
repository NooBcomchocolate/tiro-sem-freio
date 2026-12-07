import { it, expect, describe, vi } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { block, fixture, dt } from './fixture'
import { FixedClock } from '../src/core/fixedClock'
import { vec, horizontal } from '../src/shared/math'
import { gameConfig } from '../src/config/game'
import { solarYard } from '../src/world/arenas/solarYard'
describe('mundo físico e tempo', () => {
  it('produz a mesma trajetória a 30, 60 e 144 FPS', () => {
    function simulate(fps: number) {
      const f = fixture(),
        clock = new FixedClock()
      let tick = 0
      for (let frame = 0; frame < fps * 3; frame++) {
        clock.advance(1 / fps, () => {
          f.step({
            z: tick < 30 || tick >= 65 ? -1 : 0,
            jump: tick === 24 || tick === 38,
            dash: tick === 90,
            crouchPressed: tick === 27,
            crouch: tick >= 27 && tick < 38,
            x: tick >= 30 && tick < 65 ? 1 : 0,
          })
          tick++
        })
      }
      return {
        pos: { ...f.s.physics.feet },
        v: { ...f.s.player.velocity },
        tick,
      }
    }
    const baseline = simulate(60)
    expect(baseline.tick).toBe(180)
    expect(simulate(30)).toEqual(baseline)
    expect(simulate(144)).toEqual(baseline)
  })
  it('limita substeps depois de uma interrupção longa', () => {
    const clock = new FixedClock()
    let n = 0
    const alpha = clock.advance(8, () => n++)
    expect(n).toBe(gameConfig.physics.maxSteps)
    expect(alpha).toBeLessThan(1)
    clock.reset()
    expect(clock.advance(0, () => n++)).toBe(0)
  })
  it('impede atravessar uma parede fina e um teto baixo', () => {
    const f = fixture({}, [
      block('thin', 0, 2, -3, 12, 4, 0.12),
      block('ceiling', 0, 3.3, 0, 12, 0.2, 12),
    ])
    f.run(8)
    f.step({ dash: true, z: -1 })
    f.run(40, { z: -1 })
    expect(f.s.physics.feet.z).toBeGreaterThan(-2.6)
    f.step({ jump: true })
    let top = 0
    for (let i = 0; i < 100; i++) {
      f.step()
      top = Math.max(top, f.s.physics.feet.y + f.s.physics.height)
    }
    expect(top).toBeLessThan(3.21)
    expect(f.s.physics.contacts.grounded).toBe(true)
  })
  it('mantém cápsula baixa até haver espaço para levantar', () => {
    const f = fixture({}, [block('roof', 0, 1.5, -6, 4, 0.36, 4)])
    f.run(10)
    f.step({ z: -1, dash: true })
    f.step({ crouchPressed: true, crouch: true })
    f.until(() => f.s.physics.feet.z < -4.5, { crouch: true })
    f.step()
    expect(f.s.physics.height).toBe(gameConfig.physics.low)
    const feet = f.s.physics.feet
    expect(f.s.physics.eyeClearance(feet.x, feet.y, feet.z, 1.61)).toBeLessThan(
      1.32,
    )
    f.until(() => f.s.physics.feet.z < -8.6, { z: -1 })
    f.step()
    expect(f.s.physics.height).toBe(gameConfig.physics.standing)
  })
  it('sincroniza o centro da cápsula com os pés antes da varredura após trocar de altura', () => {
    const { s } = fixture()
    for (const [low, height] of [
      [true, gameConfig.physics.low],
      [false, gameConfig.physics.standing],
    ] as const) {
      s.physics.posture(low)
      expect(s.physics.height).toBe(height)
      expect(s.physics.playerCollider.translation().y).toBeCloseTo(
        s.physics.feet.y + height / 2,
        5,
      )
    }
  })
  it('sai da cunha sob a rampa leste do Pátio Solar após dash e tentativa de levantar', () => {
    const f = fixture({ ...solarYard, spawn: vec(27.9, 0.038, 5.4) })
    f.run(8)
    f.step({ crouch: true, crouchPressed: true, dash: true, x: -1 })
    f.until(() => f.s.physics.feet.x < 25, { crouch: true })
    f.step({ z: 1 })
    expect(f.s.physics.height).toBe(gameConfig.physics.low)
    f.step({ dash: true, z: 1 })
    f.run(30, { z: 1 })
    expect(f.s.physics.feet.y).toBeCloseTo(0, 1)
    expect(f.s.physics.feet.z).toBeLessThan(8.5)
    f.until(() => f.s.physics.feet.z < 4, { z: -1 })
    f.step()
    expect(f.s.physics.height).toBe(gameConfig.physics.standing)
    expect(f.s.combat.time).toBeGreaterThan(0)
  })
  it('rejeita uma varredura com destino dentro de um sólido e permite recuar sem reset', () => {
    const f = fixture({}, [block('wall', 0.9, 1.5, 0, 0.2, 3, 10)])
    f.run(8)
    f.step({ fire: true })
    const before = { ...f.s.physics.feet }
    // Inject a bad motor result, while keeping the real overlap query and wall.
    vi.spyOn(
      R.KinematicCharacterController.prototype,
      'computedMovement',
    ).mockReturnValueOnce(vec(0.9, 0, 0))
    try {
      f.step({ dash: true, x: 1 })
    } finally {
      vi.restoreAllMocks()
    }
    expect(f.s.physics.feet).toEqual(before)
    expect(horizontal(f.s.physics.resolvedVelocity)).toBe(0)
    f.until(() => f.s.physics.feet.x < -0.5, { x: -1 })
    expect(f.s.combat.weapon.read(f.s.combat.time).ammo).toBe(4)
    expect(f.s.player.dash.available).toBe(1)
  })
  it('projeta a chegada do slide aéreo na tangente de uma rampa', () => {
    const f = fixture({ spawn: vec(0, 3.8, 0) }, [
      block('slope', 0, 1.7, 0, 9, 0.4, 16, 0.23),
    ])
    f.step({ crouch: true, crouchPressed: true, x: 1 })
    f.until(() => f.s.physics.contacts.grounded, { crouch: true, x: 1 })
    const { velocity, sliding } = f.s.player
    expect(sliding).toBe(true)
    expect(f.s.physics.contacts.normal.z).toBeGreaterThan(0.15)
    expect(velocity.x).toBeGreaterThan(4)
    expect(velocity.z).toBeGreaterThan(1)
    expect(horizontal(velocity)).toBeLessThan(gameConfig.movement.max)
  })
  it('projeta a gravidade e acelera slide em descida', () => {
    const a = 0.23
    const f = fixture({ spawn: vec(0, 2.1, 0) }, [
      block('slope', 0, 1.7, 0, 9, 0.4, 16, a),
    ])
    f.until(() => f.s.physics.contacts.grounded)
    expect(f.s.physics.contacts.normal.z).toBeGreaterThan(0.15)
    f.s.player.velocity.z = 5
    f.step({ crouch: true, crouchPressed: true })
    const start = f.s.player.velocity.z
    f.run(12, { crouch: true })
    expect(f.s.player.velocity.z).toBeGreaterThan(start)
    expect(f.s.physics.contacts.grounded).toBe(true)
  })
  it('restaura recursos e posição após queda ou reinício', () => {
    const f = fixture()
    f.run(8)
    f.step({ dash: true, jump: true })
    f.step({ jump: true })
    expect(f.s.player.airJumps).toBe(0)
    f.s.physics.teleport(vec(100, -16, 100))
    f.step()
    expect(f.s.physics.feet).toEqual(f.s.arena.spawn)
    expect(f.s.player.dash.available).toBe(2)
    expect(f.s.player.airJumps).toBe(1)
    expect(horizontal(f.s.player.velocity)).toBe(0)
    const colliders = f.s.physics.world.colliders.len()
    for (let i = 0; i < 5; i++) f.s.reset()
    expect(f.s.physics.world.colliders.len()).toBe(colliders)
    expect(f.s.physics.world.bodies.len()).toBe(1)
    expect(f.s.previous).toEqual(f.s.arena.spawn)
  })
  it('uma pressão antecipada expira e manter espaço não repete saltos', () => {
    const f = fixture()
    f.run(8)
    f.step({ jump: true })
    f.step({ jump: true })
    f.step({ jump: true })
    f.run(180)
    expect(f.log).toEqual(['jump', 'double'])
    expect(f.s.player.airJumps).toBe(1)
    expect(f.s.physics.contacts.grounded).toBe(true)
    expect(dt).toBe(1 / 60)
  })
})
