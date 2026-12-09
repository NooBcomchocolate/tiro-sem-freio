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
import { CombatSystem } from '../src/combat/CombatSystem'
import { copySniper } from '../src/config/combat'
import { sealPosition } from '../src/enemies/heroes'
import { block } from './fixture'
import { archetypes, kinds, type Kind, type Rank } from '../src/enemies/catalog'
import type { TargetHitbox } from '../src/combat/hitDetection/contracts'
import { solarYard } from '../src/world/arenas/solarYard'
import { settings, U, meleeIds } from '../src/enemies/roster'
import type { Enemy } from '../src/enemies/Enemy'
import type { DamageReceiver, HitRegion } from '../src/combat/damage/contracts'
import type { Block } from '../src/world/arenas/contracts'
beforeAll(initPhysics)
const cleanup: (() => void)[] = []
afterEach(() => {
  while (cleanup.length) cleanup.pop()!()
})
function setup(
  obstacles: Block[] = [],
  spawn = vec(0, 0.04, 0),
  reflectiveBlocks: string[] = [],
) {
  const arena = {
    name: 'Pista',
    reflectiveBlocks,
    spawn,
    blocks: [block('base', 0, -0.5, 0, 52, 1, 52), ...obstacles],
    pads: [],
  }
  const physics = new CapsuleWorld(arena),
    boxes = new Map<number, TargetHitbox>()
  const events = new EventBus()
  const horde = new Horde(physics, arena, boxes, new Random('path', 'spawn'))
  const resolver = new DamageResolver(events)
  events.on('TARGET_ELIMINATED', ({ entityId }) =>
    horde.eliminateAuxiliary(entityId),
  )
  let serial = 0
  function shot(
    target: DamageReceiver,
    base: number,
    region: HitRegion = { kind: 'body' },
    perfect = 1,
    number = ++serial,
  ) {
    const action = new DamageAction('test:' + number, 'player', 'sniper')
    return resolver.apply(action, {
      target,
      region,
      base,
      context: {
        time: tick / 60,
        source: action.root,
        penetrationIndex: 0,
        impact: { position: vec(), normal: vec(), direction: vec(0, 0, 1) },
        shot: {
          id: number,
          weaponId: 'sniper',
          time: tick / 60,
          ads: false,
          tricks: [],
          movement: {
            speed: 0,
            airborne: false,
            dash: false,
            slide: false,
            sinceWallJump: 0,
          },
          kinetic: 0,
          perfect,
          origin: vec(),
          direction: vec(0, 0, 1),
        },
      },
    })!
  }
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
  const until = (predicate: () => boolean, limit = 720) => {
    for (let i = 0; i < limit && !predicate(); i++) step()
    expect(predicate()).toBe(true)
  }
  return {
    physics,
    until,
    shot,
    events,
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
it('Perseguidor sinaliza antes do contato, respeita recuperação e contorna parede sólida', () => {
  const a = setup([block('divisória', 0, 2, 4, 8, 4, 1)])
  const e = a.enemy('perseguidor', 0, 9)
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
it('Saltador trava o pouso e só causa dano no impacto', () => {
  const a = setup(),
    e = a.enemy('saltador', 0, 2.6)
  a.until(() => e.phase === 'attack')
  const landing = { ...e.marks[0].at }
  expect(a.damage).toBe(0)
  a.physics.teleport(vec(2, 0.04, 0))
  a.step(12)
  expect(e.position.y).toBeGreaterThan(0.6)
  expect(e.marks[0].at).toEqual(landing)
  a.until(() => e.phase === 'recover')
  expect(a.damage).toBe(0)
  expect(e.position.z).toBeCloseTo(landing.z)
})
it('Pipoco sinaliza e o projétil é bloqueado pela primeira parede', () => {
  const a = setup(),
    e = a.enemy('ranger_pipoco', 0, 4.2)
  a.until(() => e.phase === 'windup')
  a.until(() => a.horde.bolts.active.size === 1)
  expect(a.damage).toBe(0)
  a.physics.teleport(vec(5, 0.04, 0))
  a.step(40)
  expect(a.damage).toBe(0)
  const b = setup([block('parede', 0, 2, 3, 12, 4, 0.07)])
  b.horde.bolts.launch(vec(0, 1, 5), vec(0, 1, 0), 20, 0, 700)
  b.step()
  expect(b.damage).toBe(0)
  expect(b.horde.bolts.active.size).toBe(0)
})
it('Couraçado mitiga a placa frontal e preserva dano integral no corpo', () => {
  const a = setup(),
    e = a.enemy('tank_couracado', 0, 6)
  expect(
    a.shot(e, 50, { kind: 'weak', id: 'placa-0', multiplier: 1 }).applied,
  ).toBeCloseTo(22.5)
  expect(a.shot(e, 50).applied).toBe(50)
})
it('Metrônomo acelera aliados elegíveis durante a locomoção', () => {
  const a = setup(),
    ally = a.enemy('tank_couracado', 0, 5)
  const support = a.enemy('suporte_metronomo', 1, 5)
  a.until(() => ally.buffUntil > a.horde.now)
  expect(ally.buffUntil - a.horde.now).toBeCloseTo(2.5)
  expect(support.buffUntil).toBe(0)
})
it('registra exatamente seis grupos de cinco e mantém os IDs dos melees existentes', () => {
  expect(kinds).toHaveLength(30)
  for (const group of ['melee', 'mage', 'ranger', 'suporte', 'tank', 'heroi'])
    expect(
      Object.values(archetypes)
        .filter((d) => d.group === group)
        .map((d) => d.slot),
    ).toEqual([0, 1, 2, 3, 4])
  expect(meleeIds).toContain('perseguidor')
  expect(meleeIds).toContain('saltador')
  for (const id of ['rusher', 'leaper', 'shooter', 'support', 'tank'])
    expect(archetypes[id]).toBeUndefined()
})
it.each([
  [meleeIds[0], 1.08, 8],
  [meleeIds[1], 3.1, 17],
  [meleeIds[2], 2.8, 14],
  [meleeIds[3], 1.9, 12],
  [meleeIds[4], 1.13, 7],
  ['mage_pavio', 3.2, 10],
  ['mage_riscador', 3.3, 12],
  ['mage_caldeirao', 3.6, 5],
  ['mage_cartografo', 4.0, 13],
  ['mage_eclipse', 4.5, 12],
  ['ranger_pipoco', 3.9, 8],
  ['ranger_rajada', 3.9, 6],
  ['ranger_estilhaco', 2.6, 12],
  ['ranger_vigia', 5.9, 18],
  ['ranger_prisma', 4.7, 10],
  ['tank_couracado', 1.0, 11],
  ['tank_bastiao', 1.06, 12],
  ['tank_trator', 2.1, 14],
  ['tank_contrapeso', 1.45, 16],
  ['tank_muralha', 1.8, 18],
] as const)(
  '%s executa o evento ofensivo com dano canônico',
  (id, z, expected) => {
    const a = setup(),
      e = a.enemy(id, 0, z)
    if (id === 'mage_cartografo') {
      a.until(() => e.phase === 'windup')
      a.physics.teleport(vec(0.96, 0.04, 0))
    }
    a.until(() => a.hits.length > 0)
    expect(a.damage).toBeCloseTo(expected)
    expect(e.attacks).toBeGreaterThan(0)
  },
)
it('compara feixe, barreira, troca atômica e drone de suporte', () => {
  for (const id of [
    'suporte_remendo',
    'suporte_casulo',
    'suporte_porteiro',
    'suporte_maestro',
  ]) {
    const a = setup()
    const ally = a.enemy('tank_couracado', 0, 3.8)
    const e = a.enemy(id, 1.9, 4.1)
    ally.health *= 0.42
    const before = ally.health
    if (id === 'suporte_casulo') {
      ally.phase = 'recover'
      ally.timer = 4
    }
    const predicates: Record<string, () => boolean> = {
      suporte_remendo: () => ally.health > before,
      suporte_casulo: () => !!ally.barrier,
      suporte_porteiro: () => e.position.x < ally.position.x,
      suporte_maestro: () =>
        [...a.horde.objects.values()].some((obj) => obj.kind === 'drone'),
    }
    a.until(predicates[id])
    expect(e.attacks).toBeGreaterThan(0)
    a.horde.remove(e.id)
    expect(ally.barrier).toBeUndefined()
    expect(a.horde.objects.size).toBe(0)
  }
})
it('Duelista alterna os cortes e estoca, mas encerra a sequência quando o alvo escapa', () => {
  const a = setup(),
    e = a.enemy('duelista', 0, 1.01)
  a.until(() => a.hits.length === 3)
  expect(a.damage).toBe(27)
  expect(e.attacks).toBe(1)
  const b = setup(),
    other = b.enemy('duelista', 0, 1.01)
  b.until(() => b.hits.length === 1)
  b.physics.teleport(vec(0, 0.04, -8))
  b.until(() => other.phase === 'recover')
  expect(b.damage).toBe(7)
})
it('Muralha quebra cada placa separadamente, sem regenerar a proteção', () => {
  const a = setup(),
    e = a.enemy('tank_muralha', 0, 4)
  const region = { kind: 'weak' as const, id: 'placa-0', multiplier: 1 }
  expect(a.shot(e, 100, region).applied).toBe(55)
  expect(e.guarded).toEqual([0, settings.tank.gates[1]])
  a.step(120)
  expect(e.guarded).toEqual([0, settings.tank.gates[1]])
  expect(a.shot(e, 25).applied).toBe(25)
})
it('Trinca exige selos e disparos distintos e bloqueia o próprio disparo de abertura', () => {
  const a = setup(),
    e = a.enemy('heroi_trinca', 0, 4, 'boss')
  const seal = (i: number) => ({
    kind: 'weak' as const,
    id: 'selo-' + i,
    multiplier: 1,
  })
  expect(a.shot(e, 300, seal(0)).applied).toBe(0)
  expect(e.encounter?.progress.count).toBe(0)
  a.shot(e, 300, seal(0), 1.4, 10)
  a.shot(e, 300, seal(1), 1.4, 10)
  expect(e.encounter?.progress.count).toBe(1)
  a.shot(e, 300, seal(1), 1.4, 11)
  a.shot(e, 300, seal(2), 1.4, 12)
  expect(e.encounter?.state).toBe('exposed')
  expect(a.shot(e, 100, { kind: 'body' }, 1.4, 12).applied).toBe(0)
  expect(a.shot(e, 100).applied).toBe(100)
  a.step(Math.ceil(60 * (settings.hero.expose[0] + settings.hero.reset[0])) + 3)
  expect(e.encounter?.state).toBe('armored')
  expect(e.encounter?.progress.count).toBe(0)
})
it('Marechal exige mortes confirmadas dos lacaios e recria os vínculos', () => {
  const a = setup(),
    e = a.enemy('heroi_marechal', 0, 4, 'boss')
  const links = () =>
    [...a.horde.entities.values()].filter((x) => x.owner === e.id)
  a.until(() => links().length === 3)
  expect(a.shot(e, 100).applied).toBe(0)
  for (const ally of links()) a.shot(ally, 500)
  expect(e.encounter?.state).toBe('exposed')
  a.until(() => links().length === 3)
  a.horde.remove(e.id)
  expect(a.horde.entities.size).toBe(0)
  expect(a.boxes.size).toBe(0)
})
it('Rebatedor só avança ao colidir com dois pilares distintos', () => {
  const a = setup(),
    e = a.enemy('heroi_rebatedor', 0, 5, 'boss')
  a.until(() => a.horde.objects.size === 2)
  const pillars = [...a.horde.objects.values()]
  for (let i = 0; i < 2; i++) {
    const object = pillars[i]
    const at = vec(object.at.x - 3.2, 0.04, object.at.z)
    a.horde.space.teleport(e, at)
    a.physics.teleport(vec(object.at.x - 1.1, 0.04, object.at.z))
    e.phase = 'move'
    e.ready = 0
    e.think = 0
    a.until(() => e.phase === 'attack')
    a.physics.teleport(vec(object.at.x - 1.1, 0.04, object.at.z + 2.2))
    a.until(() => object.used)
    expect(e.encounter?.progress.count).toBe(i + 1)
  }
  expect(e.encounter?.state).toBe('exposed')
})
it('Ampulheta abre âncoras alternadas e rejeita dano fora da janela', () => {
  const a = setup(),
    e = a.enemy('heroi_ampulheta', 0, 4.4, 'boss')
  a.until(() => a.horde.objects.size === 2)
  for (let i = 0; i < 2; i++) {
    const obj = [...a.horde.objects.values()][0]
    expect(a.shot(obj, 100).applied).toBe(0)
    a.until(() => obj.openUntil > a.horde.now)
    a.shot(obj, 100)
    expect(e.encounter?.progress.count).toBe(i + 1)
  }
  expect(e.encounter?.state).toBe('exposed')
})
it('Regente anuncia três pulsos, expira o fusível e reinicia até o jogador acertar', () => {
  const a = setup(),
    e = a.enemy('heroi_regente', 0, 4.7, 'boss')
  a.until(() => e.marks.length === 3)
  expect(e.marks.map((m) => m.order)).toEqual([1, 2, 3])
  a.until(() => [...a.horde.objects.values()].some((o) => o.kind === 'fuse'))
  const first = [...a.horde.objects.values()][0]
  a.until(() => !a.horde.objects.has(first.id))
  expect(e.encounter?.state).toBe('armored')
  a.until(() => a.horde.objects.size === 1)
  a.shot([...a.horde.objects.values()][0], 100)
  expect(e.encounter?.progress.count).toBe(4)
  expect(e.encounter?.state).toBe('exposed')
})
it('limita a dois avisos grandes e cancela o aviso ao remover a fonte', () => {
  const a = setup()
  const enemies: Enemy[] = [0, -1, 1].map((x) => a.enemy('mage_pavio', x, 3.1))
  a.until(() => enemies.filter((e) => e.phase === 'windup').length === 2)
  const source = enemies.find((e) => e.phase === 'windup')!
  a.horde.remove(source.id)
  a.until(
    () =>
      enemies.filter((e) => e !== source && e.phase === 'windup').length === 2,
  )
})
it('as cinco esferas de Estilhaço compartilham uma única ação de dano', () => {
  const a = setup(),
    e = a.enemy('ranger_estilhaco', 0, 2.55)
  a.until(() => e.phase === 'recover')
  expect(a.horde.bolts.active.size).toBe(5)
  a.step(10)
  expect(a.damage).toBe(12)
})
it('cada poça dura quatro pulsos sem somar dano com a segunda fonte', () => {
  const a = setup(),
    one = a.enemy('mage_caldeirao', -0.7 * U, 3),
    two = a.enemy('mage_caldeirao', 0.7 * U, 3)
  a.until(() => a.horde.hazards.size === 2)
  a.horde.remove(one.id)
  a.horde.remove(two.id)
  a.step(125)
  expect(a.damage).toBe(20)
  expect(a.horde.hazards.size).toBe(0)
})
it('Prisma calcula a reflexão numa face marcada e acerta pelo segmento refletido', () => {
  const a = setup(
    [block('espelho', 2.05, 2, 1.6, 0.1, 4, 6)],
    vec(0, 0.04, 0),
    ['espelho'],
  )
  const prism = a.enemy('ranger_prisma', 0, 3.4)
  const collider = a.physics.surfaceId.bind(a.physics)
  a.until(() => prism.phase === 'windup')
  const reflected = prism.ricochet!
  expect(collider(reflected.handle)).toBe('espelho')
  expect(prism.marks).toHaveLength(2)
  a.until(() => a.damage > 0)
  expect(a.damage).toBe(15)
})
it('projétil de recarga perfeita atinge os três volumes reais do Trinca', () => {
  const a = setup(),
    e = a.enemy('heroi_trinca', 0, 4, 'boss')
  e.facing = vec(0, 0, -1)
  e.sync()
  a.physics.world.step()
  const weapon = copySniper()
  const combat = new CombatSystem(a.physics, a.boxes, a.events, weapon)
  cleanup.push(() => combat.dispose())
  const origin = vec(0, 1.61, 0)
  function fire(at: ReturnType<typeof vec>) {
    const d = vec(at.x - origin.x, at.y - origin.y, at.z - origin.z)
    const n = Math.hypot(d.x, d.y, d.z)
    combat.fire(
      { speed: 0, airborne: false, dash: false, slide: false },
      { origin, direction: vec(d.x / n, d.y / n, d.z / n) },
      false,
    )
  }
  fire(sealPosition(e, 0))
  expect(e.encounter?.progress.count).toBe(0)
  for (let i = 0; i < 3; i++) {
    const reload = combat.time + 0.1
    combat.weapon.update(reload, 0.1, false, true)
    combat.time = reload + weapon.reload.duration * 0.72
    combat.weapon.update(combat.time, 1 / 60, false, true)
    fire(sealPosition(e, i))
    expect(combat.lastTrace?.shot.perfect).toBeGreaterThan(1)
    expect(e.encounter?.progress.count).toBe(i + 1)
    a.physics.world.step()
  }
  expect(e.encounter?.state).toBe('exposed')
  expect(e.health).toBe(e.max)
})
it('painel do Bastião barra a trajetória até quebrar e repassa apenas o excedente', () => {
  const a = setup(),
    e = a.enemy('tank_bastiao', 0, 1.1)
  a.until(() => a.horde.objects.size === 1)
  const panel = [...a.horde.objects.values()][0]
  a.physics.world.step()
  const weapon = copySniper()
  weapon.damage = 40
  weapon.penetration = 1
  const combat = new CombatSystem(a.physics, a.boxes, a.events, weapon)
  cleanup.push(() => combat.dispose())
  const ray = { origin: vec(0, 0.93, -0.4), direction: vec(0, 0, 1) }
  const movement = { speed: 0, airborne: false, dash: false, slide: false }
  combat.fire(movement, ray, false)
  expect(panel.health).toBe(25)
  expect(e.health).toBe(e.max)
  expect(combat.lastTrace?.targets.map((t) => t.entityId)).toEqual([panel.id])
  combat.time = 1
  combat.fire(movement, ray, false)
  expect(a.horde.objects.size).toBe(0)
  expect(e.health).toBe(e.max - 15)
})
it('seleciona spawns alcançáveis, reproduzíveis e afastados no Pátio Solar', () => {
  function sample() {
    const p = new CapsuleWorld(solarYard),
      h = new Horde(p, solarYard, new Map(), new Random('teste', 'spawns'))
    try {
      const points = []
      for (let i = 0; i < 22; i++) {
        const id = h.spawn(
          { kind: 'tank_couracado', rank: 'normal' },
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
