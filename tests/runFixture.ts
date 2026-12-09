import { Session } from '../src/core/Session'
import { EventBus } from '../src/core/events'
import { solarYard } from '../src/world/arenas/solarYard'
import { above, distance } from '../src/enemies/Navigation'
export const idle = {
  x: 0,
  z: 0,
  jump: false,
  dash: false,
  crouch: false,
  crouchPressed: false,
}
export const newSession = (seed: string, events = new EventBus()) =>
  new Session(solarYard, events, undefined, undefined, [], seed)
export interface Command {
  frame: number
  yaw: number
  pitch: number
  fire: boolean
  reload: boolean
}
/** Record only input and time. Playback drives the shipping game through its controls. */
export function firstWave(seed: string) {
  const s = newSession(seed),
    r = s.run!,
    commands: Command[] = []
  let yaw = 0,
    pitch = 0
  try {
    for (let frame = 0; frame < 1800; frame++) {
      let fire = false,
        reload = false
      const weapon = s.combat.weapon.read(s.combat.time),
        eye = above(s.physics.feet, s.eye)
      if (r.phase === 'combat' && !weapon.reload && weapon.cooldown <= 0.001) {
        const target = [...r.horde.entities.values()]
          .filter((e) => r.horde.nav.visible(eye, e.center))
          .sort((a, b) => distance(eye, a.center) - distance(eye, b.center))[0]
        if (weapon.ammo === 0) reload = true
        else if (target) {
          const p = target.center,
            x = p.x - eye.x,
            z = p.z - eye.z
          yaw = Math.atan2(-x, -z)
          pitch = Math.atan2(p.y - eye.y, Math.hypot(x, z))
          fire = true
        }
      }
      if (fire || reload) commands.push({ frame, yaw, pitch, fire, reload })
      s.step({ ...idle, fire, reload }, yaw, 1 / 60, pitch)
      s.step(idle, yaw, 1 / 60, pitch)
      if (r.phase === 'draft')
        return {
          commands,
          frames: frame + 1,
          choices: [...r.choices],
          ammo: s.combat.weapon.read(s.combat.time).ammo,
        }
      if (r.phase === 'over') break
    }
    throw Error('Primeira onda incompleta ' + JSON.stringify(r.snapshot()))
  } finally {
    s.dispose()
  }
}
