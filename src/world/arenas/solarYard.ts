import { makeCollector } from '../../rendering/environment/collector'
import { markCourse, markFacades } from '../../rendering/environment/markings'
import { lightYard, makeQuarry } from '../../rendering/environment/quarry'
import { solarTargets } from '../targets/definitions'
import { structures, towerX } from './solarStructures'
import { vec } from '../../shared/math'
import type { Block, Arena, Finish } from './contracts'
const blocks: Block[] = []
function box(
  id: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  finish: Finish = 'concrete',
  pitch = 0,
) {
  blocks.push({ id, at: vec(x, y, z), size: vec(w, h, d), finish, pitch })
}
function ramp(
  id: string,
  x: number,
  z: number,
  width: number,
  run: number,
  rise: number,
) {
  const a = Math.atan2(rise, run)
  box(
    id,
    x,
    rise / 2 - 0.18 * Math.cos(a),
    z,
    width,
    0.36,
    Math.hypot(run, rise),
    'sand',
    a,
  )
}
// Course geometry in metres. Y is up, the approach faces north (-Z).
box('yard', 0, -1.05, 2, 68, 2.1, 76, 'asphalt')
box('west-deck', -21, 1.5, -10, 13, 3, 16, 'sand')
ramp('west-incline', -21, 4.5, 13, 13, 3)
box('east-deck', 20, 2, -10, 13, 4, 16, 'sand')
ramp('east-incline', 20, 5.5, 13, 15, 4)
box('landing-stage', 3, 1.6, -23, 13, 3.2, 9, 'concrete')
box('stage-left', -9, 2.8, -28, 7, 5.6, 9, 'chalk')
box('stage-right', 16, 3.6, -29, 8, 7.2, 8, 'chalk')
box('wall-a', -9, 3.5, -4.5, 1.4, 7, 12, 'chalk')
box('wall-b', -3.2, 4, -10, 1.4, 8, 9, 'rust')
box('wall-c', -9, 5, -18, 1.4, 10, 8, 'concrete')
box('slide-left', 8.6, 0.7, 11, 0.55, 1.4, 5, 'rust')
box('slide-right', 14, 0.7, 11, 0.55, 1.4, 5, 'rust')
box('slide-lintel', 11.3, 1.62, 11, 6, 0.65, 5, 'orange')
box('west-wall', -32, 3, -8, 3, 6, 45, 'chalk')
box('right-tower', towerX, 7.8, -21, 9, 15.6, 11, 'chalk')
box('left-tower', -27, 5.6, -26, 10, 11.2, 12, 'concrete')
box('ring-pier-west', -5, 6.3, -34, 5.8, 12.6, 5.6, 'concrete')
box('ring-pier-east', 8.5, 6.3, -34, 5.8, 12.6, 5.6, 'concrete')
box('ring-deck', 1.75, 11.9, -34.2, 20, 1.4, 7, 'chalk')
box('east-link', 23, 4.8, -33, 13, 1.1, 5, 'metal')
export const solarYard: Arena = {
  name: 'Pátio Solar',
  reflectiveBlocks: ['wall-b', 'slide-left', 'slide-right', 'east-link'],
  menuCamera: { at: vec(-19, 8.4, 24), target: vec(-12.5, 6.7, -21) },
  environment(drawing) {
    const sun = lightYard(drawing.scene)
    markFacades(drawing, this.blocks)
    makeCollector(drawing)
    markCourse(drawing)
    return { sun, layers: makeQuarry(drawing) }
  },
  spawn: vec(0, 0.028, 21),
  blocks: [...blocks, ...structures()],
  targets: solarTargets,
  pads: [
    {
      id: 'P-01',
      at: vec(-5.6, 0, 4.8),
      radius: 1.65,
      impulse: vec(0, 17, -6),
      carry: 0.72,
    },
    {
      id: 'P-02',
      at: vec(4, 0, -8),
      radius: 1.75,
      impulse: vec(0, 20, 0),
      carry: 0.75,
    },
    {
      id: 'P-03',
      at: vec(19, 4, -13),
      radius: 1.55,
      impulse: vec(-10, 16, -6),
      carry: 0.65,
    },
  ],
}
