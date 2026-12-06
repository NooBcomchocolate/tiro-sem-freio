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
  private dead = false
  private frame = 0
  private last = 0
  private hudElapsed = 0
  private average = 1 / 60
  private simTime = 0
  private drawMenu = true
  private watch: ResizeObserver
  private listeners = new Set<() => void>()
  private abort = new AbortController()
  private debugKeys?: AbortController
  private snapshot: Snapshot = { ...initialSnapshot, prefs: readPreferences() }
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
      this.session = new Session(solarYard, this.bus, this.tuning)
      this.view = new ArenaRenderer(this.canvas, solarYard)
      this.view.setQuality(this.snapshot.prefs.quality)
      this.bindDebug(this.snapshot.prefs.debug)
      this.input = new InputManager(
        this.canvas,
        (x, y) => this.camera.look(x, y, this.snapshot.prefs),
        () => this.pause(),
        (notice) => this.publish({ notice }),
      )
      this.fx = new Feedback(
        this.bus,
        () => this.snapshot.prefs,
        (n) => this.camera.landed(n),
      )
      this.bus.on('PLAYER_RESPAWNED', () => this.camera.reset())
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
    this.session!.step(this.input!.read(this.camera.yaw), this.camera.yaw, dt)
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
        )
        this.view.draw()
        this.hudElapsed += dt
        if (this.hudElapsed >= 1 / gameConfig.performance.hudHz) {
          this.hudElapsed = 0
          this.updateHud()
          if (dbg) this.view.debug(this.session.physics, true)
        }
      } else if (this.drawMenu) {
        if (this.machine.current === 'MENU') this.view.menuCamera()
        this.view.draw()
        this.drawMenu = false
      }
      this.frame = requestAnimationFrame(this.loop)
    } catch {
      this.fail(
        'A simulação foi interrompida. Recarregue a arena para reiniciar.',
      )
    }
  }
  private updateHud() {
    const s = this.session!,
      v = s.player.velocity,
      p = s.physics.feet,
      fmt = (n: number) => n.toFixed(1),
      speed = horizontal(v)
    this.publish({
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
          }
        : null,
    })
  }
  play() {
    if (!this.session || !['MENU', 'PAUSED'].includes(this.machine.current))
      return
    const resume = this.machine.current === 'PAUSED'
    if (!resume) this.resetSession()
    this.state('PLAYING')
    this.fx!.unlock()
    this.input!.start()
    if (resume) this.bus.emit('GAME_RESUMED', undefined)
    this.updateHud()
  }
  private resetSession() {
    this.session!.reset()
    this.fx!.reset()
    this.camera.reset()
    this.clock.reset()
    this.hudElapsed = 0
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
    this.bus.emit('GAME_PAUSED', undefined)
  }
  menu() {
    if (!this.state('MENU')) return
    this.input!.stop()
    this.view!.debug(this.session!.physics, false)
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
    this.session?.dispose()
    this.view?.dispose()
    this.bus.clear()
    this.listeners.clear()
  }
}
