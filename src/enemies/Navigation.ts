import R from '@dimforge/rapier3d-compat'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import { vec, type Vec3 } from '../shared/math'
import type { Arena } from '../world/arenas/contracts'

export const rotation = { x: 0, y: 0, z: 0, w: 1 }
export const scenery =
  R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_KINEMATIC
export const distance = (a: Vec3, b: Vec3) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const above = (p: Vec3, h: number) => vec(p.x, p.y + h, p.z)
interface Node {
  at: Vec3
  edges: Node[]
  next?: Node
  cost: number
}
export const navigationTuning = {
  spacing: 2.5,
  minimumNormal: 0.76,
  stepRatio: 0.6,
}

/** Bake static topology once. A reverse breadth-first field serves the entire horde. */
export class Navigation {
  private grid = new Map<string, Node[]>()
  readonly reachable: Node[]
  private spacing: number
  private goal?: Node
  private ray = new R.Ray(vec(), vec())
  constructor(
    private physics: CapsuleWorld,
    arena: Arena,
  ) {
    const spacing = (this.spacing =
      arena.navigation?.spacing ?? navigationTuning.spacing)
    if (!Number.isFinite(spacing) || spacing <= 0)
      throw Error('Espaçamento de navegação inválido')
    const bounds = arena.navigation?.bounds
    const blocks = arena.blocks
    const minX = Math.ceil(
      (bounds?.min.x ?? Math.min(...blocks.map((b) => b.at.x - b.size.x / 2))) /
        spacing,
    )
    const maxX = Math.floor(
      (bounds?.max.x ?? Math.max(...blocks.map((b) => b.at.x + b.size.x / 2))) /
        spacing,
    )
    const minZ = Math.ceil(
      (bounds?.min.z ?? Math.min(...blocks.map((b) => b.at.z - b.size.z / 2))) /
        spacing,
    )
    const maxZ = Math.floor(
      (bounds?.max.z ?? Math.max(...blocks.map((b) => b.at.z + b.size.z / 2))) /
        spacing,
    )
    const top =
      (bounds?.max.y ??
        Math.max(
          ...blocks.map(
            (b) => b.at.y + Math.hypot(b.size.x, b.size.y, b.size.z),
          ),
        )) + 2
    const footprint = new R.Capsule(0.45, 0.85)
    for (let ix = minX; ix <= maxX; ix++)
      for (let iz = minZ; iz <= maxZ; iz++) {
        const x = ix * spacing,
          z = iz * spacing
        this.ray.origin = vec(x, top, z)
        this.ray.dir = vec(0, -1, 0)
        const heights: number[] = []
        physics.world.intersectionsWithRay(
          this.ray,
          top - (bounds?.min.y ?? -100),
          true,
          (hit) => {
            if (hit.normal.y >= navigationTuning.minimumNormal)
              heights.push(top - hit.timeOfImpact + 0.045)
            return true
          },
          scenery,
        )
        const column: Node[] = []
        for (const y of heights.sort((a, b) => b - a)) {
          if (column.some((n) => Math.abs(n.at.y - y) < 0.01)) continue
          const at = vec(x, y, z)
          if (
            physics.world.intersectionWithShape(
              above(at, 1.4),
              rotation,
              footprint,
              scenery,
            )
          )
            continue
          const node: Node = { at, edges: [], cost: Infinity }
          for (const other of [
            ...(this.grid.get(ix - 1 + ',' + iz) ?? []),
            ...(this.grid.get(ix + ',' + (iz - 1)) ?? []),
          ]) {
            if (
              !other ||
              Math.abs(at.y - other.at.y) > spacing * navigationTuning.stepRatio
            )
              continue
            const from = above(other.at, 1.4),
              delta = vec(
                at.x - other.at.x,
                at.y - other.at.y,
                at.z - other.at.z,
              )
            if (
              physics.world.castShape(
                from,
                rotation,
                delta,
                footprint,
                0,
                1,
                true,
                scenery,
              )
            )
              continue
            node.edges.push(other)
            other.edges.push(node)
          }
          column.push(node)
        }
        if (column.length) this.grid.set(ix + ',' + iz, column)
      }
    const start = this.closest(
      arena.spawn,
      Array.from(this.grid.values()).flat(),
    )
    this.reachable = start ? this.flood(start) : []
    const reached = new Set(this.reachable)
    for (const [key, column] of this.grid)
      this.grid.set(
        key,
        column.filter((n) => reached.has(n)),
      )
  }
  private closest(p: Vec3, nodes: Node[]) {
    let best: Node | undefined,
      min = Infinity
    for (const node of nodes) {
      const d = distance(p, node.at)
      if (d < min) {
        min = d
        best = node
      }
    }
    return best
  }
  private near(p: Vec3) {
    const spacing = this.spacing
    const x = Math.round(p.x / spacing),
      z = Math.round(p.z / spacing)
    const local = this.closest(p, this.grid.get(x + ',' + z) ?? [])
    if (local && Math.abs(local.at.y - p.y) < 2) return local
    const candidates: Node[] = []
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const n = this.grid.get(x + i + ',' + (z + j))
        if (n) candidates.push(...n)
      }
    return this.closest(p, candidates.length ? candidates : this.reachable)
  }
  private flood(goal: Node) {
    goal.cost = 0
    goal.next = undefined
    const queue = [goal]
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i]
      for (const neighbor of n.edges)
        if (neighbor.cost === Infinity) {
          neighbor.next = n
          neighbor.cost = n.cost + 1
          queue.push(neighbor)
        }
    }
    return queue
  }
  target(p: Vec3) {
    const goal = this.near(p)
    if (!goal || goal === this.goal) return
    this.goal = goal
    for (const n of this.reachable) n.cost = Infinity
    this.flood(goal)
  }
  waypoint(p: Vec3, player: Vec3, detour: number) {
    const n = this.near(p)
    if (!n) return player
    if (detour && n.edges.length)
      return n.edges[(detour - 1) % n.edges.length].at
    return n.next?.at ?? player
  }
  retreat(p: Vec3, player: Vec3) {
    const node = this.near(p)
    if (!node) return p
    return node.edges.reduce(
      (best, n) =>
        distance(n.at, player) > distance(best.at, player) ? n : best,
      node,
    ).at
  }
  visible(from: Vec3, to: Vec3) {
    this.ray.origin = from
    this.ray.dir = vec(to.x - from.x, to.y - from.y, to.z - from.z)
    return !this.physics.world.castRay(this.ray, 1, true, scenery)
  }
}

export type NavigationField = Pick<
  Navigation,
  'reachable' | 'target' | 'visible' | 'retreat' | 'waypoint'
> & { dispose?: () => void }
