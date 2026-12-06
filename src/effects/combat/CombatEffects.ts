import * as T from 'three'
import type { EventBus } from '../../core/events'
import { combatConfig } from '../../config/combat'
import type { Vec3 } from '../../shared/math'
import type { Preferences } from '../../services/preferences'
import type { ViewWeapon } from './ViewWeapon'

const c = combatConfig.feedback
const colors = {
  surface: new T.Color('#f9b47e'),
  body: new T.Color('#84e0d1'),
  critical: new T.Color('#ffcc69'),
  armor: new T.Color('#72968d'),
}

export class CombatEffects {
  private off: (() => void)[]
  private hitstop = 0
  private shape = new T.DodecahedronGeometry(1, 0)
  private material = new T.MeshBasicMaterial({ toneMapped: false })
  private cloud = new T.InstancedMesh(this.shape, this.material, c.maxParticles)
  private pose = new T.Object3D()
  private particles = Array.from({ length: c.maxParticles }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    axis: new T.Vector3(),
    color: colors.surface,
    life: 0,
    total: 0,
    size: 0,
  }))
  private tracerMaterials = [
    new T.LineBasicMaterial({
      color: '#ffbb83',
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    }),
    new T.LineBasicMaterial({
      color: '#adf8eb',
      transparent: true,
      opacity: 0.75,
      toneMapped: false,
    }),
  ]
  private tracers = Array.from({ length: c.maxTracers }, () => {
    const path = new T.BufferGeometry()
    const position = new T.BufferAttribute(new Float32Array(6), 3)
    path.setAttribute('position', position)
    const line = new T.Line(path, this.tracerMaterials[0])
    line.frustumCulled = false
    line.visible = false
    return { line, position, life: 0 }
  })
  private tracerIndex = 0

  constructor(
    scene: T.Scene,
    events: EventBus,
    model: ViewWeapon,
    prefs: () => Preferences,
  ) {
    this.cloud.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.cloud.frustumCulled = false
    this.cloud.count = 0
    scene.add(this.cloud, ...this.tracers.map(({ line }) => line))
    this.off = [
      events.on('WEAPON_FIRED', ({ shot, surface, end }) => {
        model.fire()
        const tracer = this.tracers[this.tracerIndex++ % this.tracers.length]
        const { origin, direction } = shot
        const offset = Math.min(
          0.38,
          Math.hypot(end.x - origin.x, end.y - origin.y, end.z - origin.z) *
            0.14,
        )
        tracer.position.setXYZ(
          0,
          origin.x + direction.x * offset,
          origin.y + direction.y * offset,
          origin.z + direction.z * offset,
        )
        tracer.position.setXYZ(1, end.x, end.y, end.z)
        tracer.position.needsUpdate = true
        tracer.line.material = this.tracerMaterials[Number(shot.ads)]
        tracer.life = c.tracer
        tracer.line.visible = true
        if (surface)
          this.burst(
            surface.position,
            surface.normal,
            9,
            4.5,
            0.055,
            c.impact,
            colors.surface,
            prefs(),
          )
      }),
      events.on('HIT_CONFIRMED', ({ critical, context }) => {
        const { position, normal } = context.impact
        this.burst(
          position,
          normal,
          critical ? 14 : 8,
          5.5,
          0.07,
          c.impact,
          critical ? colors.critical : colors.body,
          prefs(),
        )
      }),
      events.on('TARGET_ELIMINATED', ({ critical, context, finalDamage }) => {
        const p = prefs()
        const { position, direction } = context.impact
        const intensity = Math.min(2, Math.sqrt(finalDamage / 100))
        this.burst(
          position,
          direction,
          critical ? 34 : 21,
          6 * intensity,
          0.17,
          c.fragments,
          critical ? colors.critical : colors.armor,
          p,
          true,
        )
        if (critical && p.hitstop) this.hitstop = c.hitstop
      }),
    ]
  }

  private burst(
    position: Vec3,
    direction: Vec3,
    count: number,
    speed: number,
    size: number,
    lifetime: number,
    color: T.Color,
    prefs: Preferences,
    fragments = false,
  ) {
    const quality =
      prefs.quality === 'Baixa' ? 0.45 : prefs.quality === 'Média' ? 0.8 : 1
    let left = Math.ceil(count * quality)
    for (const particle of this.particles) {
      if (left <= 0) break
      if (particle.life > 0) continue
      left--
      particle.p.set(position.x, position.y, position.z)
      if (fragments) {
        particle.p.x += (Math.random() - 0.5) * 0.75
        particle.p.y += (Math.random() - 0.65) * 1.15
        particle.p.z += (Math.random() - 0.5) * 0.4
      }
      particle.v.set(
        (direction.x * 0.5 + Math.random() - 0.5) * speed,
        (direction.y * 0.4 + Math.random() * 0.85) * speed,
        (direction.z * 0.5 + Math.random() - 0.5) * speed,
      )
      particle.axis.randomDirection()
      particle.size = size * (0.45 + Math.random())
      particle.life = particle.total = lifetime * (0.6 + Math.random() * 0.4)
      particle.color = color
    }
  }

  draw(dt: number) {
    const frozen = Math.min(dt, this.hitstop)
    this.hitstop -= frozen
    const elapsed = dt - frozen
    let count = 0
    for (const particle of this.particles) {
      if (particle.life <= 0) continue
      particle.life -= elapsed
      if (particle.life <= 0) continue
      particle.v.y -= c.fragmentGravity * elapsed
      particle.p.addScaledVector(particle.v, elapsed)
      this.pose.position.copy(particle.p)
      this.pose.quaternion.setFromAxisAngle(
        particle.axis,
        (particle.total - particle.life) * 15,
      )
      this.pose.scale.setScalar(
        particle.size * Math.min(1, particle.life / 0.13),
      )
      this.pose.updateMatrix()
      this.cloud.setMatrixAt(count, this.pose.matrix)
      this.cloud.setColorAt(count++, particle.color)
    }
    this.cloud.count = count
    if (count) {
      this.cloud.instanceMatrix.needsUpdate = true
      if (this.cloud.instanceColor) this.cloud.instanceColor.needsUpdate = true
    }
    for (const tracer of this.tracers) {
      tracer.life = Math.max(0, tracer.life - elapsed)
      tracer.line.visible = tracer.life > 0
    }
    return elapsed
  }

  get active() {
    return {
      particles: this.cloud.count,
      tracers: this.tracers.filter(({ life }) => life > 0).length,
    }
  }

  reset() {
    this.hitstop = 0
    this.cloud.count = 0
    for (const particle of this.particles) particle.life = 0
    for (const tracer of this.tracers) {
      tracer.life = 0
      tracer.line.visible = false
    }
  }

  dispose() {
    this.off.forEach((fn) => fn())
    this.cloud.removeFromParent()
    this.cloud.dispose()
    this.shape.dispose()
    this.material.dispose()
    for (const tracer of this.tracers) {
      tracer.line.removeFromParent()
      tracer.line.geometry.dispose()
    }
    this.tracerMaterials.forEach((mat) => mat.dispose())
  }
}
