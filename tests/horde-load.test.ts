import { beforeAll, expect, it } from 'vitest'
import { initPhysics, CapsuleWorld } from '../src/physics/CapsuleWorld'
import { solarYard } from '../src/world/arenas/solarYard'
import { Horde } from '../src/enemies/Horde'
import { Random } from '../src/run/Random'
import { archetypes, kinds } from '../src/enemies/catalog'
beforeAll(initPhysics)
const fieldRoster = kinds.filter((id) => !archetypes[id].boss)
it('mantém e libera 96 hostis no mesmo mundo sem teto de entidades', () => {
  const physics = new CapsuleWorld(solarYard),
    boxes = new Map()
  const horde = new Horde(
    physics,
    solarYard,
    boxes,
    new Random('pressão', 'spawn'),
  )
  try {
    const samples: number[] = []
    for (let i = 0; i < 96; i++) {
      const p = horde.nav.reachable[(i * 71) % horde.nav.reachable.length].at
      horde.create(
        { kind: fieldRoster[i % fieldRoster.length], rank: 'normal' },
        16,
        p,
      )
    }
    for (let i = 0; i < 360; i++) {
      const start = performance.now()
      physics.world.step()
      horde.step(1 / 60, i / 60, () => {})
      if (i >= 60) samples.push(performance.now() - start)
    }
    expect(horde.entities.size).toBe(96)
    for (const e of horde.entities.values())
      expect(e.position.y).toBeGreaterThan(-1)
    samples.sort((a, b) => a - b)
    console.info(
      '96 hostis · mundo + IA · mediana/P95 (ms)',
      samples[150].toFixed(2),
      samples[285].toFixed(2),
    )
  } finally {
    horde.dispose()
    expect(boxes.size).toBe(0)
    physics.dispose()
  }
})
it('recicla vidas e projéteis por dez minutos de tempo simulado', () => {
  const physics = new CapsuleWorld(solarYard),
    boxes = new Map()
  const horde = new Horde(
    physics,
    solarYard,
    boxes,
    new Random('longa', 'spawn'),
  )
  let spawned = 0
  try {
    for (let tick = 0; tick < 36000; tick++) {
      if (tick % 90 === 0) {
        if (horde.entities.size >= 16)
          horde.remove(horde.entities.keys().next().value!)
        const id = horde.spawn(
          { kind: fieldRoster[spawned % fieldRoster.length], rank: 'normal' },
          14,
          physics.feet,
        )
        if (id) spawned++
      }
      physics.world.step()
      horde.step(1 / 60, tick / 60, () => {})
    }
    expect(spawned).toBe(400)
    expect(horde.entities.size).toBe(16)
    const expected = new Set([
      ...horde.entities.keys(),
      ...horde.objects.keys(),
    ])
    for (const box of boxes.values())
      expect(expected.has(box.target.id)).toBe(true)
    expect(boxes.size).toBeLessThanOrEqual(
      horde.entities.size * 10 + horde.objects.size,
    )
    for (const bolt of horde.bolts.active) expect(bolt.life).toBeGreaterThan(0)
  } finally {
    horde.dispose()
    expect(boxes.size).toBe(0)
    expect(horde.bolts.active.size).toBe(0)
    physics.dispose()
  }
}, 60000)
