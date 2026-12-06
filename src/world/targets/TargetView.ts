import * as T from 'three'
import type { TrainingTarget, TrainingTargets } from './TrainingTargets'
import type { Preferences } from '../../services/preferences'

export class TargetView {
  private root = new T.Group()
  private box = new T.BoxGeometry(1, 1, 1)
  private edges = new T.EdgesGeometry(this.box)
  private shell = new T.MeshStandardMaterial({
    color: '#344c4d',
    metalness: 0.46,
    roughness: 0.58,
  })
  private plate = new T.MeshStandardMaterial({
    color: '#d4e0ce',
    roughness: 0.55,
    metalness: 0.22,
  })
  private tough = new T.MeshStandardMaterial({
    color: '#c17346',
    roughness: 0.58,
    metalness: 0.43,
  })
  private core = new T.MeshStandardMaterial({
    color: '#ffbc54',
    emissive: '#e35c15',
    emissiveIntensity: 0.75,
  })
  private stripe = new T.MeshBasicMaterial({
    color: '#68ded3',
    toneMapped: false,
  })
  private flash = new T.MeshBasicMaterial({
    color: '#f7fbca',
    toneMapped: false,
  })
  private wire = new T.LineBasicMaterial({ color: '#6ef2ec', depthTest: false })
  private weakWire = new T.LineBasicMaterial({
    color: '#ffad47',
    depthTest: false,
  })
  private items: {
    target: TrainingTarget
    group: T.Group
    armor: T.Mesh[]
    plates: T.MeshStandardMaterial
    wireframes: T.LineSegments[]
    weakPoints: T.LineSegments[]
  }[] = []

  constructor(scene: T.Scene, targets: TrainingTargets) {
    scene.add(this.root)
    for (const target of targets.entities.values()) {
      const group = new T.Group()
      const plates = target.definition.health > 100 ? this.tough : this.plate
      const armor: T.Mesh[] = [],
        wireframes: T.LineSegments[] = [],
        weakPoints: T.LineSegments[] = []
      const add = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        material: T.Material,
      ) => {
        const mesh = new T.Mesh(this.box, material)
        mesh.position.set(x, y, z)
        mesh.scale.set(w, h, d)
        group.add(mesh)
        return mesh
      }
      for (const { region, offset, size } of target.definition.regions) {
        const { x, y, z } = offset
        const { x: w, y: h, z: d } = size
        add(x, y, z, w, h, d, region.kind === 'weak' ? this.core : this.shell)
        if (region.kind !== 'weak') {
          for (const side of [-1, 1]) {
            const panel = add(
              x,
              y,
              z + (side * d) / 2,
              w * 0.81,
              h * 0.78,
              0.017,
              plates,
            )
            armor.push(panel)
            const accent = add(
              x,
              y + h * 0.22,
              z + side * (d / 2 + 0.012),
              w * 0.67,
              h * 0.065,
              0.014,
              this.stripe,
            )
            if (region.kind === 'body') accent.rotation.z = 0.13 * side
          }
        }
        const hitbox = new T.LineSegments(
          this.edges,
          region.kind === 'weak' ? this.weakWire : this.wire,
        )
        hitbox.position.set(x, y, z)
        hitbox.scale.set(w, h, d)
        hitbox.renderOrder = 10
        hitbox.visible = false
        group.add(hitbox)
        if (region.kind === 'weak') weakPoints.push(hitbox)
        else wireframes.push(hitbox)
      }
      add(0, 0.12, 0, 0.2, 0.24, 0.22, this.shell)
      add(0, 0.04, 0, 0.69, 0.08, 0.59, this.shell)
      this.items.push({ target, group, armor, plates, wireframes, weakPoints })
      this.root.add(group)
    }
  }

  draw(time: number, alpha: number, prefs: Preferences) {
    for (const { target, group, armor, plates, wireframes, weakPoints } of this
      .items) {
      group.visible = target.health > 0
      if (!group.visible) continue
      const { position: p, previous: v } = target
      group.position.set(
        v.x + (p.x - v.x) * alpha,
        v.y + (p.y - v.y) * alpha,
        v.z + (p.z - v.z) * alpha,
      )
      const material = target.flashUntil > time ? this.flash : plates
      for (const mesh of armor) mesh.material = material
      for (const wire of wireframes)
        wire.visible = prefs.debug && prefs.debugHitboxes
      for (const wire of weakPoints)
        wire.visible =
          prefs.debug && (prefs.debugHitboxes || prefs.debugWeakPoints)
    }
  }

  dispose() {
    this.root.removeFromParent()
    for (const resource of [
      this.box,
      this.edges,
      this.shell,
      this.plate,
      this.tough,
      this.core,
      this.stripe,
      this.flash,
      this.wire,
      this.weakWire,
    ])
      resource.dispose()
  }
}
