import R from '@dimforge/rapier3d-compat'
import type { Enemy } from './Enemy'
import { vec } from '../shared/math'
import { armPose, gauntletDrop } from './meleePose'

// Coordinates in model space, divided by standing height. First two shapes
// carry the standard body and head regions used by hitscan and upgrades.
type Piece = [x: number, y: number, z: number, w: number, h: number, d: number]
const pair = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): Piece[] => [
  [-x, y, z, w, h, d],
  [x, y, z, w, h, d],
]
const parts: Record<string, Piece[]> = {
  perseguidor: [
    [0, 0.65, 0, 0.46, 0.32, 0.43],
    [0, 0.88, 0.06, 0.43, 0.18, 0.32],
    [0, 0.25, 0, 0.25, 0.49, 0.46],
    ...pair(0.42, 0.66, 0.06, 0.18, 0.24, 0.18),
  ],
  investidor: [
    [0, 0.37, 0, 0.88, 0.69, 0.68],
    [0, 0.9, 0.07, 0.39, 0.17, 0.3],
  ],
  saltador: [
    [0, 0.47, -0.02, 0.28, 0.39, 0.28],
    [0, 0.7, 0.03, 0.26, 0.14, 0.2],
    ...pair(0.27, 0.45, 0.13, 0.18, 0.2, 0.21),
    ...pair(0.16, 0.36, 0.01, 0.14, 0.23, 0.15),
    ...pair(0.18, 0.045, 0.055, 0.11, 0.085, 0.29),
  ],
  avancador: [
    [0, 0.61, 0, 0.38, 0.3, 0.64],
    [0, 0.74, 0.1, 0.34, 0.18, 0.32],
  ],
  duelista: [
    [0, 0.62, 0, 0.19, 0.31, 0.2],
    [0, 0.84, 0, 0.14, 0.11, 0.11],
    ...pair(0.08, 0.39, 0.02, 0.07, 0.2, 0.08),
    ...pair(0.12, 0.23, -0.01, 0.06, 0.22, 0.06),
    ...pair(0.22, 0.53, 0.05, 0.11, 0.09, 0.11),
    ...pair(0.24, 0.64, 0.05, 0.09, 0.14, 0.08),
  ],
}
export function meleeBodies(e: Enemy) {
  const pieces = parts[e.spec.kind]
  if (!pieces) return
  return pieces.map(([x, y, z, w, h, d], i) => {
    const collider = R.ColliderDesc.cuboid(
      (w * e.height) / 2,
      (h * e.height) / 2,
      (d * e.height) / 2,
    )
    const position = () => {
      let lateral = x,
        up = y,
        forward = z
      if (
        e.spec.kind === 'investidor' &&
        i === 1 &&
        (e.phase === 'windup' || e.phase === 'attack')
      ) {
        up -= 0.17
        forward += 0.23
      }
      if (e.spec.kind === 'saltador' && (i === 2 || i === 3))
        up += gauntletDrop(e) / 2.83
      if (
        (e.spec.kind === 'perseguidor' && i >= 3) ||
        (e.spec.kind === 'duelista' && i >= 6)
      ) {
        const side = Math.sign(x),
          duelist = e.spec.kind === 'duelista'
        const height = duelist ? 3.44 : 1.84,
          pivot = (side * (duelist ? 0.28 : 0.45)) / height
        const pose = armPose(e, side),
          cos = Math.cos(pose.angle),
          sin = Math.sin(pose.angle)
        lateral = pivot + (x - pivot) * cos + z * sin
        forward = z * cos - (x - pivot) * sin + pose.forward / height
      }
      return vec(
        e.position.x + (lateral * e.facing.z + forward * e.facing.x) * e.height,
        e.position.y + up * e.height,
        e.position.z + (forward * e.facing.z - lateral * e.facing.x) * e.height,
      )
    }
    return { collider, position }
  })
}
