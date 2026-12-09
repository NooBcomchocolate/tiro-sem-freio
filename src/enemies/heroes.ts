import R from '@dimforge/rapier3d-compat'
import type { DamageModifier } from '../combat/damage/contracts'
import { vec, type Vec3 } from '../shared/math'
import {
  active,
  aim,
  castPoint,
  charge,
  direction,
  impact,
  offset,
  planar,
  sequence,
  sector,
  sweepSector,
  warningArc,
  type AttackContext,
} from './attacks'
import type { ExtraRegion } from './armor'
import { minionBehavior } from './behaviors'
import type { EnemyDefinition } from './catalog'
import type { Enemy } from './Enemy'
import type { Horde } from './Horde'
import { above } from './Navigation'
import { salvo, shotWarning } from './rangers'
import { damage, HP, palettes, rad, settings, U, V } from './roster'

const h = settings.hero
const objectives = [
  'Selos de recarga perfeita',
  'Vínculos restantes',
  'Pilares energizados',
  'Âncoras destruídas',
  'Pulsos / fusível',
]
const total = [3, h.links, 2, 2, 4]
const minion: EnemyDefinition = {
  hp: 0.55 * HP,
  cost: 1,
  wave: 1,
  speed: 0.7 * V,
  range: 0.31 + 0.6 * U,
  windup: 0.35,
  interval: 0.75,
  recovery: 0.35,
  damage: damage(6),
  radius: 0.31,
  height: 0.98,
  color: palettes.heroi[1],
  standardLegs: true,
  decide: minionBehavior,
  attacks: {
    primary: (c) => sector(c, rad(90), c.enemy.definition.range, 0.1),
  },
}

export class Encounter {
  state: 'armored' | 'exposed' | 'restoring' = 'armored'
  private until = 0
  private ids = new Set<string>()
  private seals = new Set<string>()
  private shots = new Set<number>()
  private hitPillars = new Set<number>()
  private count = 0
  private alternating = 0
  private fuse?: string
  private points: Vec3[] = []
  private initialized = false
  private retry = 0
  constructor(
    private e: Enemy,
    private horde: Horde,
    readonly slot = e.definition.slot!,
  ) {}

  get canAttack() {
    return (
      this.state === 'armored' && this.initialized && this.fuse === undefined
    )
  }
  get progress() {
    const label = objectives[this.slot]
    return {
      label,
      state: this.state,
      count: this.slot === 1 ? h.links - this.count : this.count,
      total: total[this.slot],
      time: Math.max(0, this.until - this.horde.now),
    }
  }
  get links() {
    return this.slot === 1 ? this.ids : []
  }
  get focus(): Vec3 | undefined {
    if (this.slot === 3) {
      const anchors = [...this.ids]
      return this.horde.objects.get(anchors[this.alternating % anchors.length])?.at
    }
    if (this.slot === 4) {
      if (this.fuse) return this.horde.objects.get(this.fuse)?.at
      if (this.points.length) return vec(
        this.points.reduce((sum, point) => sum + point.x, 0) / this.points.length,
        this.points[0].y,
        this.points.reduce((sum, point) => sum + point.z, 0) / this.points.length,
      )
    }
  }
  get fuseActive() {
    return this.slot === 4 && !!this.fuse
  }
  sealLive(id: string) {
    return this.state === 'armored' && !this.seals.has(id)
  }

  private expose(shot?: number, action?: string) {
    this.state = 'exposed'
    this.until = this.horde.now + h.expose[this.slot]
    this.e.blockedShot = shot
    this.e.blockedAction = action
    this.e.slow = 0.5
    this.e.phase = 'move'
    this.e.intent = 'orbit'
    this.e.think = 0
    this.horde.cancelAttack(this.e)
    this.horde.signal(this.e, 'expose')
    this.e.sync()
  }
  claimSeal(id: string, shot: number, action?: string) {
    if (!this.sealLive(id) || this.shots.has(shot)) return
    this.shots.add(shot)
    this.seals.add(id)
    this.count++
    this.horde.signal(this.e, 'pulse', this.count)
    if (this.count >= total[0]) this.expose(shot, action)
    else this.e.sync()
  }
  eliminated(id: string) {
    if (this.state !== 'armored') return
    if (id === this.fuse) {
      this.fuse = undefined
      this.count = total[4]
      this.expose()
    } else if (this.ids.delete(id) && (this.slot === 1 || this.slot === 3)) {
      this.horde.signal(this.e, 'break', this.count)
      if (++this.count >= total[this.slot]) this.expose()
    }
  }
  hitPillar(handle: number) {
    const pillar = [...this.horde.objects.values()].find(
      (o) =>
        o.owner === this.e.id &&
        o.kind === 'pillar' &&
        o.solid?.handle === handle,
    )
    if (!pillar || this.hitPillars.has(handle)) return
    pillar.used = true
    this.hitPillars.add(handle)
    this.horde.signal(this.e, 'pulse', this.count)
    if (++this.count >= total[2]) this.expose()
  }
  openAnchor() {
    const anchors = [...this.ids]
    const id =
      anchors.length === 2 ? anchors[this.alternating++ % 2] : anchors[0]
    const obj = this.horde.objects.get(id)
    if (obj) obj.openUntil = this.horde.now + h.anchor[1]
    this.horde.signal(this.e, 'pulse', this.alternating)
  }

