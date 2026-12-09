import { beforeAll, expect, it, vi } from 'vitest'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { archetypes } from '../src/enemies/catalog'
import { Session } from '../src/core/Session'
import { EventBus } from '../src/core/events'
import { runContent, type RunContent } from '../src/run/content'
import { Scenery } from '../src/rendering/Scenery'
import { HordeView } from '../src/rendering/HordeView'
import { arenas, resolveArena } from '../src/world/arenas/catalog'
import type { Arena } from '../src/world/arenas/contracts'
import { vec } from '../src/shared/math'
import { initPhysics } from '../src/physics/CapsuleWorld'
import { waveTuning } from '../src/waves/tuning'
import { block, dt } from './fixture'
import { idle } from './runFixture'

beforeAll(initPhysics)
const platform: Arena = {
  name: 'Plataforma de teste',
  spawn: vec(0, 0.04, 0),
  blocks: [block('ground', 0, -0.5, 0, 18, 1, 18)],
  pads: [],
  enemySpawns: [vec(0, 0.045, -5)],
}
const tick = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.step(idle, 0, dt)
}

it('adiciona, substitui e remove definições entre runs com onda, disparo, draft, escolha e reset reais', () => {
  const attack = vi.fn(),
    animate = vi.fn(),
    release = vi.fn(),
    onShot = vi.fn(),
    cleanup = vi.fn()
  const content: RunContent = {
    enemies: {
      fixture: {
        ...archetypes.perseguidor,
        cost: 6,
        hp: 1,
        decide: () => ({ intent: 'hold', attack: 'pulse' }),
        attacks: { pulse: attack },
        createVisual: () => ({
          root: new T.Group(),
          animate,
          dispose: release,
        }),
      },
    },
    rarities: { Teste: { weight: 1, boss: true } },
    cards: {
      echo: {
        name: 'Eco',
        description: 'Fixture',
        category: 'Teste',
        rarity: 'Teste',
        value: 10,
        max: 2,
        effect: {
          bonuses: (stats, value, lv) => {
            stats.maxHealth += value * lv
          },
          equip: ({ events }) => {
            const off = events.on('WEAPON_FIRED', onShot)
            return () => {
              off()
              cleanup()
            }
          },
          afterShot: ({ run }) => {
            if (run.build.level('echo')) run.health.heal(1)
          },
        },
      },
    },
  }
  const events = new EventBus(),
    view = new HordeView(new T.Scene())
  arenas.set('fixture', platform)
  const open = () =>
    new Session(
      resolveArena('fixture'),
      events,
      undefined,
      undefined,
      [],
      'fixture',
      content,
    )
  let s = open()
  try {
    tick(s, 180)
    const run = s.run!,
      e = [...run.horde.entities.values()][0]
    expect(e.spec.kind).toBe('fixture')
    expect(e.health).toBe(1)
    expect(attack).toHaveBeenCalled()
    view.draw(run.horde, run.elapsed, 1)
    expect(animate).toHaveBeenCalled()
    const shoot = () =>
      s.step(
        { ...idle, fire: true },
        0,
        dt,
        Math.atan2(e.center.y - s.physics.feet.y - s.eye, 5),
      )
    shoot()
    expect(run.phase).toBe('draft')
    expect(run.kills).toBe(1)
    expect(run.choices).toContain('echo')
    view.draw(run.horde, run.elapsed, 1)
    expect(release).toHaveBeenCalledOnce()
    expect(run.choose('echo', s.player, s.combat.weapon)).toBe(true)
    expect(run.health.max).toBe(110)
    tick(s, 145)
    run.health.damage(5, false)
    const before = run.health.hp
    s.step({ ...idle, fire: true }, 0, dt, 1)
    expect(onShot).toHaveBeenCalledOnce()
    expect(run.health.hp).toBe(before + 1)
    content.enemies.fixture = { ...content.enemies.fixture, hp: 17 }
    content.cards.echo = {
      ...content.cards.echo,
      name: 'Eco II',
      effect: {
        bonuses: (stats) => {
          stats.maxHealth += 13
        },
      },
    }
    s.reset()
    expect(cleanup).toHaveBeenCalledOnce()
    expect(s.run!.health.max).toBe(100)
    tick(s, 120)
    expect([...s.run!.horde.entities.values()][0].health).toBe(17)
    s.step({ ...idle, fire: true }, 0, dt, Math.atan2(0.78 - s.eye, 5))
    expect(s.run!.phase).toBe('draft')
    expect(s.run!.choose('echo', s.player, s.combat.weapon)).toBe(true)
    expect(s.run!.health.max).toBe(113)
    expect(onShot).toHaveBeenCalledOnce()
    delete content.cards.echo
    delete content.enemies.fixture
    arenas.set('fixture', {
      ...platform,
      name: 'Plataforma II',
      spawn: vec(2, 0.04, 0),
    })
    s.dispose()
    s = open()
    expect(s.arena.name).toBe('Plataforma II')
    expect(s.physics.feet.x).toBe(2)
    expect(s.run!.build.acquire('echo')).toBe(false)
    tick(s, 120)
    expect(s.run!.phase).toBe('over')
    expect(s.run!.director.alive).toBe(0)
    expect(s.run!.choices).toEqual([])
    arenas.delete('fixture')
    expect(() => resolveArena('fixture')).toThrow()
  } finally {
    s.dispose()
    view.dispose()
    arenas.delete('fixture')
  }
})

