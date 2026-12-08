import type { Object3D } from 'three'
import type { Enemy } from './Enemy'
export type Part = (
  shape: 'plate' | 'core' | 'drum' | 'ring',
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilt?: number,
) => void
export interface Pose {
  part: Part
  enemy: Enemy
  now: number
  alpha: number
  h: number
  w: number
  c: number
  dark: number
  glow: number
  warning: boolean
  gait: number
}
export type Model = (pose: Pose) => void
export const models: Record<string, Model> = {
  rusher: ({ part, h, w, c }) => {
    part('core', c, 0, h * 0.46, 0, w * 1.1, h * 0.67, w * 1.05)
    for (const side of [-1, 1])
      part(
        'plate',
        c,
        side * w * 0.42,
        h * 0.4,
        w * 0.26,
        w * 0.2,
        h * 0.5,
        w * 0.24,
        -side * 0.42,
      )
  },
  leaper: ({ part, h, w, c, warning, gait }) => {
    part('drum', c, 0, h * 0.51, 0, w * 0.68, h * 0.52, w * 0.7)
    for (const side of [-1, 1])
      part(
        'plate',
        c,
        side * w * 0.31,
        h * 0.23,
        w * 0.02,
        w * 0.23,
        h * 0.52,
        w * 0.33,
        side * (warning ? 0.68 : 0.24) + gait,
      )
  },
  shooter: ({ part, h, w, c, dark, glow }) => {
    part('plate', c, 0, h * 0.46, 0, w, h * 0.48, w * 0.73)
    part(
      'plate',
      dark,
      w * 0.4,
      h * 0.56,
      w * 0.46,
      w * 0.38,
      h * 0.17,
      w * 1.4,
    )
    part(
      'plate',
      glow,
      w * 0.4,
      h * 0.56,
      w * 1.14,
      w * 0.27,
      h * 0.11,
      w * 0.07,
    )
  },
  tank: ({ part, h, w, c, dark }) => {
    part('drum', dark, 0, h * 0.3, 0, w, h * 0.52, w)
    part('plate', c, 0, h * 0.47, w * 0.29, w * 1.05, h * 0.51, w * 0.43)
    part('core', 0xffc647, 0, h * 0.53, -w * 0.51, w * 0.48, w * 0.48, w * 0.48)
  },
  support: ({ part, h, w, c }) => {
    part('core', c, 0, h * 0.45, 0, w, h * 0.69, w)
    part('ring', c, 0, h * 0.65, 0, w * 1.55, 1, w * 1.55)
  },
}

export interface EnemyVisual {
  root: Object3D
  animate?: (enemy: Enemy, now: number, alpha: number) => void
  dispose: () => void
}
