import { gameConfig, type MovementTuning } from '../config/game'
import type { MovementInput } from '../input/InputManager'
import { CapsuleWorld } from '../physics/CapsuleWorld'
import { PlayerMovementController } from '../player/movement/PlayerMovementController'
import { JumpPads } from '../world/JumpPads'
import type { Arena } from '../world/arenas/contracts'
import { EventBus } from './events'
export class Session {
  readonly physics: CapsuleWorld
  player: PlayerMovementController
  private pads: JumpPads
  previous
  constructor(
    readonly arena: Arena,
    private events: EventBus,
    private tuning: MovementTuning = { ...gameConfig.movement },
  ) {
    this.physics = new CapsuleWorld(arena)
    this.previous = { ...this.physics.feet }
    this.pads = new JumpPads(arena.pads)
    this.player = new PlayerMovementController(tuning, events)
  }
  reset() {
    this.player = new PlayerMovementController(this.tuning, this.events)
    this.pads = new JumpPads(this.arena.pads)
    this.physics.teleport(this.arena.spawn)
    Object.assign(this.previous, this.physics.feet)
    this.events.emit('PLAYER_RESPAWNED', { position: { ...this.physics.feet } })
  }
  step(input: MovementInput, yaw: number, dt: number) {
    const body = this.physics,
      m = this.player
    Object.assign(this.previous, body.feet)
    let prior = body.contacts
    const pad = this.pads.check(body.feet, prior.grounded, dt)
    if (pad) {
      m.launchPad(pad)
      prior = { ...prior, grounded: false }
      input = { ...input, jump: false }
    }
    m.beforeMove(input, prior, yaw, dt)
    body.posture(m.sliding || (input.crouch && prior.grounded))
    body.move(m.velocity, dt)
    m.afterMove(prior, body.contacts, body.feet, input)
    if (m.velocity.y > 0) body.contacts.grounded = false
    if (body.feet.y < gameConfig.arena.killY) this.reset()
  }
  dispose() {
    this.physics.dispose()
  }
}
