import { beforeAll, afterEach, it, expect } from 'vitest'
import { initPhysics, CapsuleWorld } from '../src/physics/CapsuleWorld'
import { Horde } from '../src/enemies/Horde'
import { Random } from '../src/run/Random'
import { vec } from '../src/shared/math'
import {
  DamageAction,
  DamageResolver,
} from '../src/combat/damage/DamageResolver'
import { EventBus } from '../src/core/events'
import { block } from './fixture'
import type { Kind, Rank } from '../src/enemies/catalog'
import { decide } from '../src/enemies/behaviors'
import type { TargetHitbox } from '../src/combat/hitDetection/contracts'
import { solarYard } from '../src/world/arenas/solarYard'
import type { Block } from '../src/world/arenas/contracts'
beforeAll(initPhysics)
const cleanup: (() => void)[] = []
afterEach(() => {
  while (cleanup.length) cleanup.pop()!()
})
function setup(obstacles: Block[] = [], spawn = vec(0, 0.04, 0)) {
  const arena = {
    name: 'Pista',
    spawn,
    blocks: [block('base', 0, -0.5, 0, 52, 1, 52), ...obstacles],
    pads: [],
  }
  const physics = new CapsuleWorld(arena),
    boxes = new Map<number, TargetHitbox>()
  const horde = new Horde(physics, arena, boxes, new Random('path', 'spawn'))
  cleanup.push(() => {
    horde.dispose()
    physics.dispose()
  })
  let tick = 0,
    damage = 0
  const hits: number[] = []
  const step = (count = 1) => {
    for (let i = 0; i < count; i++) {
      physics.world.step()
      horde.step(1 / 60, ++tick / 60, (n) => {
        damage += n
        hits.push(tick)
      })
    }
  }
  const enemy = (kind: Kind, x: number, z: number, rank: Rank = 'normal') =>
    horde.create({ kind, rank }, 1, vec(x, 0.04, z))
  return {
    physics,
    horde,
    boxes,
    step,
    enemy,
    hits,
    get damage() {
      return damage
    },
  }
}
it.each([
  ['perseguidor', 1.2, [8]],
  ['investidor', 3, [17]],
  ['saltador', 2.4, [14]],
  ['avancador', 1.6, [12]],
  ['duelista', 1.25, [7, 7, 13]],
] as const)(
  '%s aplica exatamente os eventos do primeiro ataque',
  (kind, z, expected) => {
    const a = setup(),
      e = a.enemy(kind, 0, z)
    for (let i = 0; i < 240; i++) {
      a.step()
      if (e.phase === 'recover') break
    }
    expect(e.phase).toBe('recover')
    expect(a.damage).toBe(expected.reduce<number>((n, v) => n + v, 0))
    expect(a.hits).toHaveLength(expected.length)
  },
)
it.each(['perseguidor', 'investidor', 'saltador', 'duelista'])(
  '%s cancela o ataque ao morrer',
  (kind) => {
    const a = setup(),
      e = a.enemy(kind, 0, kind === 'investidor' ? 3 : 1.2)
    for (let i = 0; i < 150 && e.phase !== 'windup'; i++) a.step()
    expect(e.phase).toBe('windup')
    a.horde.remove(e.id)
    a.step(120)
    expect(a.damage).toBe(0)
  },
)
it.each(['perseguidor', 'investidor', 'saltador', 'duelista'])(
  '%s permite escapar após travar o golpe',
  (kind) => {
    const a = setup(),
      e = a.enemy(kind, 0, kind === 'investidor' ? 3 : 1.2)
    const atLock = () =>
      kind === 'saltador'
        ? e.phase === 'attack'
        : e.phase === 'windup' && (kind !== 'investidor' || e.timer < 0.18)
    for (let i = 0; i < 160 && !atLock(); i++) a.step()
    expect(atLock()).toBe(true)
    a.physics.teleport(vec(5, 0.04, 0))
    for (let i = 0; i < 120 && e.phase !== 'recover'; i++) a.step()
    expect(a.damage).toBe(0)
  },
)
it.each(['investidor', 'avancador', 'saltador', 'duelista', 'perseguidor'])(
  '%s respeita divisória sólida',
  (kind) => {
    const a = setup([block('parede', 0, 2, 0.75, 48, 4, 0.18)])
    a.enemy(kind, 0, 1.5)
    a.step(120)
    expect(a.damage).toBe(0)
  },
)
it('duas investidas na mesma faixa aguardam a liberação do corredor', () => {
  const a = setup(),
    first = a.enemy('investidor', 0, 2.5),
    second = a.enemy('investidor', 0, 3.8)
  for (let i = 0; i < 58; i++) a.step()
  expect(first.phase).toBe('windup')
  expect(second.phase).toBe('move')
})
it('a lança do Avançador não corrige a direção após o disparo', () => {
  const a = setup(),
    e = a.enemy('avancador', 0, 2.2)
  for (let i = 0; i < 150 && e.phase !== 'attack'; i++) a.step()
  expect(e.phase).toBe('attack')
  const direction = { ...e.facing }
  a.physics.teleport(vec(1.5, 0.04, 0))
  a.step(3)
  expect(e.facing).toEqual(direction)
  expect(a.damage).toBe(0)
})
it('Rusher sinaliza antes do contato, respeita recuperação e contorna parede sólida', () => {
  const a = setup([block('divisória', 0, 2, 4, 8, 4, 1)])
  const e = a.enemy('rusher', 0, 9)
  let signaled = false
  for (let i = 0; i < 850 && a.hits.length < 2; i++) {
    a.step()
    if (e.phase === 'windup') signaled = true
    expect(
      Math.abs(e.position.z - 4) > 0.48 || Math.abs(e.position.x) > 4,
    ).toBe(true)
  }
  expect(signaled).toBe(true)
  expect(a.hits.length).toBe(2)
  expect(a.hits[1] - a.hits[0]).toBeGreaterThan(60)
})
it('Leaper sobe até uma plataforma e mantém a direção após o lançamento', () => {
  const a = setup([block('deck', 0, 1, 0, 5, 2, 5)], vec(0, 2.04, 0)),
    e = a.enemy('leaper', 0, 7)
  let warned = false,
    launched = false,
    peak = 0,
    vz = 0
  for (let i = 0; i < 250; i++) {
    a.step()
    peak = Math.max(peak, e.position.y)
    if (e.phase === 'windup') warned = true
    if (e.phase === 'attack' && !launched) {
      launched = true
      vz = e.velocity.z
      a.physics.teleport(vec(5, 2.04, 0))
    } else if (e.phase === 'attack') expect(e.velocity.z).toBe(vz)
    if (launched && e.phase === 'recover') break
  }
  expect(warned && launched).toBe(true)
  expect(peak).toBeGreaterThan(2)
})
it('Shooter sinaliza, lança projétil com tempo de voo e respeita a cobertura', () => {
  const a = setup(),
    e = a.enemy('shooter', 0, 14)
  let seen = false
  for (let i = 0; i < 180 && !a.horde.bolts.active.size; i++) {
    a.step()
    seen ||= e.phase === 'windup'
  }
  expect(seen).toBe(true)
  expect(a.horde.bolts.active.size).toBe(1)
  expect(a.damage).toBe(0)
  a.physics.teleport(vec(5, 0.04, 0))
  a.step(80)
  expect(a.damage).toBe(0)
  const b = setup([block('parede', 0, 2, 5, 12, 4, 1)])
  b.horde.bolts.launch(vec(0, 1, 10), vec(0, 1, 0), 20)
  b.step(70)
  expect(b.damage).toBe(0)
  expect(b.horde.bolts.active.size).toBe(0)
})
it('Tank reduz dano frontal e expõe uma região traseira; boss alterna leque e contato', () => {
  const a = setup(),
    e = a.enemy('tank', 0, -7, 'boss')
  e.facing = vec(0, 0, 1)
  const resolver = new DamageResolver(new EventBus())
  function hit(dir: number, weak = false) {
    const action = new DamageAction('teste', 'player', 'sniper')
    return resolver.apply(action, {
      context: {
        time: 0,
        source: action.root,
        impact: {
          position: e.center,
          normal: vec(),
          direction: vec(0, 0, dir),
        },
        penetrationIndex: 0,
      },
      target: e,
      region: weak
        ? { kind: 'weak', id: 'reator', multiplier: 2.5 }
        : { kind: 'body' },
      base: 100,
    })!.applied
  }
  expect(hit(-1)).toBe(40)
  expect(hit(1)).toBe(100)
  expect(hit(1, true)).toBe(250)
  expect([...a.boxes.values()].some((b) => b.region.kind === 'weak')).toBe(true)
  for (let i = 0; i < 200 && !a.horde.bolts.active.size; i++) a.step()
  expect(a.horde.bolts.active.size).toBe(3)
  expect(decide(e, 1, true).attack).toBe('melee')
})
it('Support fortalece aliados visíveis por tempo limitado, sem multiplicar auras sobrepostas', () => {
  const a = setup(),
    ally = a.enemy('tank', 0, 5)
  const support = a.enemy('support', 1, 5)
  a.enemy('support', -1, 5)
  a.step(110)
  expect(ally.buffUntil).toBeGreaterThan(110 / 60)
  expect(support.intent).toBe('retreat')
  const until = ally.buffUntil
  for (const e of [...a.horde.entities.values()])
    if (e !== ally) a.horde.remove(e.id)
  a.step(200)
  expect(ally.buffUntil).toBe(until)
  expect(ally.buffUntil).toBeLessThan(310 / 60)
})
it('seleciona spawns alcançáveis, reproduzíveis e afastados no Pátio Solar', () => {
  function sample() {
    const p = new CapsuleWorld(solarYard),
      h = new Horde(p, solarYard, new Map(), new Random('teste', 'spawns'))
    try {
      const points = []
      for (let i = 0; i < 22; i++) {
        const id = h.spawn(
          { kind: 'tank', rank: i % 10 === 0 ? 'boss' : 'normal' },
          10,
          p.feet,
        )
        expect(id).toBeTruthy()
        const pos = h.entities.get(id!)!.position
        expect(Math.hypot(pos.x - p.feet.x, pos.z - p.feet.z)).toBeGreaterThan(
          9,
        )
        points.push({ ...pos })
        p.world.step()
      }
      return points
    } finally {
      h.dispose()
      p.dispose()
    }
  }
  expect(sample()).toEqual(sample())
})
