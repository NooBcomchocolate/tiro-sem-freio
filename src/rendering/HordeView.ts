import type { EnemyVisual } from '../enemies/models'
import * as T from 'three'
import { fanAngles } from '../enemies/tuning'
import type { Enemy } from '../enemies/Enemy'
import type { Horde } from '../enemies/Horde'

const shapes = () => ({
  plate: new T.BoxGeometry(1, 1, 1),
  core: new T.OctahedronGeometry(0.5),
  drum: new T.CylinderGeometry(0.5, 0.43, 1, 6),
  ring: new T.TorusGeometry(0.47, 0.035, 4, 20).rotateX(Math.PI / 2),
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
  private debugMelees = false
  constructor(private scene: T.Scene) {}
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
    p.rotation.set(0, this.yaw, tilt, 'YXZ')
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
    this.yaw = Math.atan2(e.facing.x, e.facing.z)
    if (this.debugMelees && e.definition.interval !== undefined) {
      const reach = e.definition.range
      this.part('ring', 0x80cfff, 0, 0.08, 0, 2 * reach, 1, 2 * reach)
      if (e.phase === 'attack') {
        if (Number.isFinite(e.travelLeft)) {
          const travel = Math.hypot(p.x - old.x, p.z - old.z),
            width = e.attack === 'tambor' ? e.radius * 0.86 : 0.104
          const reach =
            e.radius +
            (e.attack === 'estocada' ? 0.48 : e.attack === 'tambor' ? 0 : 0.44)
          this.part(
            'plate',
            0xff5332,
            0,
            h * 0.5,
            (reach - travel) / 2,
            width * 2,
            0.04,
            travel + reach,
          )
        } else if (e.attack !== 'pouso') {
          const angle = ((e.attack === 'corte' ? 50 : 55) * Math.PI) / 180
          for (let i = -8; i <= 8; i++)
            this.part(
              'core',
              0xff5332,
              Math.sin((angle * i) / 8) * reach,
              h * 0.5,
              Math.cos((angle * i) / 8) * reach,
              0.055,
              0.055,
              0.055,
            )
        }
      }
    }
    if (
      (e.phase === 'attack' ||
        (e.phase === 'recover' &&
          e.landed &&
          e.timer > e.definition.recovery - 0.2)) &&
      e.attack === 'pouso'
    ) {
      const position = this.origin.clone()
      this.origin.copy(e.aimPoint)
      this.part('ring', 0xf28c28, 0, 0.045, 0, 1.87, 1, 1.87)
      this.origin.copy(position)
    }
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
    } else {
      this.part('core', glow, 0, h * 0.86, 0, h * 0.3, h * 0.3, h * 0.3)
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
    if (warning && (e.attack === 'bolt' || e.attack === 'fan')) {
      const yaw = this.yaw
      for (const angle of e.attack === 'fan' ? fanAngles(e.wave) : [0]) {
        this.yaw = yaw + angle
        this.part(
          'plate',
          0xffcf72,
          0,
          h * 0.5,
          w * 1.3,
          0.055,
          0.055,
          w * 1.65,
        )
      }
      this.yaw = yaw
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
    if (warning) this.part('core', 0xffe674, 0, h * 1.15, 0, 0.19, 0.42, 0.19)
  }
  draw(
    horde: Horde | undefined,
    now: number,
    alpha: number,
    camera?: T.Camera,
    debug = false,
  ) {
    this.debugMelees = debug
    if (camera) {
      camera.updateMatrixWorld()
      this.frustum.setFromProjectionMatrix(
        this.clip.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      )
    }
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
      for (const b of horde.bolts.active) {
        this.origin.copy(b.position)
        this.yaw = 0
        this.part('core', 0x82eaff, 0, 0, 0, 0.42, 0.42, 0.42)
      }
    }
    for (const mesh of this.batches.values()) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  dispose() {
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
