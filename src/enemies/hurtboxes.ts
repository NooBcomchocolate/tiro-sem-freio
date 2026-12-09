import R from '@dimforge/rapier3d-compat'
import type { Enemy } from './Enemy'
import type { ExtraRegion } from './armor'
import { yaw, offset } from './attacks'
import { joint, pivot, type Articulation } from './meleePose'
import { above } from './Navigation'
import { vec } from '../shared/math'

// Height and width fractions in the same local space as the model pivots.
const bodies = {
  mage: [
    [0.47, 0.48, 0.51, 0.44],
    [0.62, 0.37, 0.68, 0.32],
    [0.47, 0.48, 0.51, 0.44],
    [0.57, 0.38, 0.61, 0.33],
    [0.65, 0.38, 0.62, 0.41],
  ],
  ranger: [
    [0.58, 0.48, 0.43, 0.36],
    [0.58, 0.48, 0.43, 0.36],
    [0.58, 0.48, 0.43, 0.36],
    [0.58, 0.25, 0.3, 0.36],
    [0.63, 0.41, 0.65, 0.38],
  ],
  suporte: [
    [0.57, 0.39, 0.54, 0.32],
    [0.58, 0.43, 0.57, 0.31],
    [0.58, 0.43, 0.56, 0.38],
    [0.58, 0.49, 0.61, 0.31],
    [0.58, 0.44, 0.56, 0.38],
  ],
  tank: [
    [0.58, 0.49, 0.6, 0.45],
    [0.58, 0.49, 0.6, 0.45],
    [0.58, 0.49, 0.6, 0.45],
    [0.58, 0.49, 0.6, 0.45],
    [0.58, 0.49, 0.6, 0.45],
  ],
  heroi: [
    [0.56, 0.42, 0.57, 0.39],
    [0.56, 0.42, 0.57, 0.39],
    [0.56, 0.42, 0.57, 0.39],
    [0.56, 0.42, 0.57, 0.39],
    [0.56, 0.42, 0.57, 0.39],
  ],
}

export const enemyYaw = (e: Enemy) => {
  const a = yaw(e.facing) / 2
  return { x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }
}

function local(e: Enemy, x: number, y: number, z: number) {
  const side = vec(e.facing.z, 0, -e.facing.x),
    width = e.radius * 2
  return offset(
    offset(above(e.position, y * e.height), side, x * width),
    e.facing,
    z * width,
  )
}

