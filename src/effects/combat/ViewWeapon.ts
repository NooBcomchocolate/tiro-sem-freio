import * as T from 'three'
import type { Quality } from '../../config/game'
import { combatConfig } from '../../config/combat'
import type { WeaponController } from '../../combat/weapons/WeaponController'
import { clamp } from '../../shared/math'

/** Procedural first-person model. Dimensions here are in view space. */
export class ViewWeapon {
  private root = new T.Group()
  private rifle = new T.Group()
  private box = new T.BoxGeometry(1, 1, 1)
  private tube = new T.CylinderGeometry(1, 1, 1, 8)
  private spark = new T.OctahedronGeometry(1)
  private metal = new T.MeshStandardMaterial({
    color: '#252d31',
    roughness: 0.48,
    metalness: 0.5,
  })
  private slate = new T.MeshStandardMaterial({
    color: '#77817b',
    roughness: 0.65,
  })
  private enamel = new T.MeshStandardMaterial({
    color: '#e97537',
    roughness: 0.53,
  })
  private grip = new T.MeshStandardMaterial({
    color: '#161c1d',
    roughness: 0.85,
  })
  private glass = new T.MeshStandardMaterial({
    color: '#61dac7',
    emissive: '#287768',
    emissiveIntensity: 0.7,
    metalness: 0.6,
  })
  private flashMaterial = new T.MeshBasicMaterial({
    color: '#ffe09a',
    toneMapped: false,
    transparent: true,
  })
  private flash = new T.Mesh(this.spark, this.flashMaterial)
  private bolt: T.Mesh
  private magazine: T.Mesh
  private recoil = 0
  private muzzleTime = 0
  private gait = 0
  private sway = new T.Vector2()
  private desiredSway = new T.Vector2()
  private yaw = 0
  private pitch = 0
  private reloadPose = 0

