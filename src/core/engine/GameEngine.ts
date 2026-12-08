import { HordeView } from '../../rendering/HordeView'
import type { Choice } from '../../roguelike/Build'
import { copySniper } from '../../config/combat'
import { kineticBonus } from '../../combat/damage/DamageResolver'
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
import { InputManager } from '../../input/InputManager'
import { isTouchPointer } from '../../input/TouchInput'
import { TouchViewport } from '../../input/TouchViewport'
import {
  readMobilePreferences,
  saveMobilePreferences,
  validateMobilePreferences,
  type MobilePreferences,
} from '../../services/mobilePreferences'
import { MobileQuality } from '../../rendering/MobileQuality'
import { ArenaRenderer } from '../../rendering/Renderer'
import { initPhysics } from '../../physics/CapsuleWorld'
import { resolveArena } from '../../world/arenas/catalog'
import { horizontal } from '../../shared/math'
import { EventBus } from '../events'
import { FixedClock } from '../fixedClock'
import { GameStateMachine, type GameState } from '../state'
import { Session } from '../Session'
import { Feedback } from '../../effects/Feedback'
import {
  initialSnapshot,
  type CombatSnapshot,
  type Snapshot,
} from './GameSnapshot'
export class GameEngine {
  private clock = new FixedClock()
  private machine = new GameStateMachine()
  private bus = new EventBus()
  private camera = new FirstPerson()
  private session?: Session
  private input?: InputManager
  private viewport: TouchViewport
  private governor?: MobileQuality
  private contextLost = false
  private view?: ArenaRenderer
  private fx?: Feedback
  private audio = new AudioManager(
    () => this.snapshot.prefs.volume,
    () => {
      if (this.snapshot.mobile) this.pause()
    },
  )
  private combatHud?: CombatFeedback
  private combatFx?: CombatEffects
  private combatDebug?: CombatDebug
  private hordeView?: HordeView
  private renderMs = 0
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
  private snapshot: Snapshot
  readonly weaponTuning = copySniper()
  readonly tuning: MovementTuning = { ...gameConfig.movement }
  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }
  getSnapshot = () => this.snapshot
  constructor(
    private root: HTMLElement,
    private canvas: HTMLCanvasElement,
    readonly arena = resolveArena(),
  ) {
    this.viewport = new TouchViewport(root)
    this.snapshot = {
      ...initialSnapshot,
      arenaName: this.arena.name,
      prefs: readPreferences(),
      mobilePrefs: readMobilePreferences(),
      touchAvailable: this.viewport.available,
      portrait: this.viewport.portrait,
    }
    const signal = this.abort.signal
    this.viewport.bind(
      signal,
      () => {
        const touchAvailable = this.viewport.available,
          portrait = this.viewport.portrait
        if (
          touchAvailable !== this.snapshot.touchAvailable ||
          portrait !== this.snapshot.portrait
        )
          this.publish({ touchAvailable, portrait })
      },
      (screenChanged) => {
        if (!this.snapshot.mobile) return
        if (this.viewport.portrait) this.pause()
        else if (screenChanged) this.input?.clearTouch()
      },
      () => {
        if (this.snapshot.mobile) this.pause()
      },
    )
    window.addEventListener('blur', () => this.pause(), { signal })
    window.addEventListener('pagehide', () => this.pause(), { signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.pause()
      },
      { signal },
    )
    root.addEventListener(
      'contextmenu',
      (e) => {
        if (this.snapshot.mobile && this.machine.current === 'PLAYING')
          e.preventDefault()
      },
      { signal },
    )
    this.watch = new ResizeObserver(() => {
      this.drawMenu = true
      if (!this.contextLost) this.view?.resize()
      if (this.snapshot.mobile) this.input?.clearTouch()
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
    this.governor?.resetTiming()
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
        this.arena,
        this.bus,
        this.tuning,
        this.weaponTuning,
      )
      this.view = new ArenaRenderer(
        this.canvas,
        this.arena,
        this.viewport.preferred,
      )
      this.weaponView = new ViewWeapon(this.view.viewmodel)
      this.hordeView = new HordeView(this.view.scene)
      this.targetView = new TargetView(this.view.scene, this.session.targets)
      this.combatFx = new CombatEffects(
        this.view.scene,
        this.bus,
        this.weaponView,
        () => this.snapshot.prefs.hitstop,
        () => this.effectsQuality,
      )
      this.combatHud = new CombatFeedback(this.bus)
      this.combatDebug = new CombatDebug(this.view.scene)
      this.off = bindCombatAudio(this.bus, this.audio)
      this.off.push(
        this.bus.on('MELEE_SOUND', ({ attack }) => {
          const tones: Record<string, number> = {
            'passo-perseguidor':85,'passo-investidor':62,'passo-saltador':195,'passo-avancador':460,'passo-duelista':120,
            tambor: 105,
            pouso: 68,
            lanca: 610,
            corte: 350,
            primeiro: 480,
            segundo: 390,
            estocada: 680,
          }
          this.audio.play({
            from: tones[attack] ?? 260,
            to: 55,
            duration: 0.14,
            volume: attack.startsWith('passo-')?.022:.09,
            noise: attack === 'pouso' ? 190 : 970,
          })
        }),
      )
      this.off.push(
        this.bus.on('PLAYER_HURT', () =>
          this.audio.play({
            from: 120,
            to: 42,
            duration: 0.14,
            volume: 0.18,
            wave: 'triangle',
            noise: 700,
          }),
        ),
      )
      this.view.setQuality(this.snapshot.prefs.quality)
      this.bindDebug(this.snapshot.prefs.debug)
      this.input = new InputManager(
        this.root,
        this.canvas,
        (x, y) =>
          this.camera.look(
            x,
            y,
            this.snapshot.prefs,
            this.session!.combat.weapon.aiming,
          ),
        (x, y) => {
          const p = this.snapshot.mobilePrefs
          const scale = this.session!.combat.weapon.aiming
            ? this.snapshot.prefs.adsSensitivity
            : 1
          this.camera.touchLook(x, y, p.horizontal, p.vertical, scale)
        },
        () => this.snapshot.mobilePrefs,
        () => this.acceptTouch(),
        () => this.pause(),
        (notice) => this.publish({ notice }),
      )
      this.fx = new Feedback(this.bus, this.audio, (n) => this.camera.landed(n))
      this.off.push(this.bus.on('PLAYER_RESPAWNED', () => this.camera.reset()))
      this.canvas.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault()
          this.contextLost = true
          cancelAnimationFrame(this.frame)
          this.pause()
          this.publish({
            restoring: true,
            notice: 'Conexão gráfica interrompida. Aguardando recuperação.',
          })
        },
        { signal: this.abort.signal },
      )
      this.canvas.addEventListener(
        'webglcontextrestored',
        () => {
          if (!this.contextLost || this.machine.current === 'ERROR') return
          this.contextLost = false
          this.view!.restore(this.snapshot.prefs.quality, this.governor)
          this.drawMenu = true
          this.last = 0
          this.publish({ restoring: false, notice: '' })
          this.frame = requestAnimationFrame(this.loop)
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
    this.audio.suspend()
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
    const phase = this.session!.run?.phase
    if (phase === 'draft' || phase === 'over') {
      this.state(phase === 'draft' ? 'DRAFT' : 'GAME_OVER')
      this.input!.stop()
      this.session!.combat.weapon.setAim(false, this.session!.combat.time)
      this.audio.suspend()
      this.updateHud()
    }
  }
  private loop = (now: number) => {
    if (
      this.dead ||
      this.contextLost ||
      !this.view ||
      !this.session ||
      this.machine.current === 'ERROR'
    )
      return
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.5) : 0
    this.last = now
    try {
      if (this.machine.current === 'PLAYING') {
        const dbg = this.snapshot.prefs.debug,
          governor = this.governor
        const start = dbg || governor ? performance.now() : 0
        const alpha = this.clock.advance(dt, this.simulate)
        if (dbg) {
          this.simTime = performance.now() - start
          if (dt > 0) this.average += 0.08 * (dt - this.average)
        }
        const elapsed = governor ? governor.drawDelta(now) : dt
        let work: number | null = null
        if (elapsed >= 0) {
          const drawStart = dbg ? performance.now() : 0
          this.camera.draw(
            this.view.camera,
            this.session,
            this.snapshot.prefs,
            alpha,
            elapsed,
            this.combatHud!.cameraRoll(elapsed, this.snapshot.prefs),
          )
          this.drawCombat(alpha, elapsed)
          this.view.draw(true)
          if (dbg) this.renderMs = performance.now() - drawStart
          if (governor) work = performance.now() - start
        }
        if (governor?.sample(dt, work))
          this.view.setQuality(this.snapshot.prefs.quality, governor)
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
        this.effectsQuality,
      )
    const run = this.session!.run
    this.hordeView!.draw(
      run?.horde,
      run?.elapsed ?? 0,
      alpha,
      this.view!.camera,
      prefs.debug,
    )
    this.targetView!.draw(combat.time, alpha, prefs)
    this.combatDebug!.draw(combat.lastTrace, prefs)
  }
  private get effectsQuality() {
    return this.governor?.effectsQuality ?? this.snapshot.prefs.quality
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
      run: s.run?.snapshot() ?? null,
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
      ...(this.snapshot.mobile && {
        dashProgress: s.player.dash.remaining.map(
          (time) => 1 - time / s.player.config.dashRecharge,
        ),
        dashReady: s.player.dash.available > 0 && s.player.dash.active === 0,
        sliding: s.player.sliding,
      }),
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
            direction: [this.camera.yaw, this.camera.pitch]
              .map((n) => n.toFixed(3))
              .join(' / '),
            renderProfile: this.governor
              ? this.governor.profile + ' · DPR ' + this.governor.dpr.toFixed(2)
              : '',
          }
        : null,
    })
  }
  private debugCombat(weapon: CombatSnapshot['weapon'], kinetic: number) {
    const { lastTrace, lastDamage } = this.session!.combat
    const { particles, tracers } = this.combatFx!.active
    return [
      ...(this.session!.run ? this.runDiagnostics() : []),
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
        (weapon.reload ? Math.round(weapon.reload.timeline * 100) + '%' : '—') +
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
  private runDiagnostics() {
    const r = this.session!.run!,
      n = r.horde.entities.size,
      bolts = r.horde.bolts.active.size
    const nearest = [...r.horde.entities.values()]
      .filter((e) => e.definition.interval !== undefined)
      .sort(
        (a, b) =>
          Math.hypot(
            a.position.x - r.horde.physics.feet.x,
            a.position.z - r.horde.physics.feet.z,
          ) -
          Math.hypot(
            b.position.x - r.horde.physics.feet.x,
            b.position.z - r.horde.physics.feet.z,
          ),
      )[0]
    return [
      ...(nearest
        ? [
            nearest.spec.kind +
              ' · ' +
              nearest.phase +
              ' · ' +
              nearest.attack +
              ' #' +
              nearest.attacks,
            'Alcance ' +
              nearest.definition.range.toFixed(2) +
              ' m · destino ' +
              [nearest.aimPoint.x, nearest.aimPoint.y, nearest.aimPoint.z]
                .map((n) => n.toFixed(1))
                .join(' / '),
          ]
        : []),
      n +
        ' hostis · ' +
        bolts +
        ' projéteis · ' +
        (n + bolts + 1) +
        ' entidades',
      'IA ' +
        r.aiMs.toFixed(2) +
        ' ms · física ' +
        r.physicsMs.toFixed(2) +
        ' ms · render CPU ' +
        this.renderMs.toFixed(2) +
        ' ms',
    ]
  }
  private replaceSession(seed?: string) {
    this.targetView!.dispose()
    this.session!.dispose()
    this.hordeView!.dispose()
    this.hordeView = new HordeView(this.view!.scene)
    this.session = new Session(
      this.arena,
      this.bus,
      this.tuning,
      this.weaponTuning,
      [],
      seed,
    )
    this.targetView = new TargetView(this.view!.scene, this.session.targets)
  }
  private setMobile(mobile: boolean) {
    if (mobile === this.snapshot.mobile) return
    this.governor = mobile
      ? new MobileQuality(
          this.snapshot.mobilePrefs.quality,
          this.snapshot.mobilePrefs.maxDpr,
          window.devicePixelRatio || 1,
        )
      : undefined
    if (!this.contextLost)
      this.view?.setQuality(this.snapshot.prefs.quality, this.governor)
    this.drawMenu = true
    this.publish({
      mobile,
      notice: this.contextLost ? this.snapshot.notice : '',
    })
  }
  private acceptTouch() {
    if (!this.snapshot.mobile) {
      this.setMobile(true)
      this.input?.useTouch()
    }
    if (this.viewport.portrait) {
      this.pause()
      return false
    }
    return true
  }
  play(
    pointerType = '',
    mode: 'training' | 'survival' = 'training',
    seed = '',
  ) {
    if (
      !this.session ||
      this.contextLost ||
      !['MENU', 'PAUSED'].includes(this.machine.current)
    )
      return
    const resume = this.machine.current === 'PAUSED'
    const mobile =
      isTouchPointer(pointerType) ||
      (this.snapshot.mobile && resume) ||
      (!pointerType && (this.snapshot.mobile || this.viewport.preferred))
    this.setMobile(mobile)
    if (mobile && this.viewport.portrait) {
      void this.viewport.enter()
      return
    }
    if (!resume) {
      if (mode === 'survival') {
        const actual =
          seed.trim() ||
          Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) =>
            n.toString(36),
          ).join('-')
        this.replaceSession(actual)
        this.resetSession(false)
      } else this.resetSession()
    }
    this.state('PLAYING')
    this.audio.unlock()
    this.input!.start(mobile)
    if (mobile) void this.viewport.enter()
    if (resume) this.bus.emit('GAME_RESUMED', undefined)
    this.updateHud()
  }
  private resetSession(resetWorld = true) {
    if (resetWorld) this.session!.reset()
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
  restart(pointerType = '') {
    if (this.contextLost) return
    if (this.machine.current === 'GAME_OVER') {
      const seed = this.session!.seed
      this.menu()
      this.play(pointerType, 'survival', seed)
      return
    }
    if (this.machine.current !== 'PAUSED') return
    this.resetSession()
    this.play(pointerType)
  }
  choose(choice: Choice, pointerType = '') {
    const s = this.session
    if (
      this.machine.current !== 'DRAFT' ||
      this.contextLost ||
      (this.snapshot.mobile && this.viewport.portrait) ||
      !s?.run?.choose(choice, s.player, s.combat.weapon)
    )
      return
    this.state('PLAYING')
    const mobile = isTouchPointer(pointerType) || this.snapshot.mobile
    this.setMobile(mobile)
    this.audio.unlock()
    this.input!.start(mobile)
    if (mobile) void this.viewport.enter()
    this.updateHud()
  }
  pause() {
    if (!this.state('PAUSED')) return
    this.input!.stop()
    this.session!.combat.weapon.setAim(false, this.session!.combat.time)
    this.audio.suspend()
    Object.assign(this.session!.previous, this.session!.physics.feet)
    this.session!.previousEye = this.session!.eye
    this.bus.emit('GAME_PAUSED', undefined)
  }
  menu() {
    if (this.snapshot.mobile && this.viewport.portrait) this.setMobile(false)
    this.viewport.releaseOrientation()
    if (!this.state('MENU')) return
    this.input!.stop()
    this.audio.suspend()
    this.view!.debug(this.session!.physics, false)
    this.combatFx!.reset()
    if (this.session!.run) {
      this.replaceSession()
      this.publish({ run: null })
    }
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
    if (patch.quality && !this.contextLost)
      this.view?.setQuality(prefs.quality, this.governor)
    if (!prefs.debug && this.session)
      this.view?.debug(this.session.physics, false)
    savePreferences(prefs)
    this.drawMenu = true
    this.publish({ prefs, debug: null })
  }
  mobilePreferences(patch: Partial<MobilePreferences>) {
    const mobilePrefs = validateMobilePreferences({
      ...this.snapshot.mobilePrefs,
      ...patch,
    })
    if (
      this.snapshot.mobile &&
      (patch.quality !== undefined || patch.maxDpr !== undefined)
    ) {
      this.governor = new MobileQuality(
        mobilePrefs.quality,
        mobilePrefs.maxDpr,
        window.devicePixelRatio || 1,
      )
      if (!this.contextLost)
        this.view?.setQuality(this.snapshot.prefs.quality, this.governor)
      this.drawMenu = true
    }
    saveMobilePreferences(mobilePrefs)
    this.publish({ mobilePrefs })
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
    this.viewport.releaseOrientation()
    this.input?.dispose()
    this.fx?.dispose()
    this.off.forEach((fn) => fn())
    this.audio.dispose()
    this.combatHud?.dispose()
    this.combatFx?.dispose()
    this.combatDebug?.dispose()
    this.hordeView?.dispose()
    this.targetView?.dispose()
    this.weaponView?.dispose()
    this.session?.dispose()
    this.view?.dispose()
    this.bus.clear()
    this.listeners.clear()
  }
}