it('encontra um caminho pelo acesso entre dois pisos sobrepostos', () => {
  const arena: Arena = {
    ...platform,
    blocks: [
      block('floor', 0, -0.5, 0, 30, 1, 34),
      block('deck', 0, 3.75, -5, 10, 0.5, 10),
      block('ramp', 0, 1.9, 5, 8, 0.2, Math.hypot(10, 4), Math.atan2(4, 10)),
    ],
  }
  const s = new Session(
    arena,
    new EventBus(),
    undefined,
    undefined,
    [],
    'pisos',
  )
  try {
    const nav = s.run!.horde.nav,
      nodes = nav.reachable.filter((n) => n.at.x === 0 && n.at.z === -5)
    expect(nodes.length).toBe(2)
    const [bottom, top] = nodes.sort((a, b) => a.at.y - b.at.y)
    nav.target(top.at)
    let next = bottom
    const path = [next]
    while (next.next && path.length <= nav.reachable.length) {
      next = next.next
      path.push(next)
    }
    expect(next).toBe(top)
    expect(path.some((n) => n.at.y > 1 && n.at.y < 3)).toBe(true)
  } finally {
    s.dispose()
  }
})

it('encerra onda inviável sem distribuir recompensa e usa colliders independentes dos blocos visuais', () => {
  const arena: Arena = {
    ...platform,
    blocks: [],
    colliders: [
      {
        id: 'base',
        create: () => R.ColliderDesc.cuboid(4, 1, 4).setTranslation(0, -1, 0),
      },
    ],
    navigation: { bounds: { min: vec(-4, -2, -4), max: vec(4, 2, 4) } },
    enemySpawns: [vec(100, 0, 100)],
  }
  const s = new Session(
    arena,
    new EventBus(),
    undefined,
    undefined,
    [],
    'arena',
    { ...runContent, waves: { ...waveTuning, initial: 1 } },
  )
  try {
    tick(s, 130)
    expect(s.physics.contacts.grounded).toBe(true)
    expect(s.run!.phase).toBe('over')
    expect(s.run!.choices).toEqual([])
  } finally {
    s.dispose()
  }
})

it('desmonta iluminação, malhas e textura locais sem descartar recursos de outra camada', () => {
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({ fillRect() {}, fillText() {} }),
    }),
  })
  const parent = new T.Scene(),
    other = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())
  const otherDisposed = vi.fn(),
    localDisposed = vi.fn()
  parent.add(other)
  other.geometry.addEventListener('dispose', otherDisposed)
  try {
    const scenery = new Scenery(parent, {
      ...platform,
      environment: ({ scene }) => {
        const owned = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())
        owned.geometry.addEventListener('dispose', localDisposed)
        scene.add(owned)
        scene.fog = new T.Fog(0xff0000, 1, 10)
        return {}
      },
    })
    expect(parent.fog).toBeInstanceOf(T.Fog)
    scenery.dispose()
    expect(parent.children).toEqual([other])
    expect(otherDisposed).not.toHaveBeenCalled()
    expect(localDisposed).toHaveBeenCalledOnce()
    expect(parent.fog).toBeNull()
  } finally {
    other.geometry.dispose()
    other.material.dispose()
    vi.unstubAllGlobals()
  }
})