  prepareRegent(c: AttackContext) {
    const [radius, gap] = h.conductor
    const at = castPoint(c)
    if (!at) return false
    const points = [at]
    for (let i = 0; i < 2; i++) {
      const next = this.horde.space.nearPoint(at, gap, 0.3, points)
      if (!next || planar(next, at) > 7 * U) return false
      points.push(next)
    }
    this.points = points
    this.count = 0
    this.e.marks = points.map((position, i) => ({
      at: position,
      radius,
      order: i + 1,
      tone: 'danger',
    }))
    return true
  }

  conduct(c: AttackContext) {
    const [radius, , first, second, third] = h.conductor
    const pulse = (next: AttackContext, i: number) => {
      impact(next, this.points[i], radius)
      this.count = i + 1
      this.horde.signal(this.e, 'pulse', i)
      this.e.marks = this.e.marks
        .map((mark) =>
          mark.order === i + 1 ? { ...mark, tone: 'active' as const } : mark,
        )
        .filter((mark) => mark.order! >= i + 1)
      if (i !== 2) return
      const sorted = this.points
        .slice(0, 2)
        .sort((a, b) => planar(a, next.target) - planar(b, next.target))
      const point =
        sorted.find((at) =>
          this.horde.nav.visible(next.target, above(at, 0.55)),
        ) ?? this.horde.space.nearPoint(next.target, U, 0.3)
      this.e.marks = []
      if (!point) return
      const [hp, hitRadius, life] = h.fuse
      this.fuse = this.horde.addObject(
        this.e,
        'fuse',
        above(point, 0.55),
        vec(hitRadius * 2, hitRadius * 2, hitRadius * 2),
        hp,
        0,
        next.now + life,
      ).id
      this.e.ready = next.now + life + this.e.definition.interval!
    }
    pulse(c, 0)
    return sequence(this.e, [second - first, third - first], (next, i) =>
      pulse(next, i + 1),
    )
  }

  private setup() {
    if (this.slot === 0 || this.slot === 4) return true
    const points: Vec3[] = []
    const origin = this.e.position
    for (let i = 0; i < total[this.slot]; i++) {
      const point = this.horde.space.nearPoint(
        origin,
        1.5 * U,
        this.slot === 2 ? 0.52 : 0.34,
        points,
      )
      if (!point) return false
      points.push(point)
    }
    for (const point of points) {
      if (this.slot === 1) this.addMinion(point)
      if (this.slot === 2)
        this.ids.add(
          this.horde.addObject(
            this.e,
            'pillar',
            above(point, 1),
            vec(0.66, 2, 0.66),
            Infinity,
          ).id,
        )
      if (this.slot === 3)
        this.ids.add(
          this.horde.addObject(
            this.e,
            'anchor',
            above(point, 0.47),
            vec(0.6, 0.94, 0.6),
            h.anchor[0],
          ).id,
        )
    }
    return true
  }
  private addMinion(point: Vec3) {
    const ally = this.horde.create(
      { kind: 'lacaio_marechal', rank: 'normal' },
      this.e.wave,
      point,
      minion,
      this.e.id,
    )
    this.ids.add(ally.id)
  }
  tick(now: number) {
    if (this.fuse && !this.horde.objects.has(this.fuse)) {
      this.fuse = undefined
      this.count = 0
    }
    if (this.e.phase === 'spawn' && this.e.timer > 0) return
    if (this.state === 'exposed' && now + 1e-8 >= this.until) {
      this.state = 'restoring'
      this.until = now + h.reset[this.slot]
      this.dispose()
      this.count = 0
      this.seals.clear()
      this.shots.clear()
      this.hitPillars.clear()
      this.alternating = 0
      this.initialized = false
      this.horde.signal(this.e, 'warn')
    }
    if (this.state === 'restoring' && now + 1e-8 >= this.until) {
      this.state = 'armored'
      this.e.slow = 1
      this.e.blockedShot = undefined
      this.e.blockedAction = undefined
    }
    if (this.state === 'armored' && !this.initialized && now >= this.retry) {
      this.initialized = this.setup()
      this.retry = now + 0.35
    }
    if (this.slot === 1 && this.state === 'armored' && now >= this.retry) {
      this.retry = now + 0.55
      for (const id of [...this.ids]) {
        const ally = this.horde.entities.get(id)
        if (
          ally &&
          (ally.health <= 0 ||
            (ally.stuck < 0.35 && ally.position.y >= -5 && !ally.detour))
        )
          continue
        const at = this.horde.space.nearPoint(
          this.e.position,
          1.5 * U,
          ally?.radius ?? minion.radius,
        )
        if (at && ally) this.horde.space.teleport(ally, at)
        else if (at) {
          this.ids.delete(id)
          this.addMinion(at)
        }
      }
    }
  }
  dispose() {
    for (const id of this.ids) {
      this.horde.remove(id)
      this.horde.removeObject(id)
    }
    if (this.fuse) this.horde.removeObject(this.fuse)
    this.ids.clear()
    this.fuse = undefined
    this.points = []
    for (const hazard of this.horde.hazards)
      if (hazard.owner === this.e.id) this.horde.hazards.delete(hazard)
    for (const bolt of this.horde.bolts.active)
      if (bolt.owner === this.e.id) this.horde.bolts.active.delete(bolt)
  }
}

