import * as T from 'three'
import { collector, towerX } from '../../world/arenas/solarStructures'
import { dark, safety, trim, type Drawing } from './drawing'
export function makeCollector(drawing: Drawing) {
  const { x, y, z, radius: r } = collector
  // Segmented solar collector, with a recessed lining and radial expansion joints.
  const ring = (radius: number, tube: number, depth: number, color: string) => {
    const shape = new T.Shape()
    shape.absarc(0, 0, radius, 0, Math.PI * 2, false)
    const hole = new T.Path()
    hole.absarc(0, 0, radius - tube, 0, Math.PI * 2, true)
    shape.holes.push(hole)
    const geom = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.09,
      bevelSegments: 1,
      curveSegments: 32,
      steps: 1,
    })
    const mesh = new T.Mesh(geom, drawing.mat(color))
    mesh.position.set(x, y, z - depth / 2)
    mesh.castShadow = true
    mesh.receiveShadow = true
    drawing.scene.add(mesh)
  }
  ring(r + 0.24, 0.21, 2.35, '#9a886d')
  ring(r + 0.05, 1.45, 2.1, '#5b5c51')
  ring(r - 0.63, 0.66, 2.45, dark)
  ring(r - 1.13, 0.15, 2.55, safety)
  for (let i = 0; i < 36; i++) {
    const a = (i * 2 * Math.PI) / 36
    drawing.box(
      x + Math.sin(a) * (r - 0.44),
      y + Math.cos(a) * (r - 0.44),
      z + 1.16,
      1.52,
      0.79,
      0.24,
      (i >= 5 && i <= 9) || (i >= 24 && i <= 29) ? safety : trim,
      0,
      0,
      -a,
    )
  }
  for (const d of [-1, 1]) {
    drawing.box(
      x + d * 7.3,
      10.2,
      -31.8,
      1.1,
      3.1,
      0.35,
      safety,
      0,
      0,
      -d * 0.13,
    )
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4
    const rad = r + 0.18
    drawing.box(
      x + Math.sin(a) * rad,
      y + Math.cos(a) * rad,
      z,
      1.38,
      0.9,
      3.35,
      dark,
      0,
      0,
      -a,
    )
    drawing.box(
      x + Math.sin(a) * (rad + 0.48),
      y + Math.cos(a) * (rad + 0.48),
      z,
      1.17,
      0.12,
      3.15,
      '#a89a7f',
      0,
      0,
      -a,
    )
    for (let j = -1; j <= 1; j++)
      drawing.box(
        x + Math.sin(a) * rad + Math.cos(a) * j * 0.35,
        y + Math.cos(a) * rad - Math.sin(a) * j * 0.35,
        z + 1.73,
        0.15,
        0.57,
        0.12,
        safety,
        0,
        0,
        -a,
      )
  }
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18,
      rr = r - 0.82
    drawing.box(
      x + Math.sin(a) * rr,
      y + Math.cos(a) * rr,
      z + 1.36,
      0.12,
      0.22,
      0.08,
      dark,
      0,
      0,
      -a,
    )
  }
  for (const side of [-1, 1]) {
    const px = x + side * 6.85
    drawing.box(px, 5.8, -30.98, 3.3, 10.9, 0.28, '#69685b')
    drawing.box(px, 5.8, -30.78, 2.91, 10.2, 0.26, '#bdac8c')
    for (let j = 0; j < 4; j++)
      drawing.box(px, 2 + j * 1.9, -30.58, 2.75, 0.065, 0.08, '#6f6c5e')
    drawing.box(px + side * 1.12, 8.4, -30.55, 0.24, 4.6, 0.1, safety)
  }
  drawing.label('H E L I O S', 1.7, 11.95, -30.65, 9, 0.9, '#393d36')
  // East service tower and its ribbed, cantilevered crown.
  const tx = towerX - 28
  drawing.box(28 + tx, 14.25, -15.42, 8.2, 1.55, 0.18, dark)
  for (let i = 0; i < 14; i++)
    drawing.box(
      24.1 + tx + i * 0.6,
      14.25,
      -15.16,
      0.23,
      1.75,
      0.6,
      '#948977',
      -0.15,
    )
  drawing.box(25.8 + tx, 7.3, -15.42, 3.9, 11.3, 0.08, safety)
  drawing.box(towerX + 2.85, 5.5, -15.38, 1.8, 8.2, 0.2, '#5b5d53')
  for (let i = 0; i < 17; i++)
    drawing.box(
      towerX + 2.85,
      1.6 + i * 0.48,
      -15.22,
      1.75,
      0.18,
      0.24,
      '#988c77',
      -0.23,
    )
  drawing.box(towerX, 13.15, -15.05, 9.7, 0.2, 1.04, '#817866')
  drawing.label('01', 25.8 + tx, 8.4, -15.34, 3.7, 3.4, '#eed1a3')
  drawing.label('SOLAR', 25.5 + tx, 6.7, -15.33, 2.7, 0.5, '#413e34')
  drawing.box(30.8 + tx, 18.2, -20.6, 0.14, 4.2, 0.14, dark)
  drawing.box(29.3 + tx, 17.4, -20.6, 0.1, 2.4, 0.1, dark)
  for (let i = 0; i < 4; i++)
    drawing.box(
      30.8 + tx,
      18 + i * 0.45,
      -20.6,
      1.1 - i * 0.16,
      0.07,
      0.07,
      dark,
    )
}
