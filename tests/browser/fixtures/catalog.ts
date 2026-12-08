import { arenas } from '../../../src/world/arenas/catalog'
import { runContent } from '../../../src/run/content'
import { vec } from '../../../src/shared/math'
import type { Arena } from '../../../src/world/arenas/contracts'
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
  ...runContent.enemies.rusher,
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
if (variant === 'remove') {
  arenas.delete('fixture')
  delete runContent.cards.reserveTest
  delete runContent.enemies.fixture
}
void import('../../../src/main')