export const createEncounter = (e: Enemy, horde: Horde) =>
  new Encounter(e, horde)
export function sealPosition(e: Enemy, i: number) {
  const side = vec(e.facing.z, 0, -e.facing.x)
  return i === 2
    ? offset(above(e.position, e.height * 0.97), e.facing, 0.14)
    : offset(
        offset(above(e.position, e.height * 0.74), e.facing, e.radius * 0.57),
        side,
        e.radius * (i ? 0.92 : -0.92),
      )
}
export function heroRegions(e: Enemy): ExtraRegion[] {
  if (e.definition.slot !== 0) return []
  return [0, 1, 2].map((i) => ({
    shape: R.ColliderDesc.ball(h.seals),
    region: { kind: 'weak', id: 'selo-' + i, multiplier: 1 },
    position: () => sealPosition(e, i),
    enabled: () => e.encounter?.sealLive('selo-' + i) ?? true,
  }))
}
export function heroDefense(e: Enemy): DamageModifier[] {
  return [
    {
      id: 'núcleo-blindado',
      priority: 0,
      apply: (amount, c) => {
        const encounter = e.encounter
        if (!encounter) return 0
        if (encounter.state === 'exposed')
          return (c.shot && c.shot.id === e.blockedShot) ||
            c.source.actionId === e.blockedAction
            ? 0
            : amount
        if (
          encounter.slot === 0 &&
          c.source.actorId === 'player' &&
          c.source.depth === 0 &&
          c.shot &&
          c.shot.perfect > 1 &&
          c.region?.kind === 'weak' &&
          c.region.id.startsWith('selo-')
        )
          encounter.claimSeal(c.region.id, c.shot.id, c.source.actionId)
        return 0
      },
    },
  ]
}

export function prepareHero(c: AttackContext) {
  const { enemy: e, target, horde } = c,
    encounter = e.encounter!
  aim(e, target)
  if (encounter.slot === 0)
    shotWarning(
      c,
      settings.projectile.seals,
      settings.projectile.trinca[2],
      settings.projectile.trinca[1],
    )
  if (encounter.slot === 1) {
    const attacking = [...encounter.links].filter((id) => {
      const ally = horde.entities.get(id)
      return ally?.phase === 'attack' || ally?.phase === 'windup'
    }).length
    if (attacking >= h.links) return false
    warningArc(e, h.marshal[0], e.radius + h.marshal[1])
  }
  if (encounter.slot === 2) {
    const update = (next: Vec3) => {
      if (e.phase === 'move' || e.timer > h.pillar[3]) aim(e, next)
      const from = above(e.position, 0.08)
      e.marks = [
        {
          at: from,
          to: horde.space.clip(from, offset(from, e.facing, h.pillar[1])),
          width: h.pillar[2],
          tone: 'danger',
          onGround: true,
        },
      ]
    }
    if (
      !horde.space.clearTravel(
        e,
        direction(e.position, target),
        Math.min(h.pillar[1], planar(e.position, target)),
        true,
      )
    )
      return false
    e.windupStep = update
    update(target)
  }
  if (encounter.slot === 3) {
    const point = castPoint(c)
    if (!point) return false
    e.anchor = point
    e.marks = [{ at: point, radius: h.anchor[2], tone: 'danger' }]
  }
  return encounter.slot !== 4 || encounter.prepareRegent(c)
}

export function hero(c: AttackContext) {
  const e = c.enemy,
    encounter = e.encounter!
  switch (encounter.slot) {
    case 0:
      return salvo(c, settings.projectile.seals, settings.projectile.trinca)
    case 1:
      return sweepSector(c, h.marshal[0], e.radius + h.marshal[1], h.marshal[2])
    case 2:
      return charge(
        c,
        h.pillar[0],
        h.pillar[1],
        h.pillar[2] / 2,
        undefined,
        (id) => encounter.hitPillar(id),
      )
    case 3:
      impact(c, e.anchor!, h.anchor[2])
      encounter.openAnchor()
      return active(e, 0.1, () => {
        e.marks[0].tone = 'active'
      })
    case 4:
      return encounter.conduct(c)
  }
}
