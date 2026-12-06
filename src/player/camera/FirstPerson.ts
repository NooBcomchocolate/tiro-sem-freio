import * as T from 'three'
import { combatConfig } from '../../config/combat'
import { gameConfig } from '../../config/game'
import { clamp, horizontal, radians } from '../../shared/math'
import type { Session } from '../../core/Session'
import type { Preferences } from '../../services/preferences'
const settings = gameConfig.camera
export class FirstPerson {
  yaw = 0
  pitch = 0
  private dip = 0
  private roll = 0
  private movementFov = 0
  reset() {
    this.yaw = 0
    this.pitch = 0
    this.roll = 0
    this.movementFov = 0
    this.dip = 0
  }
  look(dx: number, dy: number, p: Preferences, ads = false) {
    const k = settings.mouseScale * p.sensitivity * (ads ? p.adsSensitivity : 1)
    this.rotate(dx * k, dy * k)
  }
  touchLook(
    dx: number,
    dy: number,
    horizontal: number,
    vertical: number,
    adsScale = 1,
  ) {
    this.rotate(
      dx * horizontal * settings.touchScale * adsScale,
      dy * vertical * settings.touchScale * adsScale,
    )
  }
  private rotate(dx: number, dy: number) {
    this.yaw -= dx
    this.pitch = clamp(
      this.pitch - dy,
      -radians(settings.pitchLimit),
      radians(settings.pitchLimit),
    )
  }
  landed(speed: number) {
    this.dip = Math.min(1, speed / 19) * settings.landDip
  }
  draw(
    camera: T.PerspectiveCamera,
    s: Session,
    p: Preferences,
    alpha: number,
    dt: number,
    weaponRoll = 0,
  ) {
    const feet = s.physics.feet,
      last = s.previous,
      v = s.player.velocity,
      speed = horizontal(v),
      k = 1 - Math.exp(-settings.heightBlend * dt)
    const height = s.physics.height - settings.eyeMargin
    const x = last.x + (feet.x - last.x) * alpha,
      y = last.y + (feet.y - last.y) * alpha,
      z = last.z + (feet.z - last.z) * alpha
    // Ease the eye down in open space and clip its travel at the underside of a roof.
    let eye = s.previousEye + (s.eye - s.previousEye) * alpha
    if (eye > height + 0.001) eye = s.physics.eyeClearance(x, y, z, eye)
    this.dip *= 1 - k
    camera.position.set(x, y + eye - this.dip * p.effects, z)
    const sideways = v.x * Math.cos(this.yaw) - v.z * Math.sin(this.yaw)
    this.roll +=
      (-clamp(sideways / 25, -1, 1) * radians(settings.tilt) * p.effects -
        this.roll) *
      k
    camera.rotation.set(this.pitch, this.yaw, this.roll + weaponRoll, 'YXZ')
    const movementFov =
      p.effects *
      (Math.min(speed / s.player.config.max, 1) * settings.speedFov +
        (s.player.dash.active > 0 ? settings.dashFov : 0))
    this.movementFov += (movementFov - this.movementFov) * k
    const blend = s.combat.weapon.sampleAim(alpha)
    const eased = blend * blend * (3 - 2 * blend)
    const zoom = 1 + (combatConfig.aim.zoom - 1) * eased
    const next =
      Math.atan(Math.tan(radians((p.fov + this.movementFov) / 2)) * zoom) *
      (360 / Math.PI)
    if (Math.abs(next - camera.fov) > 0.001) {
      camera.fov = next
      camera.updateProjectionMatrix()
    }
  }
}
