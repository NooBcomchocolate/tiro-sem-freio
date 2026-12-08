import type { AttackStep } from './attacks'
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
import { above } from './Navigation'
import { meleeBodies } from './meleeBodies'

export type Intent = 'chase' | 'retreat' | 'hold'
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
  private head: R.Collider
  private parts?: ReturnType<typeof meleeBodies>
  private extra: { collider: R.Collider; position: () => Vec3 }[]
  readonly previous: Vec3
  facing = vec(0, 0, -1)
  aimPoint = vec()
  velocity = vec()
  steering = vec()
  intent: Intent = 'chase'
  attack: Attack = 'melee'
  attackStep?: AttackStep
  phase: 'spawn' | 'move' | 'windup' | 'attack' | 'recover' = 'spawn'
  timer = t.spawnWarning
  think = 0
  stuck = 0
  detour = 0
  detourUntil = 0
  buffUntil = 0
  flashUntil = 0
  attacks = 0
  nextAttack = 0
  odometer = 0
  landed = false
  nextStepSound=0
  travelLeft = Infinity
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
    const scale = rankScale(spec.rank)
    const tier = Math.log2(1 + Math.max(0, wave - 1) / t.growthInterval)
    this.max = this.health = Math.round(
      d.hp *
        (1 + t.healthGrowth * tier) *
        (boss ? t.bossHealth : elite ? t.eliteHealth : 1),
    )
    this.power =
      d.damage *
      (1 + t.powerGrowth * tier) *
      (boss ? t.bossPower : elite ? t.elitePower : 1)
    this.speed = d.speed * (1 + t.speedGrowth * tier)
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
    this.parts = meleeBodies(this)
    this.body = register(
      this.parts?.[0].collider ??
        R.ColliderDesc.cylinder(this.height * 0.36, this.radius),
      { kind: 'body' },
    )
    this.head = register(
      this.parts?.[1].collider ?? R.ColliderDesc.ball(this.height * 0.15),
      {
        kind: 'head',
      },
    )
    this.extra = (d.extraRegions?.(this) ?? []).map((r) => ({
      collider: register(r.shape, r.region),
      position: r.position,
    }))
    this.defense.push(...(d.defense?.(this) ?? []))
    for (const piece of this.parts?.slice(2) ?? [])
      this.extra.push({
        collider: register(piece.collider, { kind: 'body' }),
        position: piece.position,
      })
    this.think = (life % 9) / 60
    this.sync()
  }
  get center() {
    return above(this.position, this.height * 0.5)
  }
  sync() {
    this.hull.setTranslation(this.center)
    this.body.setTranslation(
      this.parts?.[0].position() ?? above(this.position, this.height * 0.36),
    )
    this.head.setTranslation(
      this.parts?.[1].position() ?? above(this.position, this.height * 0.86),
    )
    if (this.parts) {
      const halfYaw = Math.atan2(this.facing.x, this.facing.z) / 2
      const rotation = {
        x: 0,
        y: Math.sin(halfYaw),
        z: 0,
        w: Math.cos(halfYaw),
      }
      this.body.setRotation(rotation)
      this.head.setRotation(rotation)
      for (const r of this.extra) r.collider.setRotation(rotation)
    }
    for (const region of this.extra)
      region.collider.setTranslation(region.position())
  }
  dispose() {
    for (const c of [
      this.hull,
      this.body,
      this.head,
      ...this.extra.map((r) => r.collider),
    ])
      if (c) {
        this.boxes.delete(c.handle)
        this.world.removeCollider(c, false)
      }
  }
}
