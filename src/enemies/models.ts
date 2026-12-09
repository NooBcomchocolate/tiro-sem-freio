import type { Object3D } from 'three'
import type { Enemy } from './Enemy'
import { palettes, U } from './roster'

export type Shape =
  'plate' | 'core' | 'drum' | 'ring' | 'hull' | 'cone' | 'gate' | 'arch' | 'hub'
export type Part = (
  shape: Shape,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  roll?: number,
  pitch?: number,
  yaw?: number,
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
export interface EnemyVisual {
  root: Object3D
  animate?: (enemy: Enemy, now: number, alpha: number) => void
  dispose: () => void
}

export const canonicalModel: Model = ({
  part,
  enemy: e,
  h,
  w,
  c,
  dark,
  now,
  warning,
  gait,
}) => {
  const group = e.definition.group!,
    slot = e.definition.slot!
  const [, panel, signal] = palettes[group]
  const act = e.phase === 'attack'
  const pose = warning
    ? Math.max(0, 1 - e.timer / (e.windupDuration || 1))
    : act
      ? 1
      : 0
  const flash = e.flashUntil > now
  const glow = flash ? 0xfff7d7 : signal
  const roll = gait * 0.8
  const hover = Math.sin(now * 5 + e.life) * 0.027
  const draw = (
    shape: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    r = 0,
    p = 0,
    yRot = 0,
  ) =>
    part(shape, color, x * w, y * h, z * w, sx * w, sy * h, sz * w, r, p, yRot)
  const visor = (y: number, z: number, width: number, x = 0) => {
    draw('plate', dark, x, y, z, width, 0.095, 0.1, roll)
    draw(
      'plate',
      glow,
      x,
      y + 0.005,
      z + 0.063,
      width * 0.77,
      0.031,
      0.04,
      roll,
    )
  }
  const steps = (count: number, spread = 0.33, length = 0.35, feet = 0.38) => {
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) * 2 * Math.PI) / count
      const x = spread * Math.sin(angle),
        z = count === 2 ? 0 : spread * Math.cos(angle)
      const step = gait * (i % 2 ? -1 : 1)
      draw(
        'plate',
        panel,
        x,
        length * 0.52 + Math.abs(step) * 0.17,
        z + step,
        0.14,
        length,
        0.16,
        -x * 0.55,
        step * 3,
      )
      draw(
        'hull',
        dark,
        x * 1.14,
        0.06 + Math.abs(step) * 0.2,
        z + 0.08 + step,
        0.22,
        0.105,
        feet,
      )
    }
  }
  const tracks = (length: number) => {
    for (const side of [-1, 1]) {
      draw('gate', dark, side * 0.41, 0.17, 0, 0.25, 0.3, length)
      for (let i = -1; i <= 1; i++) {
        const z = i * length * 0.27
        draw(
          'hub',
          panel,
          side * 0.53,
          0.16,
          z,
          0.07,
          0.17,
          0.19,
          0,
          e.travel * 7,
        )
        draw(
          'plate',
          c,
          side * 0.55,
          0.16,
          z,
          0.045,
          0.05,
          0.13,
          0,
          e.travel * 7,
        )
      }
    }
  }
  if (group === 'melee') return
  if (group === 'mage') {
    const y = 0.57 + (slot >= 3 ? hover : 0)
    if (slot === 0 || slot === 2) {
      steps(slot === 0 ? 2 : 3, 0.29, 0.24, 0.3)
      draw(
        slot === 0 ? 'drum' : 'hull',
        c,
        0,
        0.47 - pose * 0.07,
        0,
        0.96,
        0.51,
        0.88,
      )
      draw('hull', slot === 0 ? signal : panel, 0, 0.48, 0.36, 0.64, 0.3, 0.32)
      draw(
        'drum',
        c,
        0,
        0.77 + pose * 0.14,
        -0.02,
        0.9,
        0.16,
        0.86,
        roll,
        pose * -0.65,
      )
      if (slot === 2) {
        draw('arch', dark, 0, 0.45, 0.48, 0.69, 0.39, 0.43)
        for (const side of [-1, 1])
          draw(
            'arch',
            panel,
            side * 0.49,
            0.46,
            0,
            0.34,
            0.28,
            0.32,
            side * 0.4,
            Math.PI / 2,
          )
      } else {
        for (const side of [-1, 1]) {
          draw(
            'plate',
            panel,
            side * 0.4,
            0.49,
            0.18,
            0.08,
            0.45,
            0.12,
            side * 0.12,
          )
          draw(
            'plate',
            dark,
            side * 0.23,
            0.77 + pose * 0.14,
            0.4,
            0.16,
            0.08,
            0.11,
            side * 0.22,
          )
        }
        draw(
          'cone',
          signal,
          0,
          0.89 + pose * 0.12,
          0,
          0.18,
          0.22 + 0.04 * Math.sin(now * 15),
          0.18,
        )
      }
      visor(0.6, 0.55, 0.37)
    } else if (slot === 1) {
      steps(2, 0.34, 0.66, 0.34)
      draw('cone', c, 0, 0.62, 0, 0.85, 0.68, 0.64, Math.PI)
      draw(
        'drum',
        panel,
        0.38,
        0.41 + pose * 0.12,
        0.35,
        0.12,
        0.59,
        0.13,
        -0.36,
        -0.46 - pose,
      )
      draw(
        'cone',
        signal,
        0.28,
        0.16 + pose * 0.17,
        0.52,
        0.18,
        0.22,
        0.18,
        Math.PI,
      )
      visor(0.8, 0.24, 0.42)
    } else {
      draw(slot === 3 ? 'core' : 'hull', c, 0, y, 0, 0.76, 0.61, 0.66)
      draw('hull', glow, 0, y, 0.3, 0.53, 0.28, 0.19)
      if (slot === 4) {
        draw('drum', c, 0, 0.82 + hover, 0, 1.14, 0.14, 1.1, 0, pose * 0.25)
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + Math.PI / 4
          const primed = e.marks.some(
            (mark) => mark.order === 1 + (i % 2) && mark.tone === 'active',
          )
          draw(
            'arch',
            primed ? signal : panel,
            Math.sin(a) * 0.41,
            y,
            Math.cos(a) * 0.41,
            0.51,
            0.62 - (primed ? 0.17 : 0),
            0.27,
            a,
            -0.43,
            a,
          )
        }
      } else
        for (let i = 0; i < 2; i++) {
          const a = now + (i * Math.PI) / 2
          draw(
            'ring',
            panel,
            0,
            y,
            0,
            1.15 + pose * 0.21,
            0.8,
            1.14 + pose * 0.21,
            a,
            Math.PI / 2 + a * 0.21,
            a,
          )
        }
      visor(y + 0.04, 0.4, 0.37)
    }
    return
  }
  if (group === 'ranger') {
    const recoil = Math.max(0, e.impactUntil - now) * 0.9
    if (slot === 4) {
      draw('core', c, 0, 0.63 + hover, 0, 0.82, 0.65, 0.76, 0, 0.19, now * 0.8)
      for (let i = 0; i < 3; i++) {
        const a = now * 2 + (i * 2 * Math.PI) / 3
        draw(
          'gate',
          panel,
          Math.cos(a) * 0.42,
          0.61 + hover,
          Math.sin(a) * 0.42,
          0.34,
          0.4,
          0.2,
          a,
          0.24,
          a,
        )
      }
    } else {
      if (slot === 1) tracks(0.86)
      else
        steps(
          slot === 2 ? 4 : slot === 3 ? 3 : 2,
          0.34,
          slot === 3 ? 0.69 : 0.33,
          slot === 0 ? 0.55 : 0.33,
        )
      draw(
        slot === 0 || slot === 2 ? 'hull' : 'drum',
        c,
        0,
        0.58,
        -recoil,
        slot === 3 ? 0.49 : 0.96,
        slot === 3 ? 0.3 : 0.43,
        0.71,
        roll,
      )
    }
    if (slot === 0)
      for (const side of [-1, 1]) {
        draw(
          'gate',
          panel,
          side * 0.34,
          0.56,
          0.09,
          0.19,
          0.27,
          0.5,
          side * 0.29,
        )
        draw('plate', dark, side * 0.35, 0.71, 0.12, 0.14, 0.064, 0.36)
      }
    if (slot === 2)
      for (const side of [-1, 1]) {
        draw(
          'cone',
          panel,
          side * 0.46,
          0.56,
          0.02,
          0.25,
          0.24,
          0.26,
          -side * 1.18,
        )
        draw(
          'hull',
          dark,
          side * 0.5,
          0.33,
          -0.22,
          0.22,
          0.15,
          0.3,
          side * 0.52,
        )
      }
    if (slot === 3) {
      draw('drum', dark, 0, 0.62, 0.4 - recoil, 0.23, 0.56, 0.2, 0, Math.PI / 2)
      draw(
        'ring',
        glow,
        0,
        0.62,
        0.56 - recoil,
        0.26,
        0.7,
        0.26,
        0,
        Math.PI / 2,
      )
    }
    const barrels = slot === 1 ? 3 : slot === 2 ? 5 : 1
    for (let i = 0; i < barrels; i++) {
      const centered = i - (barrels - 1) / 2
      draw(
        'drum',
        panel,
        centered * 0.15,
        0.62 + (slot === 1 ? Math.sin(now * 28 + i) * 0.05 : 0),
        0.31 - recoil,
        slot === 3 ? 0.18 : 0.21,
        slot === 3 ? 0.33 : 0.27,
        0.21,
        0,
        Math.PI / 2,
        centered * 0.13,
      )
      draw(
        'core',
        glow,
        centered * 0.19,
        0.62,
        0.48 - recoil,
        0.11,
        0.075,
        0.09,
      )
    }
    visor(0.77, 0.31 - recoil, 0.41)
    return
  }
  if (group === 'suporte') {
    steps(slot === 2 ? 4 : 2, 0.36, slot === 3 ? 0.45 : 0.29, 0.34)
    if (slot === 0) {
      draw('plate', panel, 0, 0.57, 0, 0.78, 0.54, 0.64)
      draw('plate', glow, 0, 0.57, 0.35, 0.5, 0.071, 0.05)
      draw('plate', glow, 0, 0.57, 0.35, 0.125, 0.25, 0.05)
      for (const side of [-1, 1])
        draw(
          'cone',
          c,
          side * 0.43,
          0.6,
          0.17 + pose * 0.1,
          0.21,
          0.32,
          0.2,
          side * -0.33,
          0.7,
        )
    } else if (slot === 1) {
      draw('hull', c, 0, 0.58, 0.03, 0.73, 0.58, 0.7)
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3 + Math.PI
        draw(
          'hull',
          panel,
          Math.sin(a) * (0.35 + pose * 0.18),
          0.57,
          Math.cos(a) * (0.36 + pose * 0.18),
          0.47,
          0.63,
          0.22,
          a * 0.14 + pose * 0.32,
          0,
          a,
        )
      }
      draw('core', glow, 0, 0.64, 0.38, 0.44, 0.29, 0.2, 0, 0, now)
    } else if (slot === 3) {
      draw('arch', panel, 0, 0.49, 0, 1.14, 0.94, 1.15)
      for (const side of [-1, 1]) {
        draw('plate', panel, side * 0.4, 0.37, -0.06, 0.17, 0.49, 0.23)
        draw('plate', c, side * 0.43, 0.21, 0.08, 0.25, 0.3, 0.38, -side * 0.1)
      }
      for (const side of [-1, 1])
        draw(
          'ring',
          side > 0 ? glow : c,
          0,
          0.55,
          0.21 + side * 0.06,
          0.68,
          1,
          0.68,
          0,
          Math.PI / 2 + side * (0.28 + pose * 0.58),
          side * now * 1.7,
        )
      draw('core', glow, 0, 0.55, 0.19, 0.2, 0.17, 0.15, 0, 0, now)
    } else {
      draw(
        slot === 2 ? 'cone' : 'drum',
        slot === 2 ? c : panel,
        0,
        0.58,
        0,
        0.88,
        0.56,
        0.77,
        slot === 2 ? Math.PI : roll,
      )
      for (const side of [-1, 1])
        draw(
          'drum',
          glow,
          side * 0.47,
          0.59,
          0.2,
          0.105,
          0.32,
          0.11,
          Math.sin(now * 9) * side * (0.3 + pose),
        )
    }
    visor(0.79, 0.29, 0.44)
    return
  }
  if (group === 'tank') {
    if (slot === 2) tracks(0.91)
    else
      steps(
        slot === 3 ? 4 : 2,
        slot === 4 ? 0.41 : 0.34,
        slot === 4 ? 0.49 : 0.4,
        0.47,
      )
    draw(
      slot === 0 ? 'hull' : slot === 1 || slot === 4 ? 'plate' : 'drum',
      c,
      0,
      slot === 2 ? 0.49 : 0.58,
      -0.04,
      slot === 4 ? 0.74 : 0.97,
      slot === 2 ? 0.48 : 0.6,
      0.89,
      roll,
    )
    if (slot === 1 || slot === 2) {
      draw('hull', glow, slot === 2 ? -0.2 : 0, 0.75, -0.03, 0.42, 0.3, 0.52)
      draw('drum', dark, 0.3, 0.79, -0.29, 0.11, 0.29, 0.14)
    }
    if (slot === 3) {
      draw('drum', dark, 0, 0.85 - pose * 0.2, 0.03, 0.4, 0.4, 0.41)
      for (let i = 0; i < 2; i++)
        draw(
          'ring',
          panel,
          0,
          0.46 + i * 0.19,
          -0.018,
          0.99 + pose * 0.12,
          1.7,
          0.99 + pose * 0.12,
        )
    }
    const plates = slot === 4 ? [-1, 1] : [0]
    for (const [i, side] of plates.entries()) {
      if (e.guarded[i] <= 0) {
        draw('plate', glow, side * 0.34, 0.56, 0.35, 0.15, 0.24, 0.11)
        continue
      }
      draw(
        'gate',
        panel,
        side * 0.36,
        slot === 2 ? 0.38 : 0.56 + (slot === 3 ? pose * 0.25 : 0),
        slot === 1 && act ? -0.36 : 0.42,
        slot === 4 ? 0.44 : slot === 2 ? 1.02 : 0.8,
        slot === 4 ? 0.53 : 0.34,
        0.2,
        side * -0.25,
        slot === 3 ? pose * -0.76 : 0.08,
      )
    }
    if (slot === 0)
      for (let i = 0; i < 3; i++)
        draw(
          'gate',
          c,
          0,
          0.61 + i * 0.1,
          0.14 - i * 0.14,
          0.88 - i * 0.1,
          0.18,
          0.38,
          0,
          0.29,
        )
    if (slot === 3) draw('drum', glow, 0, 0.53, 0.47, 0.3, 0.25, 0.22)
    visor(slot === 2 ? 0.76 : 0.86, 0.31, 0.43)
    return
  }
  const open = e.encounter?.state === 'exposed'
  const apart = open ? 0.13 : 0
  steps(
    slot === 3 ? 4 : 2,
    slot === 2 ? 0.36 : 0.25,
    slot === 2 ? 0.3 : 0.43,
    0.34,
  )
  if (slot === 0) {
    draw('hull', c, 0, 0.56, 0, 0.73, 0.57, 0.71)
    for (const side of [-1, 1]) {
      draw(
        'gate',
        panel,
        side * (0.45 + apart),
        0.7,
        0.17,
        0.31,
        0.39,
        0.4,
        side * (-0.45 - apart),
      )
      draw(
        'plate',
        signal,
        side * (0.29 + apart),
        0.52,
        0.33,
        0.06,
        0.24,
        0.1,
        side * -0.38,
      )
    }
    draw('cone', panel, 0, 0.91, 0.07, 0.39, 0.24, 0.32)
  } else if (slot === 1) {
    draw('drum', c, 0, 0.57, 0, 0.75, 0.62, 0.58)
    draw('plate', panel, 0, 0.94, 0.01, 0.67, 0.12, 0.48)
    for (const side of [-1, 1]) {
      draw(
        'plate',
        panel,
        side * (0.36 + apart),
        0.57,
        0.18,
        0.25,
        0.65,
        0.35,
        side * -0.18,
      )
      draw(
        'plate',
        signal,
        side * (0.26 + apart),
        0.73,
        0.38,
        0.07,
        0.19,
        0.05,
        side * -0.18,
      )
      draw('gate', panel, side * 0.39, 0.79, -0.03, 0.32, 0.16, 0.49)
    }
    draw('plate', signal, 0, 0.65, 0.39, 0.09, 0.18, 0.05)
  } else if (slot === 2) {
    draw('hull', c, 0, 0.53, -0.13, 1.12, 0.66, 1.15)
    draw('hull', panel, 0, 0.62, 0.23, 0.68, 0.47, 0.55, 0, pose * 0.1)
    draw('plate', signal, 0, 0.53, -0.68, 0.048, 0.36, 0.04)
    for (const side of [-1, 1]) {
      draw(
        'hull',
        c,
        side * (0.35 + apart),
        0.7,
        -0.04,
        0.4,
        0.34,
        0.66,
        side * -0.24,
      )
      draw(
        'cone',
        panel,
        side * (0.27 + apart),
        0.65,
        0.5,
        0.18,
        0.51,
        0.21,
        -side * 0.46,
        1.19,
      )
    }
  } else if (slot === 3) {
    draw('cone', c, 0, 0.68, 0, 0.66, 0.38, 0.62, Math.PI)
    draw('cone', c, 0, 0.44, 0, 0.69, 0.36, 0.63)
    draw('drum', panel, 0, 0.89, 0, 0.7, 0.075, 0.64)
    draw('drum', panel, 0, 0.27, 0, 0.7, 0.075, 0.64)
    for (const side of [-1, 1])
      draw(
        'plate',
        panel,
        side * (0.32 + apart),
        0.58,
        0.13,
        0.068,
        0.63,
        0.11,
        side * -0.18,
      )
    for (let i = 0; i < 5; i++)
      draw(
        'core',
        signal,
        Math.sin(now * 7 + i) * 0.11,
        0.38 + ((now * 0.36 + i * 0.11) % 0.32),
        0.37,
        0.042,
        0.034,
        0.048,
        0,
        0,
        now + i,
      )
  } else {
    draw('cone', c, 0, 0.52, 0, 0.97, 0.61, 0.98)
    draw('drum', panel, 0, 0.26, 0, 0.98, 0.1, 0.99)
    for (const side of [-1, 1]) {
      draw(
        'arch',
        panel,
        side * (0.35 + apart),
        0.93,
        0.14,
        0.5,
        0.46,
        0.37,
        side * -1.03,
      )
      draw(
        'gate',
        panel,
        side * (0.39 + apart),
        0.67,
        -0.08,
        0.36,
        0.24,
        0.5,
        side * -0.33,
      )
    }
    for (let i = 0; i < 3; i++) {
      const a = now * 0.9 + i * 1.9
      const pulse = e.marks.some(
        (mark) => mark.order === i + 1 && mark.tone === 'active',
      )
      const radius =
        (i === 0 ? 1.51 : i === 1 ? 1.33 : 1.17) * (pulse ? 0.85 : 1) + hover
      draw(
        'ring',
        pulse ? 0xffec8e : signal,
        0,
        0.51 + i * 0.15,
        0,
        radius,
        0.96,
        radius,
        a,
        a * 0.48,
      )
    }
  }
  if (slot === 0)
    for (let i = 0; i < 3; i++) {
      if (!e.encounter?.sealLive('selo-' + i)) continue
      const r = 0.23 * U
      part(
        'core',
        glow,
        i === 2 ? 0 : (i ? 0.92 : -0.92) * e.radius,
        (i === 2 ? 0.97 : 0.74) * h,
        i === 2 ? 0.14 : 0.57 * e.radius,
        r * 2,
        r * 2,
        r * 2,
      )
    }
  draw(
    'core',
    open ? 0xffdd79 : c,
    0,
    0.53,
    0.42,
    open ? 0.54 : 0.26,
    open ? 0.28 : 0.12,
    0.28,
  )
  visor(
    slot === 2 ? 0.7 : 0.86,
    slot === 2 ? 0.51 : 0.27,
    slot === 1 ? 0.32 : 0.41,
  )
}
