import { arenas } from '../../../src/world/arenas/catalog'
import { runContent } from '../../../src/run/content'
import { vec } from '../../../src/shared/math'
import type { Arena } from '../../../src/world/arenas/contracts'
import { waveTuning } from '../../../src/waves/tuning'
import { meleeIds } from '../../../src/enemies/roster'
import type { EnemyDefinition } from '../../../src/enemies/catalog'
import type { CardDefinition } from '../../../src/roguelike/catalog'

const arena: Arena = {
  name: 'Pista de integração',
  spawn: vec(0, 0.04, 0),
  pads: [],
  blocks: [
    {
      id: 'piso',
      at: vec(0, -0.5, 0),
      size: vec(16, 1, 16),
      finish: 'metal',
      pitch: 0,
    },
  ],
  enemySpawns: [vec(0, 0.045, -5)],
}
const enemy: EnemyDefinition = {
  ...runContent.enemies.perseguidor,
  cost: 6,
  height: 2.4,
  hp: 1,
  decide: () => ({ intent: 'hold' }),
}
const card: CardDefinition = {
  name: 'Reserva',
  rarity: 'Experimental',
  category: 'Fixture',
  max: 1,
  value: 7,
  description: 'Fixture de vida',
  effect: {
    bonuses: (stats, value) => {
      stats.maxHealth += value
    },
  },
}
const canonical = runContent.enemies
runContent.rarities.Experimental = { weight: 1 }
runContent.enemies = { fixture: enemy }
runContent.cards = { reserveTest: card }
arenas.set('fixture', arena)
const variant = new URLSearchParams(location.search).get('variant')
if (variant === 'replace') {
  arenas.set('fixture', { ...arena, name: 'Pista substituta' })
  runContent.cards.reserveTest = { ...card, name: 'Reserva II', value: 13 }
  runContent.enemies.fixture = { ...enemy, hp: 2 }
}
if (variant === 'melees') {
  arenas.set('fixture', {
    ...arena,
    navigation: { spacing: 2.5 },
    blocks: arena.blocks.map((block) => ({ ...block, size: vec(34, 1, 34) })),
    enemySpawns: [-10, -5, 0, 5, 10].map((x) => vec(x, 0.045, -12.5)),
  })
  runContent.waves = {
    ...waveTuning,
    initial: 5,
    prepare: 0.25,
    spawnInterval: 0.15,
  }
  runContent.enemies = Object.fromEntries(
    meleeIds.map((id) => [
      id,
      {
        ...canonical[id],
        cost: 1,
        wave: 1,
        decide: () => ({ intent: 'hold' }),
      } satisfies EnemyDefinition,
    ]),
  )
}
if (variant === 'remove') {
  arenas.delete('fixture')
  delete runContent.cards.reserveTest
  delete runContent.enemies.fixture
}
void import('../../../src/main')
