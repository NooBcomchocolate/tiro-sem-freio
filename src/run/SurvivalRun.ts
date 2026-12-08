import { runContent, type RunContent } from './content'
import { DamageResolver } from '../combat/damage/DamageResolver'
import type { WeaponController } from '../combat/weapons/WeaponController'
import type { MovementTuning } from '../config/game'
import type { EventBus } from '../core/events'
import { Horde } from '../enemies/Horde'
import { above } from '../enemies/Navigation'
import type { PlayerMovementController } from '../player/movement/PlayerMovementController'
import { Build, type Choice } from '../roguelike/Build'
import { draftTuning } from '../roguelike/catalog'
import { CombatUpgrades } from '../roguelike/CombatUpgrades'
import { Health, survivalTuning } from '../survival/Health'
import { WaveDirector, waveTuning } from '../waves/WaveDirector'
import { Random } from './Random'
import type { CapsuleWorld } from '../physics/CapsuleWorld'
import type { Arena } from '../world/arenas/contracts'
import type { TargetHitbox } from '../combat/hitDetection/contracts'
import { horizontal } from '../shared/math'

export type RunPhase = 'preparation' | 'combat' | 'draft' | 'over'
export class SurvivalRun {
  readonly build: Build
  readonly health: Health
  readonly director: WaveDirector
  readonly horde: Horde
  readonly effects: CombatUpgrades
  readonly tuning: MovementTuning
  private cardRandom: Random
  private off: (() => void)[] = []
  phase: RunPhase = 'preparation'
  private waves: typeof waveTuning
  private prepare: number
  endReason = ''
  private rewardHealing = 0
  private bossDefeated = false
  private bossId = ''
  private bossName = ''
  private hurtUntil = 0
  private labelUntil = 0
  private label = ''
  elapsed = 0
  kills = 0
  choices: Choice[] = []
  aiMs = 0
  physicsMs = 0
  constructor(
    readonly seed: string,
    private physics: CapsuleWorld,
    private arena: Arena,
    boxes: Map<number, TargetHitbox>,
    private base: MovementTuning,
    private events: EventBus,
    content: RunContent = runContent,
  ) {
    this.waves = { ...(content.waves ?? waveTuning) }
    this.prepare = this.waves.prepare
    this.build = new Build({ ...content.cards }, { ...content.rarities })
    this.health = new Health(this.build)
    const enemies = { ...content.enemies }
    const selection = seed.match(
      /^melee:(todos|perseguidor|investidor|saltador|avancador|duelista)$/,
    )?.[1]
    if (selection) {
      for (const [kind, definition] of Object.entries(enemies)) {
        if (
          definition.interval === undefined ||
          (selection !== 'todos' && kind !== selection)
        )
          delete enemies[kind]
        else enemies[kind] = { ...definition, wave: 1, cost: 1 }
      }
    }
    this.tuning = this.build.movement(base)
    this.director = new WaveDirector(
      new Random(seed, 'ondas'),
      this.waves,
      enemies,
      selection === 'todos',
    )
    this.cardRandom = new Random(seed, 'cartas')
    this.horde = new Horde(
      physics,
      arena,
      boxes,
      new Random(seed, 'spawns'),
      enemies,
      this.waves.spawnDistance,
    )
    this.effects = new CombatUpgrades(this.build, new DamageResolver(events))
    this.horde.attackSound = (e,cue) =>
      this.events.emit('MELEE_SOUND', {
        attack: cue??e.attack,
        id: e.id + '-' + e.attacks,
      })
    this.director.next()
  }
  bind(player: () => PlayerMovementController, weapon: WeaponController) {
    this.build.bind({
      run: this,
      player,
      weapon,
      events: this.events,
      feedback: (s) => this.feedback(s),
    })
    this.off = [
      this.events.on('DAMAGE_APPLIED', (r) => {
        const e = this.horde.entities.get(r.entityId)
        if (e?.life !== r.life) return
        e.flashUntil = this.elapsed + 0.12
        if (r.context.source.kind === 'ricochet') this.feedback('Ricochete')
        if (r.context.source.kind === 'shockwave') this.feedback('Shockwave')
        if (
          r.context.source.actorId === 'player' &&
          r.context.source.depth === 0 &&
          r.region.kind === 'head'
        ) {
          this.build.forEachEffect((e, c) => e.headshot?.(c))
        }
      }),
      this.events.on('TARGET_ELIMINATED', (r) => {
        const e = this.horde.entities.get(r.entityId)
        if (!e || e.life !== r.life || !this.director.eliminated(e.id)) return
        if (e.spec.rank === 'boss') this.bossDefeated = true
        this.horde.remove(e.id)
        if (r.context.source.actorId !== 'player' || this.phase !== 'combat')
          return
        this.kills++
        const head = r.context.source.depth === 0 && r.region.kind === 'head'
        this.health.kill(head)
        this.build.forEachEffect((e, c) => e.kill?.(c, head))
      }),
      this.events.on('RELOAD_PERFECT', () => {
        this.build.forEachEffect((e, c) => e.perfect?.(c))
      }),
    ]
  }
  private feedback(label: string) {
    this.label = label
    this.labelUntil = this.elapsed + 1.2
  }
  private hurt(n: number, dashing: boolean, fall = false) {
    const spent = this.health.spent
    const amount = this.health.damage(n, dashing, fall)
    if (amount) {
      this.hurtUntil = this.elapsed + 0.28
      this.events.emit('PLAYER_HURT', { hp: this.health.hp, amount })
      if (this.health.spent !== spent) this.feedback('Segunda Chance')
      if (!this.health.hp) {
        this.end()
      }
    } else if (this.health.hp && dashing) this.feedback('Escudo Cinético')
  }
  private end() {
    this.phase = 'over'
    this.events.emit('RUN_ENDED', {
      seed: this.seed,
      wave: this.director.wave,
      kills: this.kills,
      elapsed: this.elapsed,
    })
  }
  fall() {
    this.hurt(survivalTuning.fall, false, true)
  }
  advance(dt: number) {
    if (this.phase === 'draft' || this.phase === 'over') return false
    this.elapsed += dt
    if (this.phase === 'preparation') {
      this.prepare -= dt
      if (this.prepare <= 0) this.phase = 'combat'
      return false
    }
    this.effects.now += dt
    return true
  }
  tick(dt: number, player: PlayerMovementController) {
    if (this.phase !== 'combat') return
    const at = this.physics.feet,
      start = performance.now()
    this.director.step(dt, (spec) => {
      const id = this.horde.spawn(spec, this.director.wave, at)
      if (id && spec.rank === 'boss') {
        this.bossId = id
        this.bossName =
          this.horde.entities.get(id)?.definition.bossName ?? 'Chefe'
      }
      return id
    })
    this.effects.slide(
      above(at, this.physics.height * 0.5),
      horizontal(this.physics.resolvedVelocity),
      player.sliding,
    )
    this.horde.step(
      dt,
      this.elapsed,
      (n) => this.hurt(n, player.dash.active > 0),
      () => this.health.hp > 0,
    )
    this.aiMs = performance.now() - start
    if (this.phase === 'combat' && this.director.complete) {
      if (!this.director.spawned) {
        this.endReason =
          'A onda não tem inimigos elegíveis com spawn acessível.'
        this.end()
        return
      }
      this.horde.bolts.active.clear()
      const hp = this.health.hp
      this.health.heal(survivalTuning.wave)
      this.rewardHealing = this.health.hp - hp
      this.choices = this.build.offer(
        this.cardRandom,
        this.director.wave,
        this.bossDefeated,
      )
      this.phase = 'draft'
      this.events.emit('WAVE_CLEARED', {
        wave: this.director.wave,
        boss: this.bossDefeated,
      })
    }
  }
  choose(
    id: Choice,
    player: PlayerMovementController,
    weapon: WeaponController,
  ) {
    if (this.phase !== 'draft' || !this.choices.includes(id)) return false
    if (id === 'heal') this.health.heal(draftTuning.recovery)
    else if (id === 'refill') weapon.refund(Infinity)
    else if (id === 'dash') player.dash.remaining.fill(0)
    else {
      if (!this.build.acquire(id)) return false
      const oldSlots = this.tuning.dashCharges,
        oldJumps = this.tuning.jumps
      Object.assign(this.tuning, this.build.movement(this.base))
      for (let i = oldSlots; i < this.tuning.dashCharges; i++)
        player.dash.remaining.push(0)
      player.airJumps += this.tuning.jumps - oldJumps
      this.feedback(this.build.catalog[id].name)
    }
    this.choices = []
    this.bossDefeated = false
    this.bossId = ''
    this.bossName = ''
    this.director.next()
    this.phase = 'preparation'
    this.prepare = this.waves.prepare
    return true
  }
  snapshot() {
    const boss = this.horde.entities.get(this.bossId)
    return {
      endReason: this.endReason,
      arenaName: this.arena.name,
      cardInfo: this.build.info,
      healed: this.rewardHealing,
      special: this.bossDefeated,
      seed: this.seed,
      phase: this.phase,
      wave: this.director.wave,
      event: this.director.event,
      remaining: this.director.pending + this.director.alive,
      hp: this.health.hp,
      max: this.health.max,
      kills: this.kills,
      elapsed: this.elapsed,
      build: this.build.entries(),
      choices: [...this.choices],
      bossName: this.bossName,
      boss: boss ? { hp: boss.health, max: boss.max } : null,
      hurt: this.elapsed < this.hurtUntil,
      label: this.elapsed < this.labelUntil ? this.label : '',
    }
  }
  dispose() {
    this.build.dispose()
    this.off.forEach((f) => f())
    this.horde.dispose()
  }
}
