import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Enemy } from '../enemies/Enemy'
import {
  articulation,
  joint,
  pivot,
  type Articulation,
} from '../enemies/meleePose'

import perseguidor from '../enemies/assets/melees/Perseguidor.glb?url'
import investidor from '../enemies/assets/melees/Investidor.glb?url'
import saltador from '../enemies/assets/melees/Saltador.glb?url'
import avancador from '../enemies/assets/melees/Avancador.glb?url'
import duelista from '../enemies/assets/melees/Duelista.glb?url'

const assets = [perseguidor, investidor, saltador, avancador, duelista]
interface Part {
  id: Articulation
  geometry: T.BufferGeometry
  mesh: T.InstancedMesh
  weapon?: number
}

export class MeleeView {
  private assets = new Map<number, Part[]>()
  private loader = new GLTFLoader()
  private material = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.24,
    roughness: 0.55,
  })
  private root = new T.Object3D()
  private piece = new T.Object3D()
  private matrix = new T.Matrix4()
  private color = new T.Color()
  private disposed = false

  constructor(private scene: T.Scene) {}

  private mesh(geometry: T.BufferGeometry, capacity: number) {
    const mesh = new T.InstancedMesh(geometry, this.material, capacity)
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return mesh
  }

  private colored(geometry: T.BufferGeometry, color: T.Color) {
    for (const name of Object.keys(geometry.attributes))
      if (name !== 'position' && name !== 'normal')
        geometry.deleteAttribute(name)
    if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals()
    const count = geometry.getAttribute('position').count
    const rgb = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) color.toArray(rgb, i * 3)
    geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
    return geometry
  }

  private bake(slot: number, scene: T.Group, parts: Part[]) {
    const bounds = new T.Box3().setFromObject(scene)
    const height = bounds.max.y - bounds.min.y
    if (!(height > 0)) throw Error('Altura inválida: ' + assets[slot])
    const groups = new Map<Articulation, T.BufferGeometry[]>()
    scene.updateMatrixWorld()
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>()
    scene.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      geometries.add(node.geometry)
      for (const material of [node.material].flat()) materials.add(material)
      if (this.disposed) return
      const g = node.geometry.index
        ? node.geometry.toNonIndexed()
        : node.geometry.clone()
      const id = articulation(slot, node.name, node.position.x)
      const material = Array.isArray(node.material)
        ? node.material[0]
        : node.material
      const color =
        material instanceof T.MeshStandardMaterial
          ? material.color
          : new T.Color(0xffffff)
      g.applyMatrix4(node.matrixWorld)
      g.translate(0, -bounds.min.y, 0).scale(1 / height, 1 / height, 1 / height)
      const center = pivot(slot, id)
      g.translate(-center.x, -center.y, -center.z)
      this.colored(g, color)
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id)!.push(g)
    })
    geometries.forEach((g) => g.dispose())
    materials.forEach((m) => m.dispose())
    for (const [id, group] of groups) {
      const geometry = mergeGeometries(group)
      group.forEach((g) => g.dispose())
      if (!geometry)
        throw Error('Geometria incompatível: ' + assets[slot] + ' / ' + id)
      if (id === 'weapon') {
        const gray = new T.Color(0xd2c7ad)
        const long = geometry.clone().scale(1, 1.18, 1.18)
        const knuckles = this.colored(
          new T.BoxGeometry(0.15, 0.07, 0.11).translate(0.18, -0.15, 0.19),
          gray,
        )
        const bat = this.colored(
          new T.CylinderGeometry(0.06, 0.03, 0.34, 9)
            .rotateX(1.06)
            .translate(0.18, -0.09, 0.28),
          new T.Color(0x855039),
        )
        const skins = [geometry, long, knuckles, bat]
        skins.forEach((g, weapon) =>
          parts.push({ id, geometry: g, mesh: this.mesh(g, 16), weapon }),
        )
      } else parts.push({ id, geometry, mesh: this.mesh(geometry, 16) })
    }
  }

  private load(slot: number) {
    const parts: Part[] = []
    this.assets.set(slot, parts)
    void this.loader
      .loadAsync(assets[slot])
      .then((asset) => this.bake(slot, asset.scene, parts))
      .catch((error: unknown) =>
        console.error('Modelo melee', assets[slot], error),
      )
    return parts
  }

  begin() {
    for (const parts of this.assets.values())
      for (const { mesh } of parts) mesh.count = 0
  }

  draw(e: Enemy, origin: T.Vector3, yaw: number, now: number) {
    const slot = e.definition.slot!
    const parts = this.assets.get(slot) ?? this.load(slot)
    if (!parts.length) return
    const root = this.root
    root.position.copy(origin)
    root.rotation.set(0, yaw, 0)
    root.scale.setScalar(e.height)
    root.updateMatrix()
    for (const part of parts) {
      if (part.weapon !== undefined && part.weapon !== e.life % 4) continue
      let mesh = part.mesh
      if (mesh.count >= mesh.instanceMatrix.count) {
        const grown = this.mesh(part.geometry, mesh.instanceMatrix.count * 2)
        grown.instanceMatrix.array.set(mesh.instanceMatrix.array)
        if (mesh.instanceColor) {
          grown.setColorAt(0, this.color)
          grown.instanceColor!.array.set(mesh.instanceColor.array)
        }
        grown.count = mesh.count
        mesh.removeFromParent()
        mesh.dispose()
        part.mesh = mesh = grown
      }
      const center = pivot(slot, part.id),
        pose = joint(e, part.id, now)
      const object = this.piece
      object.position.set(
        center.x + (pose.x ?? 0),
        center.y + (pose.y ?? 0),
        center.z + (pose.z ?? 0),
      )
      object.rotation.set(pose.pitch ?? 0, pose.yaw ?? 0, pose.roll ?? 0, 'YXZ')
      object.updateMatrix()
      this.matrix.multiplyMatrices(root.matrix, object.matrix)
      mesh.setMatrixAt(mesh.count, this.matrix)
      mesh.setColorAt(
        mesh.count++,
        this.color.setHex(e.flashUntil > now ? 0xffdf9a : 0xffffff),
      )
    }
  }

  end() {
    for (const parts of this.assets.values())
      for (const { mesh } of parts) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
  }

  dispose() {
    this.disposed = true
    for (const parts of this.assets.values())
      for (const { mesh, geometry } of parts) {
        mesh.removeFromParent()
        mesh.dispose()
        geometry.dispose()
      }
    this.assets.clear()
    this.material.dispose()
  }
}
