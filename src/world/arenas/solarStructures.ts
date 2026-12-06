import { vec } from '../../shared/math'
import type { Block, Finish } from './contracts'
export const collector = { x: 1.75, y: 18.8, z: -34.4, radius: 9.8 }
export const towerX = 19.5
export function structures() {
  const parts: Block[] = []
  const add = (
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    finish: Finish,
    roll = 0,
  ) =>
    parts.push({
      id,
      at: vec(x, y, z),
      size: vec(w, h, d),
      finish,
      pitch: 0,
      roll,
    })
  const ring = collector
  for (let i = 0; i < 36; i++) {
    const angle = (i * Math.PI) / 18,
      rad = ring.radius - 0.66
    add(
      'collector-segment-' + i,
      ring.x + Math.sin(angle) * rad,
      ring.y + Math.cos(angle) * rad,
      ring.z,
      1.68,
      1.56,
      2.12,
      'metal',
      -angle,
    )
  }
  for (const side of [-1, 1])
    add(
      'collector-support-' + side,
      ring.x + side * 7.4,
      8,
      -32.5,
      1.3,
      16,
      1.4,
      'metal',
      -side * 0.13,
    )
  add('east-crown', towerX, 15.9, -21, 10.7, 1.1, 12.1, 'metal')
  add('east-roof', towerX, 16.56, -21, 11.1, 0.28, 12.5, 'chalk')
  // A suspended maintenance walkway joins the launch platforms.
  add('service-bridge', 9.9, 6, -25.2, 12, 0.6, 2.6, 'metal')
  for (const [x, z, h, length] of [
    [-32, 11, 6, 6],
    [-27, -26, 11.2, 9],
    [20, -18, 4, 9],
    [9.9, -26.45, 6.3, 12],
  ]) {
    for (const y of [h + 0.52, h + 1])
      add('rail-' + x + '-' + y, x, y, z, length, 0.075, 0.075, 'metal')
    for (let i = 0; i < 6; i++)
      add(
        'post-' + x + '-' + i,
        x - length / 2 + (i * length) / 5,
        h + 0.51,
        z,
        0.08,
        1,
        0.08,
        'metal',
      )
  }
  return parts
}
