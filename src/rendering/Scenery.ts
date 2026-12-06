import * as T from 'three'
import type { Arena } from '../world/arenas/contracts'
import { makeCollector } from './environment/collector'
import { markCourse } from './environment/markings'
import { lightYard, makeQuarry } from './environment/quarry'
import { dark, type Drawing } from './environment/drawing'
import { makeSurface, mark, tones } from './surface'

export class Scenery {
  private sun: T.DirectionalLight
  private quarry: T.Mesh[]
  private batches = new Map<string, T.Matrix4[]>()
  private matrix = new T.Object3D()
  private cube = new T.BoxGeometry(1, 1, 1)
  private surface = makeSurface()
  private marks = new Map<string, T.MeshBasicMaterial>()
  private materials = new Map<string, T.MeshStandardMaterial>()

  constructor(
    private scene: T.Scene,
    arena: Arena,
  ) {
    this.sun = lightYard(this.scene)
    for (const b of arena.blocks) {
      this.box(
        b.at.x,
        b.at.y,
        b.at.z,
        b.size.x,
        b.size.y,
        b.size.z,
        tones[b.finish],
        b.pitch,
        0,
        b.roll ?? 0,
      )
      // Reveal the structural panel grid on tall facades.
      if (b.size.y > 2.5 && !b.roll) {
        const { x, y, z } = b.at,
          s = b.size
        const front = z + s.z / 2 + 0.009
        this.box(x, y + s.y / 2 - 0.35, front, s.x, 0.12, 0.04, dark)
        this.box(x, y - s.y / 2 + 0.29, front, s.x, 0.58, 0.035, '#877b66')
        for (let u = -s.x / 2 + 2.8; u < s.x / 2 - 0.13; u += 3.2)
          this.box(x + u, y, front, 0.033, s.y, 0.025, '#8e826e')
        for (let v = -s.y / 2 + 2.4; v < s.y / 2 - 0.38; v += 3.3)
          this.box(x, y + v, front, s.x, 0.032, 0.024, '#918571')
      }
    }
    const drawing: Drawing = {
      scene,
      box: this.box.bind(this),
      label: this.label.bind(this),
      mat: this.mat.bind(this),
    }
    makeCollector(drawing)
    markCourse(drawing)
    this.quarry = makeQuarry(drawing)
    for (const pad of arena.pads) {
      const group = new T.Group()
      group.position.set(pad.at.x, pad.at.y + 0.025, pad.at.z)
      group.rotation.y = Math.atan2(-pad.impulse.x, -pad.impulse.z)
      const disk = new T.Mesh(
        new T.CylinderGeometry(pad.radius, pad.radius, 0.045, 8),
        this.mat(dark),
      )
      group.add(disk)
      const ring = new T.Mesh(
        new T.RingGeometry(pad.radius * 0.76, pad.radius * 0.94, 8),
        new T.MeshBasicMaterial({ color: '#ff9a48' }),
      )
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.028
      group.add(ring)
      if (pad.impulse.x === 0 && pad.impulse.z === 0) {
        const core = new T.Mesh(
          new T.RingGeometry(0.28, 0.48, 16),
          new T.MeshBasicMaterial({ color: '#ffe0a7' }),
        )
        core.rotation.x = -Math.PI / 2
        core.position.y = 0.05
        group.add(core)
        for (let j = 0; j < 4; j++) {
          const a = (j * Math.PI) / 2
          const notch = new T.Mesh(this.cube, this.mat('#ffe1a2'))
          notch.scale.set(0.14, 0.04, 0.38)
          notch.position.set(Math.sin(a) * 0.81, 0.05, Math.cos(a) * 0.81)
          notch.rotation.y = a
          group.add(notch)
        }
      } else
        for (let i = 0; i < 2; i++) {
          for (const side of [-1, 1]) {
            const mesh = new T.Mesh(this.cube, this.mat('#ffe1a2'))
            mesh.scale.set(0.15, 0.035, 0.54)
            mesh.position.set(side * 0.16, 0.04, i * 0.4 - 0.25)
            mesh.rotation.y = side * 0.7
            group.add(mesh)
          }
        }
      this.scene.add(group)
    }
    this.flush()
  }
  detail(shadow: number, layers: number) {
    const s = this.sun.shadow
    if (shadow && s.mapSize.x !== shadow) {
      s.map?.dispose()
      s.map = null
      s.mapSize.set(shadow, shadow)
    }
    this.quarry.forEach((mesh, index) => {
      mesh.visible = index < layers
    })
  }
  private mat(color: string) {
    let m = this.materials.get(color)
    if (!m) {
      m = new T.MeshStandardMaterial({
        color,
        roughness: 0.92,
        map: this.surface,
      })
      m.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
 #if defined(USE_INSTANCING) && defined(USE_MAP)
 vec3 metres=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 vMapUv*=vec2(abs(normal.x)>.5?metres.z:metres.x,abs(normal.y)>.5?metres.z:metres.y)*0.24;
 #endif`,
        )
      }
      this.materials.set(color, m)
    }
    return m
  }
  private box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const o = this.matrix
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.rotation.set(rx, ry, rz)
    o.updateMatrix()
    let list = this.batches.get(color)
    if (!list) {
      list = []
      this.batches.set(color, list)
    }
    list.push(o.matrix.clone())
  }
  private flush() {
    for (const [color, list] of this.batches) {
      const inst = new T.InstancedMesh(this.cube, this.mat(color), list.length)
      list.forEach((m, i) => inst.setMatrixAt(i, m))
      inst.castShadow = true
      inst.receiveShadow = true
      this.scene.add(inst)
    }
    this.batches.clear()
  }
  private label(
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: string,
    ground = false,
  ) {
    const k = text + color
    let m = this.marks.get(k)
    if (!m) {
      m = new T.MeshBasicMaterial({
        map: mark(text, color),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
      this.marks.set(k, m)
    }
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m)
    mesh.position.set(x, y, z)
    if (ground) mesh.rotation.x = -Math.PI / 2
    this.scene.add(mesh)
  }
  dispose() {
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>(),
      textures = new Set<T.Texture>()
    this.scene.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        geometries.add(obj.geometry)
        for (const m of Array.isArray(obj.material)
          ? obj.material
          : [obj.material]) {
          materials.add(m)
          if ('map' in m && m.map instanceof T.Texture) textures.add(m.map)
        }
        if (obj instanceof T.InstancedMesh) obj.dispose()
      }
      if (obj instanceof T.DirectionalLight) obj.shadow.dispose()
    })
    geometries.forEach((g) => g.dispose())
    materials.forEach((m) => m.dispose())
    textures.forEach((t) => t.dispose())
    this.scene.clear()
  }
}
