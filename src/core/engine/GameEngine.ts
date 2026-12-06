import { copySniper } from '../../config/combat'
import { kineticBonus } from '../../combat/damage/DamageResolver'
import type { WeaponController } from '../../combat/weapons/WeaponController'
import { AudioManager } from '../../audio/AudioManager'
import { bindCombatAudio } from '../../audio/combatAudio'
import { CombatDebug } from '../../effects/combat/CombatDebug'
import { CombatEffects } from '../../effects/combat/CombatEffects'
import { CombatFeedback } from '../../effects/combat/CombatFeedback'
import { ViewWeapon } from '../../effects/combat/ViewWeapon'
import { TargetView } from '../../world/targets/TargetView'
import { gameConfig, type MovementTuning } from '../../config/game'
import {
  readPreferences,
  savePreferences,
  type Preferences,
} from '../../services/preferences'
import { FirstPerson } from '../../player/camera/FirstPerson'
import { InputManager, type PlayerInputSource } from '../../input/InputManager'
import { ArenaRenderer } from '../../rendering/Renderer'
import { initPhysics } from '../../physics/CapsuleWorld'
import { solarYard } from '../../world/arenas/solarYard'
import { horizontal } from '../../shared/math'
import { EventBus } from '../events'
import { FixedClock } from '../fixedClock'
import { GameStateMachine, type GameState } from '../state'
import { Session } from '../Session'
import { Feedback } from '../../effects/Feedback'
export interface DebugData {
  fps: number
  frame: number
  physics: number
  position: string
  velocity: string
  vertical: number
  grounded: boolean
  mode: string
  cooldowns: string
  objects: number
  base: number
  gravity: number
  combat: readonly string[]
}
export interface CombatSnapshot {
  weapon: ReturnType<WeaponController['read']>
  feedback: ReturnType<CombatFeedback['read']>
  kinetic: number
}
export interface Snapshot {
  state: GameState
  prefs: Preferences
  speed: number
  charges: number
  totalCharges: number
  jumps: number
  ability: string
  notice: string
  debug: DebugData | null
  combat: CombatSnapshot | null
}
export const initialSnapshot: Snapshot = {
  state: 'INITIALIZING',
  prefs: readPreferences(),
  speed: 0,
  charges: 2,
  totalCharges: 2,
  jumps: 1,
  ability: '',
  notice: '',
  debug: null,
  combat: null,
}
export class GameEngine {
  private clock = new FixedClock()
  private machine = new GameStateMachine()
  private bus = new EventBus()
  private camera = new FirstPerson()
  private session?: Session
  private input?: PlayerInputSource
  private view?: ArenaRenderer
  private fx?: Feedback
  private audio = new AudioManager(() => this.snapshot.prefs.volume)
  private combatHud?: CombatFeedback
  private combatFx?: CombatEffects
  private combatDebug?: CombatDebug
  private targetView?: TargetView
  private weaponView?: ViewWeapon
  private off: (() => void)[] = []
  private dead = false
  private frame = 0
  private last = 0
  private hudElapsed = 0
  private debugElapsed = 0
  private average = 1 / 60
  private simTime = 0
  private drawMenu = true
  private watch: ResizeObserver
  private listeners = new Set<() => void>()
  private abort = new AbortController()
  private debugKeys?: AbortController
  private snapshot: Snapshot = { ...initialSnapshot, prefs: readPreferences() }
  readonly weaponTuning = copySniper()
  readonly tuning: MovementTuning = { ...gameConfig.movement }
  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }
  getSnapshot = () => this.snapshot
  constructor(private canvas: HTMLCanvasElement) {
    this.watch = new ResizeObserver(() => {
      this.drawMenu = true
    })
    this.watch.observe(canvas)
  }
  private publish(p: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...p }
    this.listeners.forEach((fn) => fn())
  }
  private state(to: GameState) {
    if (!this.machine.transition(to)) return false
    this.clock.reset()
    this.last = 0
    this.drawMenu = true
    this.publish({ state: to, notice: '' })
    return true
  }
  async init() {
    try {
      await initPhysics()
      if (this.dead) return
      this.session = new Session(
        solarYard,
        this.bus,
        this.tuning,
        this.weaponTuning,
      )
      this.view = new ArenaRenderer(this.canvas, solarYard)
      this.weaponView = new ViewWeapon(this.view.viewmodel)
      this.targetView = new TargetView(this.view.scene, this.session.targets)
      this.combatFx = new CombatEffects(
        this.view.scene,
        this.bus,
        this.weaponView,
        () => this.snapshot.prefs,
      )
      this.combatHud = new CombatFeedback(this.bus)
      this.combatDebug = new CombatDebug(this.view.scene)
      this.off = bindCombatAudio(this.bus, this.audio)
      this.view.setQuality(this.snapshot.prefs.quality)
      this.bindDebug(this.snapshot.prefs.debug)
      this.input = new InputManager(
        this.canvas,
        (x, y) =>
          this.camera.look(
            x,
            y,
            this.snapshot.prefs,
            this.session!.combat.weapon.aiming,
          ),
        () => this.pause(),
        (notice) => this.publish({ notice }),
      )
      this.fx = new Feedback(this.bus, this.audio, (n) => this.camera.landed(n))
      this.off.push(this.bus.on('PLAYER_RESPAWNED', () => this.camera.reset()))
      this.canvas.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault()
          this.fail(
            'O contexto gráfico foi interrompido. Recarregue a arena para continuar.',
          )
        },
        { signal: this.abort.signal },
      )
      this.state('MENU')
      this.frame = requestAnimationFrame(this.loop)
    } catch {
      if (!this.dead)
        this.fail(
          'Falha ao iniciar a arena 3D. Verifique se a aceleração gráfica e o WebGL 2 estão disponíveis.',
        )
    }
  }
  private fail(message: string) {
    this.input?.stop()
    this.state('ERROR')
    this.publish({ notice: message })
  }
  private simulate = (dt: number) => {
    this.session!.step(
      this.input!.read(this.camera.yaw),
      this.camera.yaw,
      dt,
      this.camera.pitch,
      this.snapshot.prefs.aimAssist,
    )
    this.fx!.tick(dt)
  }
  private loop = (now: number) => {
    if (
      this.dead ||
      !this.view ||
      !this.session ||
      this.machine.current === 'ERROR'
    )
      return
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.5) : 0
    this.last = now
    try {
      if (this.machine.current === 'PLAYING') {
        const dbg = this.snapshot.prefs.debug
        const start = dbg ? performance.now() : 0
        const alpha = this.clock.advance(dt, this.simulate)
        if (dbg) {
          this.simTime = performance.now() - start
          if (dt > 0) this.average += 0.08 * (dt - this.average)
        }
        this.camera.draw(
          this.view.camera,
          this.session,
          this.snapshot.prefs,
          alpha,
          dt,
          this.combatHud!.cameraRoll(dt, this.snapshot.prefs),
        )
        this.drawCombat(alpha, dt)
        this.view.draw(true)
        this.hudElapsed += dt
        const weapon = this.session.combat.weapon
        const hudHz =
          weapon.reloadProgress(this.session.combat.time) !== undefined ||
          weapon.aiming ||
          weapon.aimBlend > 0
            ? gameConfig.performance.combatHudHz
            : gameConfig.performance.hudHz
        if (this.hudElapsed >= 1 / hudHz) {
          this.hudElapsed = 0
          this.updateHud()
        }
        if (dbg) {
          this.debugElapsed += dt
          if (this.debugElapsed >= 1 / gameConfig.performance.hudHz) {
            this.debugElapsed = 0
            this.view.debug(this.session.physics, true)
          }
        }
      } else if (this.drawMenu) {
        if (this.machine.current === 'MENU') this.view.menuCamera()
        const paused = this.machine.current === 'PAUSED'
        this.drawCombat(1, 0)
        this.view.draw(paused)
        this.drawMenu = false
      }
      this.frame = requestAnimationFrame(this.loop)
    } catch {
      this.fail(
        'A simulação foi interrompida. Recarregue a arena para reiniciar.',
      )
    }
  }
  private drawCombat(alpha: number, dt: number) {
    const { combat, physics } = this.session!
    const prefs = this.snapshot.prefs
    const elapsed = this.combatFx!.draw(dt)
    if (elapsed > 0 || dt === 0)
      this.weaponView!.draw(
        elapsed,
        combat.weapon,
        combat.weapon.sampleAim(alpha),
        combat.time,
        horizontal(physics.resolvedVelocity),
        this.camera.yaw,
        this.camera.pitch,
        prefs.effects,
        prefs.quality,
      )
    this.targetView!.draw(combat.time, alpha, prefs)
    this.combatDebug!.draw(combat.lastTrace, prefs)
  }
  private updateHud() {
    const s = this.session!,
      v = s.player.velocity,
      p = s.physics.feet,
      fmt = (n: number) => n.toFixed(1),
      speed = horizontal(v)
    const { combat } = s
    const weapon = combat.weapon.read(combat.time)
    const kinetic = kineticBonus(horizontal(s.physics.resolvedVelocity))
    this.publish({
      combat: {
        weapon,
        kinetic,
        feedback: this.combatHud!.read(
          combat.time,
          this.view!.camera,
          this.snapshot.prefs,
        ),
      },
      speed,
      charges: s.player.dash.available,
      totalCharges: s.player.dash.remaining.length,
      jumps: s.player.airJumps,
      ability: this.fx!.label,
      debug: this.snapshot.prefs.debug
        ? {
            fps: Math.round(1 / this.average),
            frame: this.average * 1000,
            physics: this.simTime,
            position: [p.x, p.y, p.z].map(fmt).join(' / '),
            velocity: [v.x, v.y, v.z].map(fmt).join(' / '),
            vertical: v.y,
            grounded: s.physics.contacts.grounded,
            mode:
              s.player.mode ?? (s.physics.contacts.grounded ? 'Solo' : 'Ar'),
            cooldowns: s.player.dash.remaining.map(fmt).join(' / '),
            objects: this.view!.objects,
            base: this.tuning.base,
            gravity: this.tuning.gravity,
            combat: this.debugCombat(weapon, kinetic),
          }
        : null,
    })
  }
  private debugCombat(weapon: CombatSnapshot['weapon'], kinetic: number) {
    const { lastTrace, lastDamage } = this.session!.combat
    const { particles, tracers } = this.combatFx!.active
    return [
      'Sniper  ' +
        weapon.ammo +
        '/' +
        weapon.capacity +
        '   ' +
        (weapon.ads ? 'ADS' : 'Livre') +
        (weapon.reload ? ' · Recarga' : ''),
      'Cadência ' +
        weapon.interval.toFixed(2) +
        ' s · CD ' +
        weapon.cooldown.toFixed(2) +
        ' s',
      'Recarga ' +
        (weapon.reload ? Math.round(weapon.reload.progress * 100) + '%' : '—') +
        ' · ' +
        (weapon.reload?.result ?? weapon.lastReload ?? '—'),
      'Cinético +' + Math.round(kinetic * 100) + '%',
      lastTrace
        ? 'Tiro #' +
          lastTrace.shot.id +
          ' · ' +
          lastTrace.shot.movement.speed.toFixed(1) +
          ' m/s · ' +
          lastTrace.targets.length +
          ' alvo(s)' +
          (lastTrace.assisted ? ' · Assist.' : '')
        : 'Tiro —',
      ...lastDamage.map(
        ({ region, factors, finalDamage }) =>
          region.kind +
          ' ' +
          Math.round(finalDamage) +
          ' · ' +
          [
            factors.kinetic,
            factors.perfect,
            factors.region,
            factors.penetration,
          ]
            .map((factor) => factor.toFixed(2))
            .join(' × ') +
          ' · Def. ' +
          (factors.beforeDefense
            ? finalDamage / factors.beforeDefense
            : 1
          ).toFixed(2),
      ),
      'Efeitos ' + particles + ' partículas / ' + tracers + ' trilhas',
    ]
  }
  play() {
    if (!this.session || !['MENU', 'PAUSED'].includes(this.machine.current))
      return
    const resume = this.machine.current === 'PAUSED'
    if (!resume) this.resetSession()
    this.state('PLAYING')
    this.audio.unlock()
    this.input!.start()
    if (resume) this.bus.emit('GAME_RESUMED', undefined)
    this.updateHud()
  }
  private resetSession() {
    this.session!.reset()
    this.audio.reset()
    this.fx!.reset()
    this.combatHud!.reset()
    this.combatFx!.reset()
    this.weaponView!.reset()
    this.camera.reset()
    this.clock.reset()
    this.hudElapsed = this.debugElapsed = 0
    this.view!.camera.fov = this.snapshot.prefs.fov
    this.view!.camera.updateProjectionMatrix()
  }
  restart() {
    if (this.machine.current !== 'PAUSED') return
    this.resetSession()
    this.play()
  }
  pause() {
    if (!this.state('PAUSED')) return
    this.input!.stop()
    this.session!.combat.weapon.setAim(false, this.session!.combat.time)
    this.audio.reset()
    this.bus.emit('GAME_PAUSED', undefined)
  }
  menu() {
    if (!this.state('MENU')) return
    this.input!.stop()
    this.view!.debug(this.session!.physics, false)
    this.combatFx!.reset()
  }
  private bindDebug(enabled: boolean) {
    this.view?.countSubmissions(enabled)
    this.debugKeys?.abort()
    this.debugKeys = undefined
    if (!enabled) return
    this.debugKeys = new AbortController()
    window.addEventListener(
      'keydown',
      (e) => {
        if (this.machine.current !== 'PLAYING' || e.repeat) return
        const c = gameConfig.debug
        switch (e.code) {
          case 'BracketLeft':
            this.tuning.base = Math.max(1, this.tuning.base - c.speedStep)
            break
          case 'BracketRight':
            this.tuning.base = Math.min(
              this.tuning.max,
              this.tuning.base + c.speedStep,
            )
            break
          case 'Minus':
            this.tuning.gravity = Math.max(
              1,
              this.tuning.gravity - c.gravityStep,
            )
            break
          case 'Equal':
            this.tuning.gravity = Math.min(
              65,
              this.tuning.gravity + c.gravityStep,
            )
            break
          default:
            return
        }
        e.preventDefault()
      },
      { signal: this.debugKeys.signal },
    )
  }
  preferences(patch: Partial<Preferences>) {
    const prefs = { ...this.snapshot.prefs, ...patch }
    if (patch.debug !== undefined) this.bindDebug(prefs.debug)
    if (patch.quality) this.view?.setQuality(prefs.quality)
    if (!prefs.debug && this.session)
      this.view?.debug(this.session.physics, false)
    savePreferences(prefs)
    this.drawMenu = true
    this.publish({ prefs, debug: null })
  }
  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
      this.publish({ notice: '' })
    } catch {
      this.publish({ notice: 'Tela cheia indisponível neste navegador.' })
    }
  }
  dispose() {
    this.dead = true
    cancelAnimationFrame(this.frame)
    this.abort.abort()
    this.debugKeys?.abort()
    this.watch.disconnect()
    this.input?.dispose()
    this.fx?.dispose()
    this.off.forEach((fn) => fn())
    this.audio.dispose()
    this.combatHud?.dispose()
    this.combatFx?.dispose()
    this.combatDebug?.dispose()
    this.targetView?.dispose()
    this.weaponView?.dispose()
    this.session?.dispose()
    this.view?.dispose()
    this.bus.clear()
    this.listeners.clear()
  }
}
