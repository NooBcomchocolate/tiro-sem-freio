import * as T from 'three'
import type { ShotTrace } from '../../combat/hitDetection/contracts'
import type { Preferences } from '../../services/preferences'

export class CombatDebug {
  private ray = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      color: '#ffbd92',
      depthTest: false,
      toneMapped: false,
    }),
  )
  private impacts = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      size: 9,
      sizeAttenuation: false,
      vertexColors: true,
      depthTest: false,
      toneMapped: false,
    }),
  )
  private last: ShotTrace | null = null

  constructor(scene: T.Scene) {
    this.ray.renderOrder = 12
    this.impacts.renderOrder = 13
    this.ray.visible = this.impacts.visible = false
    scene.add(this.ray, this.impacts)
  }

  draw(trace: ShotTrace | null, prefs: Preferences) {
    this.ray.visible = Boolean(trace && prefs.debug && prefs.debugRays)
    this.impacts.visible = Boolean(
      trace && prefs.debug && prefs.debugPenetration,
    )
    if (
      !trace ||
      (!this.ray.visible && !this.impacts.visible) ||
      this.last === trace
    )
      return
    this.last = trace
    this.ray.geometry.dispose()
    this.ray.geometry = new T.BufferGeometry().setFromPoints([
      new T.Vector3().copy(trace.shot.origin),
      new T.Vector3().copy(trace.end),
    ])
    const points = [],
      colors = []
    for (const [index, hit] of trace.targets.entries()) {
      points.push(new T.Vector3().copy(hit.position))
      colors.push(...(index === 0 ? [0.4, 1, 0.84] : [1, 0.56, 0.27]))
    }
    if (trace.surface) {
      points.push(new T.Vector3().copy(trace.surface.position))
      colors.push(1, 0.25, 0.2)
    }
    this.impacts.geometry.dispose()
    this.impacts.geometry = new T.BufferGeometry().setFromPoints(points)
    this.impacts.geometry.setAttribute(
      'color',
      new T.Float32BufferAttribute(colors, 3),
    )
  }

  dispose() {
    for (const object of [this.ray, this.impacts]) {
      object.removeFromParent()
      object.geometry.dispose()
      object.material.dispose()
    }
  }
}
