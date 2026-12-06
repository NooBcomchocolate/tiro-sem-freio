import type { MovementTuning } from '../../config/game'
import { EventBus } from '../../core/events'
import type { MovementInput } from '../../input/InputManager'
import { capHorizontal, horizontal, vec, type Vec3 } from '../../shared/math'
import type { Contacts, PadImpulse, WallContact } from './contracts'
import { integrateMomentum } from './momentum'
import { DashCharges, hopBoost, redirect } from './Mobility'
export class PlayerMovementController {
  readonly velocity = vec()
  readonly dash: DashCharges
  airJumps: number
  sliding = false
  slamming = false
  private jumpIntent = 0
  private landedAgo = Infinity
  private bounceTime = 0
  private lastWall: WallContact | null = null
  private jumpedThisTick = false
  constructor(
    readonly config: MovementTuning,
    private events: EventBus,
  ) {
    this.dash = new DashCharges(config)
    this.airJumps = config.jumps - 1
  }
  get mode() {
    return this.slamming
      ? 'Mergulho'
      : this.dash.active > 0
        ? 'Dash'
        : this.sliding
          ? 'Slide'
          : null
  }
  private slide(on: boolean) {
    if (on === this.sliding) return
    this.sliding = on
    if (on)
      this.events.emit('PLAYER_SLIDE_STARTED', {
        speed: horizontal(this.velocity),
      })
    else this.events.emit('PLAYER_SLIDE_ENDED', undefined)
  }
  launchPad(pad: PadImpulse) {
    const v = this.velocity
    v.x = v.x * pad.carry + pad.impulse.x
    v.z = v.z * pad.carry + pad.impulse.z
    v.y = pad.impulse.y
    capHorizontal(v, this.config.max)
    this.airJumps = this.config.jumps - 1
    this.jumpIntent = 0
    this.slamming = false
    this.slide(false)
    this.events.emit('JUMP_PAD_ACTIVATED', { id: pad.id })
  }
  private jump(
    kind: 'jump' | 'double' | 'hop' | 'bounce',
    input: MovementInput,
  ) {
    const c = this.config,
      v = this.velocity
    if (kind === 'double') {
      this.airJumps--
      redirect(v, input.x, input.z, c.airRedirect)
    }
    if (kind === 'hop') hopBoost(v, input.x, input.z, c)
    v.y = kind === 'bounce' ? c.bounceSpeed : c.jump
    this.jumpIntent = 0
    this.bounceTime = 0
    this.landedAgo = Infinity
    this.jumpedThisTick = true
    this.slide(false)
    this.events.emit('PLAYER_JUMPED', { kind, speed: horizontal(v) })
  }
  private resolveJump(contact: Contacts, input: MovementInput) {
    if (this.jumpIntent <= 0) return
    if (contact.grounded) {
      const hopEligible = this.landedAgo <= this.config.hopWindow
      this.jump(
        this.bounceTime > 0 ? 'bounce' : hopEligible ? 'hop' : 'jump',
        input,
      )
      return
    }
    if (this.slamming) return
    const wall = contact.wall
    const old = this.lastWall
    const different =
      wall &&
      (!old ||
        (old.id !== wall.id &&
          old.normal.x * wall.normal.x + old.normal.z * wall.normal.z <
            this.config.wallSwitchDot))
    if (wall && different) {
      const v = this.velocity,
        c = this.config,
        n = wall.normal
      const dot = v.x * n.x + v.z * n.z
      v.x = (v.x - n.x * dot) * c.wallCarry + n.x * c.wallOut
      v.z = (v.z - n.z * dot) * c.wallCarry + n.z * c.wallOut
      v.y = c.wallUp
      this.lastWall = wall
      this.jumpIntent = 0
      this.jumpedThisTick = true
      this.events.emit('PLAYER_WALL_JUMPED', {
        surface: wall.id,
        normal: { ...n },
      })
      return
    }
    // Reserve a late descending press for touchdown, even with an air jump available.
    if (
      this.velocity.y < 0 &&
      contact.groundDistance <= -this.velocity.y * this.config.jumpBuffer + 0.05
    )
      return
    if (this.airJumps > 0) this.jump('double', input)
  }
  beforeMove(input: MovementInput, contact: Contacts, yaw: number, dt: number) {
    const c = this.config,
      v = this.velocity
    this.jumpedThisTick = false
    this.dash.tick(dt)
    this.landedAgo += dt
    this.bounceTime = Math.max(0, this.bounceTime - dt)
    this.jumpIntent = input.jump
      ? c.jumpBuffer
      : Math.max(0, this.jumpIntent - dt)
    if (input.crouchPressed && !contact.grounded && !this.slamming) {
      this.slamming = true
      this.dash.active = 0
      v.x *= c.slamCarry
      v.z *= c.slamCarry
      v.y = -c.slamSpeed
    }
    if (contact.grounded && input.crouchPressed)
      this.slide(horizontal(v) >= c.slideMin)
    if (
      this.sliding &&
      (!input.crouch || !contact.grounded || horizontal(v) < c.slideMin)
    )
      this.slide(false)
    this.resolveJump(contact, input)
    if (
      input.dash &&
      !this.slamming &&
      this.dash.use(v, input.x, input.z, yaw)
    ) {
      this.events.emit('PLAYER_DASHED', { charges: this.dash.available })
    }
    if (!this.slamming && this.dash.active <= 0 && !this.jumpedThisTick)
      integrateMomentum(v, input, contact, this.sliding, dt, c)
    if (!contact.grounded || v.y > 0 || this.slamming)
      v.y = Math.max(-c.maxFall, v.y - c.gravity * dt)
    else v.y = -c.gravity * dt
    capHorizontal(v, c.max)
  }
  afterMove(
    prior: Contacts,
    next: Contacts,
    position: Vec3,
    input: MovementInput,
  ) {
    if (!next.grounded || this.jumpedThisTick) return
    if (!prior.grounded) {
      const speed = Math.max(0, -this.velocity.y)
      this.airJumps = this.config.jumps - 1
      this.lastWall = null
      this.landedAgo = speed >= this.config.hopMinImpact ? 0 : Infinity
      this.events.emit('PLAYER_LANDED', { speed })
      if (this.slamming) {
        this.slamming = false
        this.bounceTime = this.config.hopWindow
        this.events.emit('PLAYER_GROUND_SLAMMED', {
          position: { ...position },
          normal: { ...next.normal },
          impactSpeed: speed,
        })
        if (input.crouch)
          this.slide(horizontal(this.velocity) >= this.config.slideMin)
      }
      if (this.jumpIntent > 0) this.resolveJump(next, input)
    }
    if (!this.jumpedThisTick) this.velocity.y = 0
  }
}
