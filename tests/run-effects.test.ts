import { afterEach, beforeAll, expect, it } from 'vitest'
import { initPhysics } from '../src/physics/CapsuleWorld'
import { Session } from '../src/core/Session'
import { EventBus } from '../src/core/events'
import {
  DamageAction,
  DamageResolver,
} from '../src/combat/damage/DamageResolver'
import { copySniper } from '../src/config/combat'
import { gameConfig } from '../src/config/game'
import { cards, type CardId } from '../src/roguelike/catalog'
import { Build } from '../src/roguelike/Build'
import type { Enemy } from '../src/enemies/Enemy'
import { vec } from '../src/shared/math'
import { idle, newSession } from './runFixture'
import { block } from './fixture'
import type { DamageResult } from '../src/combat/damage/contracts'
import { FixedClock } from '../src/core/fixedClock'
const sessions: Session[] = []
beforeAll(initPhysics)
afterEach(() => {
  for (const s of sessions) s.dispose()
  sessions.length = 0
})
function arena(wall = false) {
  const events = new EventBus(),
    s = new Session(
      {
        name: 'Pista',
        spawn: vec(0, 0.04, 0),
        blocks: [
          block('solo', 0, -0.5, 0, 56, 1, 56),
          ...(wall ? [block('parede', 1.4, 2, 0, 0.35, 4, 7)] : []),
        ],
        pads: [],
      },
      events,
      undefined,
      undefined,
      [],
      'teste',
    )
  sessions.push(s)
  const r = s.run!,
    damage = new DamageResolver(events)
  while (r.phase === 'preparation') s.step(idle, 0, 1 / 60)
  const enemy = (x: number, z: number, hp = 100) => {
    let e: Enemy | undefined
    r.director.step(1, (spec) => {
      e = r.horde.create(spec, 1, vec(x, 0.04, z))
      e.health = hp
      return e.id
    })
    s.physics.world.step()
    return e!
  }
  const hit = (e: Enemy, head = false, secondary = false) => {
    const action = new DamageAction('test', 'player', 'sniper')
    const context = {
      time: r.elapsed,
      source: secondary
        ? action.secondary(action.root, 'ricochet')!
        : action.root,
      impact: { position: e.center, normal: vec(), direction: vec(0, 0, -1) },
      penetrationIndex: 0,
    }
    return damage.apply(action, {
      context,
      target: e,
      region: head ? { kind: 'head' } : { kind: 'body' },
      base: 5000,
    })
  }
  return { events, s, r, enemy, hit }
}
it('deriva Speed Demon da base e preserva o estado dos slots existentes', () => {
  const { r, s } = arena(),
    base = gameConfig.movement
  function acquire(id: CardId) {
    r.phase = 'draft'
    r.choices = [id]
    expect(r.choose(id, s.player, s.combat.weapon)).toBe(true)
  }
  s.player.dash.remaining[0] = 1.5
  for (const id of [
    'thruster',
    'speed',
    'jump',
    'friction',
    'recharge',
  ] as const)
    acquire(id)
  expect(s.player.dash.remaining).toEqual([1.5, 0, 0])
  expect(s.player.airJumps).toBe(2)
  expect(s.player.config.max).toBeCloseTo(base.max * 1.15)
  expect(s.player.config.dashRecharge).toBeCloseTo(1.6)
  expect(s.player.config.slideDrag).toBeCloseTo(base.slideDrag * 0.85)
  expect(s.player.config.airDrag).toBeCloseTo(base.airDrag * 0.85)
  expect(base.dashCharges).toBe(2)
})
it('aplica Calibre, Precisão, Perfuração, Gatilho e bônus temporário da recarga perfeita', () => {
  const { s, r } = arena()
  for (const id of [
    'caliber',
    'precision',
    'pierce',
    'trigger',
    'perfect',
  ] as const)
    r.build.acquire(id)
  const base = copySniper()
  expect(r.effects.tune(base)).toMatchObject({
    damage: expect.closeTo(115),
    critical: 3.5,
    penetration: 3,
    interval: expect.closeTo(base.interval / 1.2),
  })
  const w = s.combat.weapon
  w.update(0, 0, false, false)
  w.fire(0)
  w.update(0.1, 0, false, true)
  w.update(0.1 + base.reload.duration * 0.72, 0, false, true)
  expect(r.effects.boostUntil).toBeGreaterThan(r.elapsed)
  expect(r.effects.tune(base).interval).toBeCloseTo(base.interval / 1.45)
  r.effects.now += 5
  expect(r.effects.tune(base).interval).toBeCloseTo(base.interval / 1.2)
})
it('um headshot fatal aciona Overdrive, Munição Fantasma e cura uma única vez', () => {
  const { r, s, hit, enemy, events } = arena()
  for (const id of ['ghost', 'vampire', 'overdrive'] as const)
    r.build.acquire(id)
  r.health.damage(60, false)
  s.player.dash.remaining.fill(1)
  s.combat.weapon.fire(0)
  const target = enemy(0, -5),
    result = hit(target, true)!
  expect(r.health.hp).toBe(47)
  expect(s.player.dash.available).toBe(1)
  expect(s.combat.weapon.read(0).ammo).toBe(5)
  events.emit('TARGET_ELIMINATED', result)
  expect(r.kills).toBe(1)
  expect(r.health.hp).toBe(47)
  expect(r.horde.entities.has(target.id)).toBe(false)
  hit(enemy(0, -5), true, true)
  expect(r.health.hp).toBe(52)
  expect(s.player.dash.available).toBe(1)
  expect(r.kills).toBe(2)
})
it('ricochete e Shockwave reutilizam ação raiz e não se ativam recursivamente', () => {
  const { s, r, enemy, events } = arena()
  r.build.acquire('ricochet')
  r.build.acquire('shock')
  enemy(0, -6)
  const flank = enemy(2, -6, 700)
  enemy(4, -6, 700)
  const hits: DamageResult[] = []
  events.on('DAMAGE_APPLIED', (h) => hits.push(h))
  const y = s.physics.feet.y + s.eye,
    pitch = Math.atan2(0.04 + 1.55 * 0.86 - y, 6)
  s.step({ ...idle, fire: true }, 0, 1 / 60, pitch)
  expect(hits[0].region.kind).toBe('head')
  expect(hits.map((h) => h.context.source.kind)).toContain('shockwave')
  expect(hits.map((h) => h.context.source.kind)).toContain('ricochet')
  expect(flank.health).toBeLessThan(700)
  expect(new Set(hits.map((h) => h.context.source.actionId)).size).toBe(1)
  expect(hits.filter((h) => h.context.source.depth > 1)).toHaveLength(0)
  expect(hits.filter((h) => h.context.source.kind === 'ricochet')).toHaveLength(
    1,
  )
})
it('Impacto Cinético exige slide, velocidade resolvida e proximidade sem paredes', () => {
  const { r, enemy } = arena(true)
  r.build.acquire('impact')
  const a = enemy(0, -1, 500),
    b = enemy(2.1, 0, 500),
    at = vec(0, 0.7, 0)
  expect(r.effects.slide(at, 30, false)).toBe(false)
  expect(r.effects.slide(at, 24.99, true)).toBe(false)
  expect(r.effects.slide(at, 25, true)).toBe(true)
  expect(a.health).toBe(435)
  expect(b.health).toBe(500)
  expect(r.effects.slide(at, 30, true)).toBe(false)
  r.effects.now += 1.5
  expect(r.effects.slide(at, 30, true)).toBe(true)
  expect(a.health).toBe(370)
})
it('atravessa 15 ondas no Pátio e congela entradas, relógios e recompensas na seleção', () => {
  const events = new EventBus(),
    s = newSession('ciclo', events)
  sessions.push(s)
  const r = s.run!,
    resolver = new DamageResolver(events),
    initialBoxes = s.hitboxes.size
  let shots = 0,
    clears = 0,
    seq = 0,
    defeats = 0
  events.on('WEAPON_FIRED', () => shots++)
  events.on('WAVE_CLEARED', () => clears++)
  for (let wave = 1; wave <= 15; wave++) {
    // Accelerate encounters by eliminating spawned lives via the actual damage resolver.
    for (let tick = 0; tick < 9000 && r.phase !== 'draft'; tick++) {
      s.step(idle, 0, 1 / 60)
      for (const e of [...r.horde.entities.values()]) {
        if (
          e.spec.kind === 'heroi_trinca' &&
          e.encounter?.state === 'armored'
        ) {
          for (let i = 0; i < 3; i++) e.encounter.claimSeal('selo-' + i, ++seq)
        }
        const a = new DamageAction('validation:' + ++seq, 'player', 'sniper')
        const result = resolver.apply(a, {
          target: e,
          base: 100000,
          region: { kind: 'body' },
          context: {
            source: a.root,
            time: r.elapsed,
            penetrationIndex: 0,
            impact: { position: e.center, direction: vec(), normal: vec() },
          },
        })
        if (result?.eliminated) defeats++
      }
    }
    expect(r.phase).toBe('draft')
    expect(clears).toBe(wave)
    expect(s.hitboxes.size).toBe(initialBoxes)
    if (wave === 10)
      expect(
        r.choices.some(
          (id) =>
            id in cards &&
            ['Épica', 'Lendária'].includes(cards[id as CardId].rarity),
        ),
      ).toBe(true)
    const before = r.snapshot(),
      time = s.combat.time
    for (let i = 0; i < 120; i++)
      s.step({ ...idle, dash: true, fire: true, x: 1 }, 0, 1 / 60)
    expect(shots).toBe(0)
    expect(r.snapshot()).toEqual(before)
    expect(s.combat.time).toBe(time)
    expect(r.choose(r.choices[0], s.player, s.combat.weapon)).toBe(true)
  }
  expect(r.kills).toBe(defeats)
  expect(r.build.entries().length).toBeGreaterThan(1)
  s.reset()
  expect(s.run!.build.entries()).toEqual([])
  expect(s.run!.health.hp).toBe(100)
  expect(s.run!.director.wave).toBe(1)
  expect(s.run!.kills).toBe(0)
  expect(s.player.config).toEqual(gameConfig.movement)
  expect(s.combat.weapon.read(0).ammo).toBe(5)
})
it('queda penaliza vida, preserva munição e cooldowns; morte encerra entradas', () => {
  const { s, r } = arena()
  s.combat.weapon.fire(0)
  s.player.dash.remaining[0] = 1.8
  s.physics.teleport(vec(0, -20, 0))
  s.step(idle, 0, 1 / 60)
  expect(r.health.hp).toBe(70)
  expect(s.combat.weapon.read(0).ammo).toBe(4)
  expect(s.player.dash.remaining[0]).toBeGreaterThan(1.7)
  r.health.damage(65, false)
  s.physics.teleport(vec(0, -20, 0))
  s.step(idle, 0, 1 / 60)
  expect(r.phase).toBe('over')
  const time = r.elapsed
  s.step({ ...idle, fire: true }, 0, 1 / 60)
  expect(r.elapsed).toBe(time)
  expect(s.combat.weapon.read(0).ammo).toBe(4)
})
it('gera a mesma simulação de sobrevivência a 30, 60 e 144 FPS', () => {
  function sample(fps: number) {
    const s = newSession('clock')
    sessions.push(s)
    const clock = new FixedClock()
    for (let i = 0; i < fps * 12; i++)
      clock.advance(1 / fps, (dt) => s.step(idle, 0, dt))
    return [
      s.run!.snapshot(),
      Array.from(s.run!.horde.entities.values(), (e) => [e.position, e.phase]),
    ]
  }
  const sim = sample(30)
  expect(sample(60)).toEqual(sim)
  expect(sample(144)).toEqual(sim)
})
it('níveis de Ricochete têm retenção crescente e Vitalidade aumenta o HP atual', () => {
  const { r, s } = arena()
  r.health.damage(50, false)
  r.phase = 'draft'
  r.choices = ['vitality']
  r.choose('vitality', s.player, s.combat.weapon)
  expect(r.health.max).toBe(125)
  expect(r.health.hp).toBe(75)
  for (let level = 1; level <= 3; level++) {
    const { s: session, r: run, enemy, events } = arena()
    for (let i = 0; i < level; i++) run.build.acquire('ricochet')
    enemy(0, -6)
    for (let i = 1; i <= 4; i++) enemy(i * 1.6, -6, 1000)
    const chain: number[] = []
    events.on('DAMAGE_APPLIED', (h) => {
      if (h.context.source.kind === 'ricochet') chain.push(h.applied)
    })
    session.step(
      { ...idle, fire: true },
      0,
      1 / 60,
      Math.atan2(0.78 - session.eye, 6),
    )
    expect(chain).toHaveLength(level)
    chain.forEach((n) => expect(n).toBeCloseTo(100 * (0.4 + 0.1 * level)))
  }
  expect(new Build().entries()).toEqual([])
})
