import type { CardEffect } from './effects'
import { DamageAction } from '../combat/damage/DamageResolver'
import { draftTuning as tuning } from './tuning'

export const shockwave: CardEffect = {
  impactOrder: 0,
  beginShot:
    ({ run }, { action }, value, level) =>
    (hit) => {
      if (!hit.eliminated || hit.region.kind !== 'head') return
      const source = action.secondary(hit.context.source, 'shockwave')
      if (!source) return
      const from = hit.context.impact.position
      for (const target of run.horde.visibleNeighbors(from, tuning.shockRadius))
        run.effects.hit(action, source, from, target, value * level)
    },
}
export const ricochet: CardEffect = {
  impactOrder: 1,
  beginShot: ({ run }, { action, impacts }, value, level) => {
    let remaining = level * value
    const struck = new Set(impacts.map((i) => i.entityId))
    return (hit) => {
      if (!remaining) return
      const from = hit.context.impact.position,
        source = action.secondary(hit.context.source, 'ricochet')
      if (!source) return
      for (const target of run.horde.visibleNeighbors(
        from,
        tuning.ricochetRadius,
      )) {
        if (struck.has(target.id)) continue
        struck.add(target.id)
        run.effects.hit(
          action,
          source,
          from,
          target,
          hit.factors.beforeDefense *
            tuning.retention[Math.min(level, tuning.retention.length) - 1],
        )
        if (--remaining <= 0) break
      }
    }
  },
}
export function slideImpact(): CardEffect {
  let ready = 0,
    sequence = 0
  return {
    slide({ run, feedback }, at, speed, amount) {
      if (speed < tuning.impactSpeed || run.effects.now < ready) return false
      const targets = run.horde.visibleNeighbors(at, tuning.impactRadius)
      if (!targets.length) return false
      const action = new DamageAction('slide:' + ++sequence, 'player', 'slide')
      const source = action.secondary(action.root, 'impact')!
      ready = run.effects.now + tuning.impactCooldown
      for (const target of targets)
        run.effects.hit(action, source, at, target, amount)
      feedback('Impacto Cinético')
      return true
    },
  }
}
