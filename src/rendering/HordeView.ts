import { MeleeView } from './MeleeView'
import type { EnemyVisual } from '../enemies/models'
import * as T from 'three'
import { type Mark } from '../enemies/attacks'
import type { FieldObject } from '../enemies/objects'
import type { Vec3 } from '../shared/math'
import type { Enemy } from '../enemies/Enemy'
import type { Horde } from '../enemies/Horde'

const shapes = () => ({
  plate: new T.BoxGeometry(1, 1, 1),
  hull: new T.SphereGeometry(0.5, 10, 6),
  cone: new T.ConeGeometry(0.5, 1, 7),
  arch: new T.TorusGeometry(0.43, 0.065, 5, 16, Math.PI),
  hub: new T.CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2),
  gate: new T.CylinderGeometry(0.5, 0.5, 1, 8).rotateY(Math.PI / 8),
  core: new T.OctahedronGeometry(0.5),
  drum: new T.CylinderGeometry(0.5, 0.43, 1, 6),
  ring: new T.TorusGeometry(0.49, 0.01, 4, 20).rotateX(Math.PI / 2),
})
type Shape = keyof ReturnType<typeof shapes>
/** One draw per primitive, independent of population. Buffers grow with demand. */
export class HordeView {
  private visuals = new Map<Enemy, EnemyVisual>()
  private frustum = new T.Frustum()
  private clip = new T.Matrix4()
  private bounds = new T.Sphere()
  private geometry = shapes()
  private material = new T.MeshStandardMaterial({
    roughness: 0.58,
    metalness: 0.32,
    flatShading: true,
  })
  private batches = new Map<Shape, T.InstancedMesh>()
  private pose = new T.Object3D()
  private color = new T.Color()
  private origin = new T.Vector3()
  private yaw = 0
  private melee: MeleeView
  constructor(private scene: T.Scene) {
    this.melee = new MeleeView(scene)
  }
  private part(
    shape: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
    pitch = 0,
    twist = 0,
  ) {
    let mesh = this.batches.get(shape)
    if (!mesh || mesh.count >= mesh.instanceMatrix.count) {
      const capacity = mesh ? mesh.instanceMatrix.count * 2 : 32
      const next = new T.InstancedMesh(
        this.geometry[shape],
        this.material,
        capacity,
      )
      next.count = mesh?.count ?? 0
      next.frustumCulled = false
      next.instanceMatrix.setUsage(T.DynamicDrawUsage)
      if (mesh) {
        next.instanceMatrix.array.set(mesh.instanceMatrix.array)
        if (mesh.instanceColor) {
          next.setColorAt(0, this.color)
          next.instanceColor!.array.set(mesh.instanceColor.array)
        }
        this.scene.remove(mesh)
        mesh.dispose()
      }
      this.scene.add(next)
      this.batches.set(shape, next)
      mesh = next
    }
    const p = this.pose,
      cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw)
    p.position.set(
      this.origin.x + x * cos + z * sin,
      this.origin.y + y,
      this.origin.z + z * cos - x * sin,
    )
    p.rotation.set(pitch, this.yaw + twist, tilt, 'YXZ')
    p.scale.set(w, h, d)
    p.updateMatrix()
    mesh.setMatrixAt(mesh.count, p.matrix)
    mesh.setColorAt(mesh.count++, this.color.setHex(color))
  }
  private drawPart = this.part.bind(this)
  private enemy(e: Enemy, now: number, alpha: number) {
    const p = e.position,
      old = e.previous,
      h = e.height,
      w = e.radius * 2
    this.origin.set(
      old.x + (p.x - old.x) * alpha,
      old.y + (p.y - old.y) * alpha,
      old.z + (p.z - old.z) * alpha,
    )
    const yaw = Math.atan2(e.facing.x, e.facing.z)
    const priorYaw = Math.atan2(e.previousFacing.x, e.previousFacing.z)
    this.yaw =
      priorYaw +
      Math.atan2(Math.sin(yaw - priorYaw), Math.cos(yaw - priorYaw)) * alpha
    const warning = e.phase === 'windup',
      flash = e.flashUntil > now
    const c = flash ? 0xfff1bc : e.definition.color,
      dark = 0x253335,
      glow = warning ? 0xffffff : 0xffe4a1
    const gait =
      e.phase === 'move' ? Math.sin(now * e.speed * 2 + e.life) * 0.09 : 0
    if (e.phase === 'spawn' || warning) {
      const pulse = 1 + 0.16 * Math.sin(now * 18)
      this.part(
        'ring',
        warning ? 0xff6837 : c,
        0,
        0.06,
        0,
        w * 1.9 * pulse,
        0.8,
        w * 1.9 * pulse,
      )
    }
    if (e.definition.createVisual) {
      let visual = this.visuals.get(e)
      if (!visual) {
        visual = e.definition.createVisual(e)
        this.visuals.set(e, visual)
        this.scene.add(visual.root)
      }
      visual.root.position.copy(this.origin)
      visual.root.rotation.y = this.yaw
      visual.animate?.(e, now, alpha)
    } else if (e.definition.group === 'melee') {
      this.melee.draw(e, this.origin, this.yaw, now)
    } else {
      if (!e.definition.group)
        this.part('core', glow, 0, h * 0.86, 0, h * 0.3, h * 0.3, h * 0.3)
      if (!e.definition.group)
        this.part(
          'plate',
          dark,
          0,
          h * 0.85,
          w * 0.1,
          w * 0.48,
          h * 0.07,
          w * 0.16,
        )
      e.definition.model?.({
        part: this.drawPart,
        enemy: e,
        now,
        alpha,
        h,
        w,
        c,
        dark,
        glow,
        warning,
        gait,
      })
      if (e.definition.standardLegs)
        for (const side of [-1, 1])
          this.part(
            'plate',
            dark,
            side * w * 0.26,
            h * 0.13,
            side * gait,
            w * 0.31,
            h * 0.26,
            w * 0.45,
          )
    }
    if (e.spec.rank !== 'normal')
      this.part('ring', 0xffba49, 0, h * 1.07, 0, w, 1, w)
    if (e.buffUntil > now)
      this.part(
        'ring',
        0x95ef91,
        0,
        h * (0.3 + 0.2 * Math.sin(now * 4)),
        0,
        w * 1.6,
        1,
        w * 1.6,
      )
    if (e.barrier) {
      const color = e.barrier.hp / e.barrier.max < 0.45 ? 0xb3f9db : 0x58d8a6
      for (const a of [-0.5, 0.5])
        this.part('ring', color, 0, h * 0.59, 0, w * 1.48, 1, w * 1.48, a)
    }
    if (warning) this.part('core', 0xffe674, 0, h * 1.15, 0, 0.19, 0.42, 0.19)
  }
  private line(a: Vec3, b: Vec3, color: number, width: number) {
    const x = b.x - a.x,
      y = b.y - a.y,
      z = b.z - a.z
    const length = Math.hypot(x, y, z)
    if (length < 0.008) return
    this.origin.set(a.x + x / 2, a.y + y / 2, a.z + z / 2)
    this.yaw = Math.atan2(x, z)
    this.part(
      'plate',
      color,
      0,
      0,
      0,
      width,
      Math.min(width, 0.035),
      length,
      0,
      -Math.atan2(y, Math.hypot(x, z)),
    )
  }
  private mark(mark: Mark) {
    const color = {
      danger: 0xffbc60,
      active: 0xff6044,
      heal: 0x86e3ba,
      shield: 0x4df2cf,
      objective: 0xf4ba4d,
    }[mark.tone]
    const { at, to, width, radius, inner, order } = mark
    if (to && width) {
      if (!mark.onGround) {
        this.line(at, to, color, Math.min(0.055, width))
      } else {
        const yaw = Math.atan2(to.x - at.x, to.z - at.z)
        const dx = (Math.cos(yaw) * width) / 2,
          dz = (-Math.sin(yaw) * width) / 2
        for (const side of [-1, 1])
          this.line(
            { x: at.x + side * dx, y: at.y + 0.038, z: at.z + side * dz },
            { x: to.x + side * dx, y: to.y + 0.038, z: to.z + side * dz },
            color,
            0.044,
          )
        if (mark.tone === 'active') this.line(at, to, color, width)
      }
    } else if (radius) {
      this.origin.set(at.x, at.y + 0.046, at.z)
      this.yaw = mark.yaw ?? 0
      if (mark.angle) {
        const center = this.yaw
        const point = (r: number, d: number) => ({
          x: at.x + Math.sin(d) * r,
          y: at.y + 0.045,
          z: at.z + Math.cos(d) * r,
        })
        const start = center - mark.angle / 2
        for (let i = 0; i < 12; i++)
          this.line(
            point(radius, start + (mark.angle * i) / 12),
            point(radius, start + (mark.angle * (i + 1)) / 12),
            color,
            0.04,
          )
        for (const d of [start, start + mark.angle])
          this.line(point(inner ?? 0, d), point(radius, d), color, 0.04)
      } else {
        this.part('ring', color, 0, 0, 0, radius * 2, 0.8, radius * 2)
        if (inner) this.part('ring', color, 0, 0, 0, inner * 2, 0.8, inner * 2)
        if (mark.tone === 'active' && !inner)
          this.part(
            'ring',
            color,
            0,
            0.018,
            0,
            radius * 1.69,
            0.8,
            radius * 1.69,
          )
      }
    }
    if (order) {
      this.origin.set(at.x, at.y + 0.16, at.z)
      this.yaw = mark.yaw ?? (to ? Math.atan2(to.x - at.x, to.z - at.z) : 0)
      for (let i = 0; i < order; i++)
        this.part(
          'plate',
          color,
          (i - (order - 1) / 2) * 0.1,
          0,
          to ? 0.36 : 0,
          0.05,
          0.15,
          0.24,
        )
    }
  }
  private object(o: FieldObject, now: number) {
    this.origin.copy(o.at)
    this.yaw = o.yaw
    const { x, y, z } = o.size
    const glow = o.used ? 0x59636a : 0xf4ba4d
    if (o.kind === 'panel') {
      this.part('plate', 0xb97149, 0, 0, 0, x, y, z)
      for (const s of [-1, 1])
        this.part(
          'plate',
          0xeaca55,
          s * x * 0.31,
          0,
          z * 0.54,
          0.05,
          y * 0.8,
          0.02,
        )
      this.part(
        'plate',
        0x38404a,
        0,
        0,
        z * 0.56,
        x * 0.8,
        0.09,
        0.03,
        o.health / o.max < 0.6 ? 0.3 : 0,
      )
    } else if (o.kind === 'pillar') {
      this.part('plate', 0x232743, 0, 0, 0, x, y, z)
      this.part('gate', 0xe7dfcc, 0, y * 0.32, 0, x * 1.17, 0.21, z * 1.17)
      this.part('core', glow, 0, y * 0.5, 0, x * 0.62, 0.3, z * 0.62)
    } else if (o.kind === 'anchor') {
      const open = o.openUntil > now
      this.part('core', glow, 0, 0, 0, x * 0.66, y * 0.66, z * 0.84, 0, now * 2)
      for (const side of [-1, 1])
        this.part(
          'gate',
          0xe7dfcc,
          side * x * (open ? 0.41 : 0.21),
          0,
          0,
          x * 0.56,
          y,
          z,
          side * (open ? 0.62 : 0.08),
        )
    } else {
      const tint = o.kind === 'drone' ? 0x86e3ba : glow
      this.part('core', tint, 0, 0, 0, x, y, z, 0, now * 2)
      this.part('ring', tint, 0, -0.12, 0, x * 1.8, 1, z * 1.8)
    }
  }
  draw(
    horde: Horde | undefined,
    now: number,
    alpha: number,
    camera?: T.Camera,
  ) {
    if (camera) {
      camera.updateMatrixWorld()
      this.frustum.setFromProjectionMatrix(
        this.clip.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      )
    }
    this.melee.begin()
    for (const mesh of this.batches.values()) mesh.count = 0
    for (const [e, visual] of this.visuals) {
      if (horde?.entities.get(e.id) === e) continue
      visual.root.removeFromParent()
      visual.dispose()
      this.visuals.delete(e)
    }
    if (horde) {
      for (const e of horde.entities.values()) {
        const scale = e.definition.visualRadiusScale
        if (camera && scale && !e.definition.createVisual) {
          this.bounds.center.set(
            e.previous.x + (e.position.x - e.previous.x) * alpha,
            e.previous.y + (e.position.y - e.previous.y) * alpha,
            e.previous.z + (e.position.z - e.previous.z) * alpha,
          )
          this.bounds.radius = scale * Math.max(e.height, e.radius)
          if (!this.frustum.intersectsSphere(this.bounds)) continue
        }
        this.enemy(e, now, alpha)
      }
      for (const e of horde.entities.values()) {
        for (const mark of e.marks) this.mark(mark)
        for (const id of e.encounter?.links ?? []) {
          const ally = horde.entities.get(id)
          if (ally) this.line(e.center, ally.center, 0xf4ba4d, 0.032)
        }
      }
      for (const mark of horde.fieldMarks()) this.mark(mark)
      for (const object of horde.objects.values()) this.object(object, now)
      for (const b of horde.bolts.active) {
        this.origin.copy(b.position)
        this.yaw = 0
        this.part(
          'core',
          b.ricochet ? 0xff725f : 0xffbf76,
          0,
          0,
          0,
          b.radius * 2,
          b.radius * 2,
          b.radius * 2,
        )
      }
    }
    this.melee.end()
    for (const mesh of this.batches.values()) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  dispose() {
    this.melee.dispose()
    for (const visual of this.visuals.values()) {
      visual.root.removeFromParent()
      visual.dispose()
    }
    this.visuals.clear()
    for (const mesh of this.batches.values()) {
      this.scene.remove(mesh)
      mesh.dispose()
    }
    this.batches.clear()
    Object.values(this.geometry).forEach((g) => g.dispose())
    this.material.dispose()
  }
}
