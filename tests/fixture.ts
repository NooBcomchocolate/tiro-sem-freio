import { afterEach, beforeAll } from 'vitest'
import { initPhysics } from '../src/physics/CapsuleWorld'
import { Session } from '../src/core/Session'
import { EventBus } from '../src/core/events'
import { vec } from '../src/shared/math'
import type { PlayerInput } from '../src/input/InputManager'
import type { Arena, Block } from '../src/world/arenas/contracts'
export const dt = 1 / 60
export const block = (
  id: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  pitch = 0,
): Block => ({
  id,
  at: vec(x, y, z),
  size: vec(w, h, d),
  pitch,
  finish: 'chalk',
})
const sessions: Session[] = []
beforeAll(async () => {
  await initPhysics()
})
afterEach(() => {
  for (const s of sessions) s.dispose()
  sessions.length = 0
})
export function fixture(extra: Partial<Arena> = {}, obstacles: Block[] = []) {
  const arena: Arena = {
    name: 'test',
    spawn: vec(0, 0.04, 0),
    pads: [],
    ...extra,
    blocks: [
      ...(extra.blocks ?? [block('floor', 0, -0.5, 0, 180, 1, 180)]),
      ...obstacles,
    ],
  }
  const events = new EventBus()
  const s = new Session(arena, events)
  sessions.push(s)
  const log: string[] = []
  events.on('PLAYER_JUMPED', (e) => log.push(e.kind))
  events.on('PLAYER_DASHED', () => log.push('dash'))
  events.on('PLAYER_SLIDE_STARTED', () => log.push('slide'))
  events.on('PLAYER_WALL_JUMPED', () => log.push('wall'))
  events.on('JUMP_PAD_ACTIVATED', () => log.push('pad'))
  events.on('PLAYER_GROUND_SLAMMED', () => log.push('slam'))
  const step = (
    input: Partial<PlayerInput> = {},
    aim: { yaw?: number; pitch?: number; assist?: boolean } = {},
  ) =>
    s.step(
      {
        x: 0,
        z: 0,
        jump: false,
        dash: false,
        crouch: false,
        crouchPressed: false,
        ...input,
      },
      aim.yaw ?? 0,
      dt,
      aim.pitch,
      aim.assist,
    )
  const run = (ticks: number, input: Partial<PlayerInput> = {}) => {
    for (let i = 0; i < ticks; i++) step(input)
  }
  const until = (
    condition: () => boolean,
    input: Partial<PlayerInput> = {},
    limit = 240,
  ) => {
    let i = 0
    while (!condition() && i++ < limit) step(input)
    if (!condition())
      throw Error(
        'Condition timed out: ' +
          JSON.stringify({
            log,
            feet: s.physics.feet,
            v: s.player.velocity,
            c: s.physics.contacts,
          }),
      )
  }
  return { s, events, log, step, run, until }
}
