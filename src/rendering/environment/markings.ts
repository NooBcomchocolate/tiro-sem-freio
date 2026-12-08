import type { Block } from '../../world/arenas/contracts'
import * as T from 'three'
import { dark, safety, type Drawing } from './drawing'
export function markCourse(drawing: Drawing) {
  // Painted track boundaries, expansion joints, braking marks and lane stencils.
  for (const x of [-14, 14]) {
    drawing.box(x, 0.012, 17, 0.15, 0.02, 37, '#d1ba8d')
    drawing.box(x + 0.3, 0.011, 17, 0.05, 0.02, 37, '#d1ba8d')
  }
  for (let z = -32; z < 38; z += 6) {
    drawing.box(0, 0.007, z, 67.6, 0.012, 0.025, '#655f54')
    for (const x of [-12.8, 0.5])
      drawing.box(x, 0.012, z, 0.14, 0.02, 1.9, '#bcae93')
  }
  for (let x = -30; x < 33; x += 7.6)
    drawing.box(x, 0.007, 1.5, 0.025, 0.012, 75, '#655f54')
  for (let i = 0; i < 10; i++) {
    drawing.box(-11 + i * 0.65, 0.018, 15, 0.32, 0.025, 2.4, '#d08a4b', 0, -0.6)
    drawing.box(
      8.7 + i * 0.59,
      1.64,
      13.51,
      0.28,
      0.55,
      0.025,
      dark,
      0,
      0,
      -0.38,
    )
  }
  drawing.label('01', 1.9, 0.033, 13.3, 4.8, 3.1, '#dac7a1', true)
  drawing.label('02', -8.99, 5.65, 1.52, 1.27, 0.83, '#645d4c')
  for (let i = 0; i < 8; i++) {
    drawing.box(15.1 + i * 1.45, 4.02, -5.6, 0.36, 0.035, 1.7, safety, 0, -0.48)
    drawing.box(-24.6 + i * 1.1, 3.015, -4, 0.11, 0.025, 1.9, '#ece0b7')
  }
  drawing.box(-2.46, 5.7, -10.1, 0.07, 2.5, 8.5, safety)
  for (const [x, h, z] of [
    [-9, 7, 1.5],
    [-3.2, 8, -5.5],
    [-9, 10, -14],
  ]) {
    drawing.box(x, h - 0.65, z + 0.035, 1.4, 1.05, 0.06, safety)
    for (let i = 0; i < 3; i++)
      drawing.box(
        x - 0.46 + i * 0.43,
        h - 0.64,
        z + 0.08,
        0.15,
        0.73,
        0.045,
        dark,
        0,
        0,
        -0.28,
      )
  }
  for (const z of [8, 11.6, 15.2])
    for (const side of [-1, 1])
      drawing.box(
        -4.1 + side * 0.56,
        0.026,
        z,
        0.38,
        0.032,
        1.66,
        '#d8c8a6',
        0,
        -side * 0.71,
      )
  for (let k = 0; k < 9; k++)
    drawing.box(
      4.5 + k * 1.34,
      5.98,
      -23.89,
      0.45,
      0.49,
      0.07,
      safety,
      0,
      0,
      -0.48,
    )
  // Two slack service lines run behind the collector, silhouetted against distant rock.
  for (const offset of [0, 0.28]) {
    const curve = new T.QuadraticBezierCurve3(
      new T.Vector3(-26, 12 + offset, -35),
      new T.Vector3(-14, 8.4 + offset, -37),
      new T.Vector3(-5.8, 12.4 + offset, -33),
    )
    drawing.scene.add(
      new T.Mesh(
        new T.TubeGeometry(curve, 16, 0.034, 4, false),
        drawing.mat(dark),
      ),
    )
  }
  // Floodlight masts stand beyond the running lanes.
  for (const [x, z] of [
    [-36, -11],
    [37, 2],
    [-20, -41],
    [22, -44],
  ]) {
    drawing.box(x, 7, z, 0.27, 14, 0.29, dark)
    drawing.box(x, 14.2, z, 3.4, 0.56, 0.68, dark)
    for (let i = 0; i < 5; i++)
      drawing.box(
        x - 1.26 + i * 0.63,
        14.24,
        z + 0.35,
        0.44,
        0.29,
        0.06,
        '#fce6b0',
      )
  }
}

export function markFacades(drawing: Drawing, blocks: readonly Block[]) {
  for (const b of blocks) {
    // Reveal the structural panel grid on tall facades.
    if (b.size.y > 2.5 && !b.roll) {
      const { x, y, z } = b.at,
        s = b.size
      const front = z + s.z / 2 + 0.009
      drawing.box(x, y + s.y / 2 - 0.35, front, s.x, 0.12, 0.04, dark)
      drawing.box(x, y - s.y / 2 + 0.29, front, s.x, 0.58, 0.035, '#877b66')
      for (let u = -s.x / 2 + 2.8; u < s.x / 2 - 0.13; u += 3.2)
        drawing.box(x + u, y, front, 0.033, s.y, 0.025, '#8e826e')
      for (let v = -s.y / 2 + 2.4; v < s.y / 2 - 0.38; v += 3.3)
        drawing.box(x, y + v, front, s.x, 0.032, 0.024, '#918571')
    }
  }
}