type MeleePiece = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  Articulation,
]
const legs = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): MeleePiece[] => [
  [-x, y, z, w, h, d, 'leftLeg'],
  [x, y, z, w, h, d, 'rightLeg'],
]
const arms = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): MeleePiece[] => [
  [-x, y, z, w, h, d, 'leftArm'],
  [x, y, z, w, h, d, 'rightArm'],
]
const meleeBodies: readonly MeleePiece[][] = [
  [
    [0, 0.65, 0, 0.46, 0.32, 0.43, 'body'],
    [0, 0.88, 0.06, 0.43, 0.18, 0.32, 'body'],
    [0, 0.25, 0, 0.25, 0.49, 0.46, 'body'],
    ...arms(0.42, 0.66, 0.06, 0.18, 0.24, 0.18),
  ],
  [
    [0, 0.37, 0, 0.76, 0.62, 0.68, 'body'],
    [0, 0.9, 0.07, 0.39, 0.17, 0.3, 'head'],
  ],
  [
    [0, 0.47, -0.02, 0.28, 0.39, 0.28, 'body'],
    [0, 0.7, 0.03, 0.26, 0.14, 0.2, 'body'],
    ...arms(0.27, 0.45, 0.13, 0.18, 0.2, 0.21),
    ...legs(0.16, 0.36, 0.01, 0.14, 0.23, 0.15),
    ...legs(0.18, 0.045, 0.055, 0.11, 0.085, 0.29),
  ],
  [
    [0, 0.61, 0, 0.38, 0.3, 0.64, 'body'],
    [0, 0.74, 0.1, 0.34, 0.18, 0.32, 'body'],
  ],
  [
    [0, 0.62, 0, 0.19, 0.31, 0.2, 'body'],
    [0, 0.84, 0, 0.14, 0.11, 0.11, 'body'],
    ...legs(0.08, 0.39, 0.02, 0.07, 0.2, 0.08),
    ...legs(0.12, 0.23, -0.01, 0.06, 0.22, 0.06),
    ...arms(0.22, 0.53, 0.05, 0.11, 0.09, 0.11),
    ...arms(0.24, 0.64, 0.05, 0.09, 0.14, 0.08),
  ],
]
function meleeRegion(e: Enemy, i: number): ExtraRegion {
  const slot = e.definition.slot!
  const [x, y, z, w, h, d, part] = meleeBodies[slot][i]
  const center = pivot(slot, part)
  return {
    shape: R.ColliderDesc.cuboid(
      (w * e.height) / 2,
      (h * e.height) / 2,
      (d * e.height) / 2,
    ),
    region: { kind: i === 1 ? 'head' : 'body' },
    oriented: true,
    position: () => {
      const pose = joint(e, part, e.now)
      const rx = pose.pitch ?? 0,
        ry = pose.yaw ?? 0,
        rz = pose.roll ?? 0
      const px = x - center.x,
        py = y - center.y,
        pz = z - center.z
      const x1 = px * Math.cos(rz) - py * Math.sin(rz)
      const y1 = px * Math.sin(rz) + py * Math.cos(rz)
      const y2 = y1 * Math.cos(rx) - pz * Math.sin(rx)
      const z2 = y1 * Math.sin(rx) + pz * Math.cos(rx)
      const lateral =
        center.x + (pose.x ?? 0) + x1 * Math.cos(ry) + z2 * Math.sin(ry)
      const frontal =
        center.z + (pose.z ?? 0) - x1 * Math.sin(ry) + z2 * Math.cos(ry)
      return vec(
        e.position.x + (lateral * e.facing.z + frontal * e.facing.x) * e.height,
        e.position.y + (center.y + y2 + (pose.y ?? 0)) * e.height,
        e.position.z + (frontal * e.facing.z - lateral * e.facing.x) * e.height,
      )
    },
  }
}

export function bodyRegion(e: Enemy): ExtraRegion {
  const group = e.definition.group
  if (group === 'melee') return meleeRegion(e, 0)
  if (!group)
    return {
      shape: R.ColliderDesc.cylinder(e.height * 0.36, e.radius),
      region: { kind: 'body' },
      position: () => above(e.position, e.height * 0.36),
    }
  const [y, width, height, depth] = bodies[group][e.definition.slot!]
  return {
    shape: R.ColliderDesc.roundCuboid(
      e.radius * width * 1.72,
      e.height * height * 0.42,
      e.radius * depth * 1.73,
      0.035,
    ),
    region: { kind: 'body' },
    position: () => local(e, 0, y, 0),
    oriented: true,
  }
}

export function headRegion(e: Enemy): ExtraRegion {
  const g = e.definition.group,
    slot = e.definition.slot!
  if (g === 'melee') return meleeRegion(e, 1)
  if (!g)
    return {
      shape: R.ColliderDesc.ball(e.height * 0.15),
      region: { kind: 'head' },
      position: () => above(e.position, e.height * 0.86),
    }
  const ratio =
    g === 'mage'
      ? [0.6, 0.8, 0.6, 0.62, 0.62][slot]
      : g === 'ranger'
        ? 0.77
        : g === 'suporte'
          ? 0.79
          : g === 'tank' && slot === 2
            ? 0.76
            : 0.86
  return {
    shape: R.ColliderDesc.roundCuboid(
      e.radius * 0.34,
      e.height * 0.055,
      e.radius * 0.19,
      0.03,
    ),
    region: { kind: 'head' },
    oriented: true,
    position: () => {
      const z =
        g === 'mage'
          ? [0.55, 0.24, 0.55, 0.4, 0.4][slot]
          : g === 'heroi'
            ? 0.27
            : 0.31
      return local(e, 0, ratio, z)
    },
  }
}

export function extremities(e: Enemy): ExtraRegion[] {
  if (e.definition.group !== 'melee') return []
  return meleeBodies[e.definition.slot!]
    .slice(2)
    .map((_, i) => meleeRegion(e, i + 2))
}