  constructor(private scene: T.Scene) {
    this.root.add(this.rifle)
    scene.add(this.root)
    scene.add(new T.HemisphereLight('#fffbee', '#778a8c', 2.1))
    const rim = new T.DirectionalLight('#ffcab0', 2.4)
    rim.position.set(-2, 3, 1)
    scene.add(rim)
    const box = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      l: number,
      m = this.metal,
    ) => {
      const mesh = new T.Mesh(this.box, m)
      mesh.position.set(x, y, z)
      mesh.scale.set(w, h, l)
      this.rifle.add(mesh)
      return mesh
    }
    const tube = (
      y: number,
      z: number,
      radius: number,
      l: number,
      mat = this.metal,
    ) => {
      const mesh = new T.Mesh(this.tube, mat)
      mesh.position.set(0, y, z)
      mesh.scale.set(radius, l, radius)
      mesh.rotation.x = Math.PI / 2
      this.rifle.add(mesh)
      return mesh
    }
    box(0, 0, -0.08, 0.15, 0.17, 0.44, this.slate)
    box(0, 0.018, -0.42, 0.11, 0.115, 0.28, this.enamel)
    box(0, 0.104, -0.16, 0.13, 0.027, 0.47)
    box(0, -0.024, 0.25, 0.12, 0.12, 0.26, this.slate)
    box(0, -0.045, 0.39, 0.15, 0.2, 0.06, this.grip)
    box(0, -0.14, 0.035, 0.073, 0.18, 0.105, this.grip).rotation.x = -0.27
    this.magazine = box(0, -0.118, -0.22, 0.102, 0.132, 0.19, this.grip)
    box(0, 0.136, -0.047, 0.09, 0.065, 0.085)
    box(0, 0.136, -0.235, 0.09, 0.065, 0.065)
    tube(0.2, -0.139, 0.055, 0.35)
    tube(0.2, -0.33, 0.077, 0.134, this.slate)
    tube(0.2, 0.035, 0.068, 0.093, this.slate)
    tube(0.2, 0.088, 0.059, 0.009, this.glass)
    tube(0.2, -0.401, 0.063, 0.009, this.glass)
    box(0, 0.263, -0.143, 0.055, 0.046, 0.062, this.grip)
    tube(0.025, -0.74, 0.035, 0.54)
    box(0, 0.025, -1.04, 0.097, 0.083, 0.138)
    for (const z of [-1.015, -1.06])
      box(0, 0.027, z, 0.101, 0.021, 0.022, this.grip)
    this.bolt = box(0.102, 0.024, 0.06, 0.078, 0.043, 0.072, this.enamel)
    this.flash.position.set(0, 0.025, -1.16)
    this.flash.visible = false
    this.rifle.add(this.flash)
  }

  fire() {
    this.recoil = 1
    this.muzzleTime = combatConfig.feedback.muzzle
  }

  draw(
    dt: number,
    weapon: WeaponController,
    aimBlend: number,
    time: number,
    speed: number,
    yaw: number,
    pitch: number,
    effects: number,
    quality: Quality,
  ) {
    this.recoil *= Math.exp(-15 * dt)
    this.muzzleTime = Math.max(0, this.muzzleTime - dt)
    this.flash.visible = this.muzzleTime > 0
    this.flashMaterial.opacity = clamp(
      (this.muzzleTime / combatConfig.feedback.muzzle) * 1.5,
      0,
      1,
    )
    this.flash.scale.set(0.085, 0.094, 0.28)
    this.gait += dt * (4 + Math.min(35, speed) * 0.51)
    this.sway.lerp(
      this.desiredSway.set(
        clamp((yaw - this.yaw) * -0.38, -0.04, 0.04),
        clamp((pitch - this.pitch) * 0.32, -0.03, 0.03),
      ),
      Math.min(1, dt * 14),
    )
    this.yaw = yaw
    this.pitch = pitch
    const aim = aimBlend ** 2 * (3 - 2 * aimBlend)
    this.root.visible = aim < 0.99
    const b = Math.min(speed / 32, 1) * (1 - aim * 0.9) * effects
    const progress = weapon.reloadProgress(time)
    const motion =
      progress === undefined
        ? 0
        : Math.min(1, Math.sin(Math.min(0.91, progress) * Math.PI) * 1.8)
    this.reloadPose += (motion - this.reloadPose) * (1 - Math.exp(-18 * dt))
    this.root.position.set(
      0.33 * (1 - aim) +
        this.sway.x * (1 - aim) * effects +
        Math.sin(this.gait) * 0.023 * b,
      -0.36 -
        aim * 0.14 +
        this.sway.y * effects +
        Math.cos(this.gait * 2) * 0.016 * b -
        this.reloadPose * 0.1,
      -0.64 + this.recoil * 0.12 + aim * 0.12,
    )
    this.root.rotation.set(
      this.recoil * 0.1 - this.reloadPose * 0.18,
      (1 - aim) * -0.052 + this.reloadPose * 0.24,
      this.reloadPose * 0.44 - Math.sin(this.gait) * b * 0.02,
    )
    this.bolt.position.z = 0.06 + this.recoil * 0.105 + this.reloadPose * 0.12
    this.magazine.position.y = -0.118 - this.reloadPose * 0.16
    this.flash.visible &&= quality !== 'Baixa' || this.muzzleTime > 0.018
  }

  reset() {
    this.recoil =
      this.muzzleTime =
      this.reloadPose =
      this.gait =
      this.yaw =
      this.pitch =
        0
    this.sway.set(0, 0)
    this.root.visible = true
    this.root.position.set(0.33, -0.36, -0.64)
    this.root.rotation.set(0, 0, 0)
    this.flash.visible = false
  }

  dispose() {
    this.root.removeFromParent()
    for (const resource of [
      this.box,
      this.tube,
      this.spark,
      this.metal,
      this.slate,
      this.enamel,
      this.grip,
      this.glass,
      this.flashMaterial,
    ])
      resource.dispose()
  }
}
