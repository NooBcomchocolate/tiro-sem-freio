import { draftTuning } from './tuning'
import { shockwave, ricochet, slideImpact } from './specialEffects'
import { add, reduce, type CardEffect } from './effects'
export type Rarity = 'Comum' | 'Rara' | 'Épica' | 'Lendária'
export type Category =
  'Mobilidade' | 'Combate' | 'Sobrevivência' | 'Transformação'
function card(
  effect: CardEffect | (() => CardEffect),
  name: string,
  category: Category,
  rarity: Rarity,
  max: number,
  value: number,
  description: string,
) {
  return { effect, name, category, rarity, max, value, description }
}
export const cards: Record<string, ReturnType<typeof card>> = {
  thruster: card(
    add('charges'),
    'Propulsor',
    'Mobilidade',
    'Rara',
    2,
    1,
    '+1 carga de Dash.',
  ),
  speed: card(
    add('speed'),
    'Hipervelocidade',
    'Mobilidade',
    'Comum',
    4,
    0.15,
    '+15% ao teto de velocidade base.',
  ),
  jump: card(
    add('jumps'),
    'Salto Aéreo',
    'Mobilidade',
    'Épica',
    2,
    1,
    '+1 salto aéreo.',
  ),
  friction: card(
    reduce('drag'),
    'Atrito Zero',
    'Mobilidade',
    'Comum',
    4,
    0.15,
    'Reduz em 15% o atrito restante no solo, ar e slide.',
  ),
  recharge: card(
    reduce('recharge'),
    'Recarga Cinética',
    'Mobilidade',
    'Rara',
    4,
    0.2,
    'Reduz em 20% o tempo restante por carga de Dash.',
  ),
  caliber: card(
    add('damage'),
    'Calibre Pesado',
    'Combate',
    'Comum',
    5,
    0.15,
    '+15% ao dano base da sniper.',
  ),
  ricochet: card(
    ricochet,
    'Ricochete',
    'Combate',
    'Épica',
    3,
    1,
    '+1 alvo próximo. Retenção de 50%, 60% e 70% por nível.',
  ),
  trigger: card(
    add('rate'),
    'Gatilho Rápido',
    'Combate',
    'Comum',
    4,
    0.2,
    '+20% à cadência base.',
  ),
  precision: card(
    add('critical'),
    'Precisão Letal',
    'Combate',
    'Rara',
    4,
    0.5,
    '+0,5 ao multiplicador de headshot.',
  ),
  pierce: card(
    add('penetration'),
    'Perfuração',
    'Combate',
    'Rara',
    3,
    1,
    'Atravessa +1 alvo por disparo.',
  ),
  vitality: card(
    {
      ...add('maxHealth'),
      acquired: ({ run }, value) => run.health.heal(value),
    },
    'Vitalidade',
    'Sobrevivência',
    'Comum',
    4,
    25,
    '+25 à vida atual e máxima.',
  ),
  vampire: card(
    add('killHeal'),
    'Vampirismo',
    'Sobrevivência',
    'Rara',
    3,
    2,
    '+2 HP por eliminação elegível.',
  ),
  armor: card(
    reduce('damageTaken'),
    'Blindagem',
    'Sobrevivência',
    'Comum',
    4,
    0.1,
    'Reduz o dano restante em 10%.',
  ),
  shield: card(
    add('shield'),
    'Escudo Cinético',
    'Sobrevivência',
    'Épica',
    1,
    1,
    'Bloqueia dano de ataques durante o Dash.',
  ),
  revive: card(
    add('reviveHealth'),
    'Segunda Chance',
    'Sobrevivência',
    'Lendária',
    1,
    45,
    'Sobreviva a um golpe fatal com 45 HP uma vez.',
  ),
  shock: card(
    shockwave,
    'Shockwave',
    'Transformação',
    'Lendária',
    3,
    40,
    'Headshot fatal causa +40 de dano em área por nível.',
  ),
  overdrive: card(
    {
      headshot: ({ player, feedback }) => {
        player().dash.restoreOne()
        feedback('Overdrive')
      },
    },
    'Overdrive',
    'Transformação',
    'Épica',
    1,
    1,
    'Um headshot restaura uma carga de Dash.',
  ),
  impact: card(
    slideImpact,
    'Impacto Cinético',
    'Transformação',
    'Lendária',
    3,
    65,
    'Slide a 25 m/s causa +65 de dano em área por nível.',
  ),
  ghost: card(
    {
      kill: ({ weapon, feedback }, head) => {
        if (head) {
          weapon.refund(1)
          feedback('Munição Fantasma')
        }
      },
    },
    'Munição Fantasma',
    'Transformação',
    'Épica',
    1,
    1,
    'Headshot fatal devolve uma bala.',
  ),
  perfect: card(
    {
      ...add('perfectRate'),
      perfect: ({ run, feedback }) => {
        run.effects.boostUntil = run.effects.now + draftTuning.perfectDuration
        feedback('Recarga Perfeita')
      },
    },
    'Recarga Perfeita',
    'Transformação',
    'Rara',
    3,
    0.25,
    'Recarga perfeita concede +25% de cadência por nível durante 4 s.',
  ),
}
export interface CardDefinition {
  name: string
  category: string
  rarity: string
  max: number
  value: number
  description: string
  effect: CardEffect | (() => CardEffect)
}
export type CardId = string
export const cardIds = Object.keys(cards) as CardId[]
export { draftTuning } from './tuning'
export interface RarityRule {
  weight: number
  waveBonus?: number
  boss?: boolean
}
export const rarities: Record<string, RarityRule> = {
  Comum: { weight: 50 },
  Rara: { weight: 30 },
  Épica: { weight: 15, boss: true },
  Lendária: { weight: 5, boss: true },
}
