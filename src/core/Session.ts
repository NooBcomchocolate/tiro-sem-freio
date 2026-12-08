import { runContent } from '../run/content'
import { SurvivalRun } from '../run/SurvivalRun'
import { copySniper } from '../config/combat'
import { CombatSystem } from '../combat/CombatSystem'
import type { TargetHitbox } from '../combat/hitDetection/contracts'
import { cameraDirection } from '../combat/hitDetection/Hitscan'
import type { WeaponModifier } from '../combat/modifiers/WeaponModifier'
import { TrainingTargets } from '../world/targets/TrainingTargets'
import { horizontal, vec } from '../shared/math'
import { gameConfig, type MovementTuning } from '../config/game'
import type { PlayerInput } from '../input/InputManager'
import { CapsuleWorld } from '../physics/CapsuleWorld'
import { PlayerMovementController } from '../player/movement/PlayerMovementController'
import { JumpPads } from '../world/JumpPads'
import type { Arena } from '../world/arenas/contracts'
import { EventBus } from './events'
export class Session {
  run?: SurvivalRun
  readonly physics: CapsuleWorld
  readonly combat: CombatSystem
  readonly targets: TrainingTargets
  readonly hitboxes = new Map<number, TargetHitbox>()
  player: PlayerMovementController
  private interactions?: ReturnType<NonNullable<Arena['interactions']>>
  private pads: JumpPads
  previous
  eye = gameConfig.physics.standing - gameConfig.camera.eyeMargin
  previousEye = this.eye
  constructor(
    readonly arena: Arena,
    private events: EventBus,
    private tuning: MovementTuning = { ...gameConfig.movement },
    weapon = copySniper(),
    private modifiers: readonly WeaponModifier[] = [],
    readonly seed?: string,
    private content = runContent,
  ) {
    this.physics = new CapsuleWorld(arena)
    this.targets = new TrainingTargets(
      this.physics.world,
      this.hitboxes,
      seed === undefined ? (arena.targets ?? []) : [],
      events,
    )
    if (seed !== undefined)
      this.run = new SurvivalRun(
        seed,
        this.physics,
        arena,
        this.hitboxes,
        this.tuning,
        events,
        this.content,
      )
    this.combat = new CombatSystem(
      this.physics,
      this.hitboxes,
      events,
      weapon,
      this.run ? [...modifiers, this.run.effects] : modifiers,
    )
    this.previous = { ...this.physics.feet }
    this.pads = new JumpPads(arena.pads)
    this.player = new PlayerMovementController(
      this.run?.tuning ?? tuning,
      events,
    )
    this.run?.bind(() => this.player, this.combat.weapon)
    this.interactions = arena.interactions?.(this)
  }
  reset() {
    this.interactions?.dispose()
    if (this.seed !== undefined) {
      this.run?.dispose()
      this.run = new SurvivalRun(
        this.seed,
        this.physics,
        this.arena,
        this.hitboxes,
        this.tuning,
        this.events,
        this.content,
      )
      this.run.bind(() => this.player, this.combat.weapon)
      this.combat.weapon.setModifiers([...this.modifiers, this.run.effects])
    }
    this.combat.reset()
    this.targets.reset()
    this.respawnPlayer()
    this.interactions = this.arena.interactions?.(this)
  }
  private respawnPlayer(preserveResources = false) {
    const old = this.player
    this.player = new PlayerMovementController(
      this.run?.tuning ?? this.tuning,
      this.events,
    )
    if (preserveResources) {
      this.player.dash.remaining.splice(0, Infinity, ...old.dash.remaining)
      this.player.airJumps = old.airJumps
    }
    this.pads = new JumpPads(this.arena.pads)
    this.physics.teleport(this.arena.spawn)
    this.previousEye = this.eye =
      this.physics.height - gameConfig.camera.eyeMargin
    Object.assign(this.previous, this.physics.feet)
    this.events.emit('PLAYER_RESPAWNED', { position: { ...this.physics.feet } })
  }
  step(
    input: PlayerInput,
    yaw: number,
    dt: number,
    pitch = 0,
    magnetism = false,
  ) {
    if (this.run && !this.run.advance(dt)) return
    this.combat.time += dt
    this.targets.step(this.combat.time)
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
    const start = this.run ? performance.now() : 0
    body.move(m.velocity, dt)
    if (this.run) this.run.physicsMs = performance.now() - start
    m.afterMove(prior, body.contacts, input)
    if (m.velocity.y > 0) body.contacts.grounded = false
    const fell = body.feet.y < (this.arena.killY ?? gameConfig.arena.killY)
    if (fell) {
      this.run?.fall()
      if (this.run?.phase === 'over') return
      this.respawnPlayer(!!this.run)
    }
    this.previousEye = this.eye
    const height = body.height - gameConfig.camera.eyeMargin
    this.eye +=
      (height - this.eye) * (1 - Math.exp(-gameConfig.camera.heightBlend * dt))
    if (this.eye > height + 0.001)
      this.eye = body.eyeClearance(
        body.feet.x,
        body.feet.y,
        body.feet.z,
        this.eye,
      )
    this.combat.weapon.update(
      this.combat.time,
      dt,
      input.aim ?? false,
      !fell && (input.reload ?? false),
    )
    if (!fell && input.fire)
      this.combat.fire(
        {
          speed: horizontal(body.resolvedVelocity),
          airborne: !body.contacts.grounded,
          dash: m.dash.active > 0,
          slide: m.sliding,
        },
        {
          origin: vec(body.feet.x, body.feet.y + this.eye, body.feet.z),
          direction: cameraDirection(yaw, pitch),
        },
        magnetism,
      )
    this.interactions?.step(dt)
    this.run?.tick(dt, this.player)
  }
  dispose() {
    this.interactions?.dispose()
    this.run?.dispose()
    this.combat.dispose()
    this.targets.dispose()
    this.physics.dispose()
  }
}
