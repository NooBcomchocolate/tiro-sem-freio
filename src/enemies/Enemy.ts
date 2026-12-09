import type { AttackStep, Mark } from './attacks'
import { rankScale } from './tuning'
import R from '@dimforge/rapier3d-compat'
import type {
  DamageModifier,
  DamageReceiver,
  HitRegion,
} from '../combat/damage/contracts'
import type { TargetHitbox } from '../combat/hitDetection/contracts'
import { vec, type Vec3 } from '../shared/math'
import { archetypes, hostileTuning as t, type Spawn } from './catalog'
import type { Encounter } from './heroes'
import { bodyRegion, enemyYaw, extremities, headRegion } from './hurtboxes'
import { above } from './Navigation'

export type Intent = 'chase' | 'retreat' | 'hold' | 'orbit'
export type Attack = string
export class Enemy implements DamageReceiver {
  readonly max: number
  health: number
  readonly power: number
  readonly speed: number
  readonly radius: number
  readonly height: number
  readonly hull: R.Collider
  readonly body: R.Collider
  private regions: {
    collider: R.Collider
    position: () => Vec3
    enabled?: () => boolean
    oriented?: boolean
  }[]
  readonly previous: Vec3
  facing = vec(0, 0, -1)
  previousFacing = vec(0, 0, -1)
  aimPoint = vec()
  velocity = vec()
  steering = vec()
  inAttackRange = false
  intent: Intent = 'chase'
  attack: Attack = 'melee'
  attackStep?: AttackStep
  marks: Mark[] = []
  ready = 0
  now = 0
  impactUntil = 0
  strikePart = 0
  swingAt = Infinity
  landedAt = -Infinity
  interval?: number
  recovery?: number
  ricochet?: import('./Projectiles').Ricochet
  windupDuration = 0
  windupStep?: (target: Vec3) => void
  anchor?: Vec3
  targetAlly?: Enemy
  owner?: string
  encounter?: Encounter
  barrier?: { hp: number; max: number; end: number; source: string }
  healer?: { source: string; end: number }
  slow = 1
  orbit = 1
  orbitBlend = 1
  orbitAfter = 0
  hopAfter = 0
  travel = 0
  actionAt = 0
  breaks = 0
  guarded: number[] = []
  blockedShot?: number
  blockedAction?: string
  phase: 'spawn' | 'move' | 'windup' | 'attack' | 'recover' = 'spawn'
  timer = t.spawnWarning
  think = 0
  stuck = 0
  detour = 0
  detourUntil = 0
  buffUntil = 0
  flashUntil = 0
  attacks = 0
  readonly defense: DamageModifier[] = []
  constructor(
    readonly id: string,
    readonly life: number,
    readonly spec: Spawn,
    readonly position: Vec3,
    readonly wave: number,
    private world: R.World,
    private boxes: Map<number, TargetHitbox>,
    readonly definition = archetypes[spec.kind],
  ) {
    const d = definition,
      elite = spec.rank === 'elite',
      boss = spec.rank === 'boss'
    const scale = d.group ? 1 : rankScale(spec.rank)
    const tier = Math.log2(1 + Math.max(0, wave - 1) / t.growthInterval)
    this.max = this.health = Math.round(
      d.hp *
        (d.group ? 1 : 1 + t.healthGrowth * tier) *
        (d.group ? 1 : boss ? t.bossHealth : elite ? t.eliteHealth : 1),
    )
    this.power =
      d.damage *
      (d.group ? 1 : 1 + t.powerGrowth * tier) *
      (d.group ? 1 : boss ? t.bossPower : elite ? t.elitePower : 1)
    this.speed = d.speed * (d.group ? 1 : 1 + t.speedGrowth * tier)
    this.height = d.height * scale
    this.radius = d.radius * scale
    this.previous = { ...position }
    const register = (desc: R.ColliderDesc, region: HitRegion) => {
      const collider = world.createCollider(desc.setSensor(true))
      boxes.set(collider.handle, { target: this, region })
      return collider
    }
    this.hull = world.createCollider(
      R.ColliderDesc.capsule(
        this.height / 2 - this.radius,
        this.radius,
      ).setSensor(true),
    )
    this.regions = [
      bodyRegion(this),
      headRegion(this),
      ...extremities(this),
      ...(d.extraRegions?.(this) ?? []),
    ].map((r) => ({
      collider: register(r.shape, r.region),
      position: r.position,
      enabled: r.enabled,
      oriented: r.oriented,
    }))
    this.body = this.regions[0].collider
    this.defense.push(...(d.defense?.(this) ?? []), {
      id: 'barreira-aliada',
      priority: 30,
      apply: (amount) => {
        const barrier = this.barrier
        if (!barrier || barrier.end <= this.now) return amount
        const absorbed = Math.min(barrier.hp, amount)
        barrier.hp -= absorbed
        if (barrier.hp <= 0) this.barrier = undefined
        return amount - absorbed
      },
    })
    this.think = (life % 9) / 60
    this.orbit = life % 2 ? 1 : -1
    this.orbitBlend = this.orbit
    this.sync()
  }
  get center() {
    return above(this.position, this.height * 0.5)
  }
  sync() {
    this.hull.setTranslation(this.center)
    const rotation = enemyYaw(this)
    for (const region of this.regions) {
      if (region.enabled) region.collider.setEnabled(region.enabled())
      region.collider.setTranslation(region.position())
      if (region.oriented) region.collider.setRotation(rotation)
    }
  }
  dispose() {
    for (const c of [this.hull, ...this.regions.map((r) => r.collider)]) {
      this.boxes.delete(c.handle)
      this.world.removeCollider(c, false)
    }
  }
}
