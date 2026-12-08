import { arenas, resolveArena } from '../world/arenas/catalog'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { GameEngine } from '../core/engine/GameEngine'
import { initialSnapshot } from '../core/engine/GameSnapshot'
import { Brand, Icon, type Glyph } from './Icons'
import { Settings } from './Settings'
import { Controls } from './Controls'
import { BuildList, Draft, Results } from './RunPanels'
import { Hud } from './Hud'
import { TouchControls } from './TouchControls'
const idleSubscribe = () => () => {}
const initial = () => initialSnapshot
const errorSnapshot = {
  ...initialSnapshot,
  state: 'ERROR' as const,
  notice: 'Falha ao carregar a arena. Verifique a conexão e tente novamente.',
}
const failed = () => errorSnapshot
function MenuButton({
  icon,
  children,
  onClick,
  primary = false,
  disabled = false,
}: {
  icon: Glyph
  children: React.ReactNode
  onClick: React.MouseEventHandler<HTMLButtonElement>
  primary?: boolean
  disabled?: boolean
}) {
  return (
    <button
      className={primary ? 'primary menu-button' : 'secondary menu-button'}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} size={primary ? 23 : 19} />
      <span>{children}</span>
      {primary && <Icon name="arrow" size={22} />}
    </button>
  )
}
function App() {
  const root = useRef<HTMLElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    touchArea = useRef<HTMLDivElement>(null),
    lastPointer = useRef(''),
    savedVolume = useRef(0.55)
  const [engine, setEngine] = useState<GameEngine | null>(null),
    [settings, setSettings] = useState(false),
    [seed, setSeed] = useState(''),
    [showBuild, setShowBuild] = useState(false),
    [full, setFull] = useState(false),
    [loadFailed, setLoadFailed] = useState(false)
  const [arenaId, setArenaId] = useState(arenas.keys().next().value)
  useEffect(() => {
    let alive = true
    let engine: GameEngine | undefined
    void import('../core/engine/GameEngine')
      .then(({ GameEngine }) => {
        if (!alive) return
        engine = new GameEngine(
          root.current!,
          canvas.current!,
          resolveArena(arenaId),
        )
        setEngine(engine)
        void engine.init()
      })
      .catch(() => {
        if (alive) setLoadFailed(true)
      })
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => {
      alive = false
      engine?.dispose()
      document.removeEventListener('fullscreenchange', change)
    }
  }, [arenaId])
  const s = useSyncExternalStore(
    engine?.subscribe ?? idleSubscribe,
    engine?.getSnapshot ?? (loadFailed ? failed : initial),
  )
  const playing = s.state === 'PLAYING',
    paused = s.state === 'PAUSED'
  const rotate = s.mobile && s.portrait && s.state !== 'ERROR'
  const pointer = (e: React.MouseEvent) =>
    e.detail === 0
      ? ''
      : (e.nativeEvent as PointerEvent).pointerType || lastPointer.current
  const toggleSound = () => {
    if (s.prefs.volume > 0) {
      savedVolume.current = s.prefs.volume
      engine?.preferences({ volume: 0 })
    } else engine?.preferences({ volume: savedVolume.current })
  }
  return (
    <main
      ref={root}
      className={`game${playing ? ' active' : ''}${s.touchAvailable ? ' touch-capable' : ''}${s.mobile ? ' mobile' : ''}`}
      onPointerDownCapture={(e) => {
        lastPointer.current = e.pointerType
      }}
    >
      <canvas
        ref={canvas}
        aria-label={'Arena 3D ' + (engine?.arena.name ?? '')}
      />
      {rotate ? (
        <section className="rotate-screen" aria-label="Orientação da tela">
          <Icon name="expand" size={25} />
          <h2>GIRE O CELULAR</h2>
          <p>Use a tela na horizontal para jogar.</p>
          <button
            className="secondary mobile-option"
            onClick={() => engine?.menu()}
          >
            {paused ? 'Menu principal' : 'Voltar'}
          </button>
        </section>
      ) : s.state === 'DRAFT' && s.run ? (
        <Draft
          run={s.run}
          disabled={s.restoring}
          choose={(id, e) => engine?.choose(id, pointer(e))}
        />
      ) : s.state === 'GAME_OVER' && s.run ? (
        <Results
          run={s.run}
          disabled={s.restoring}
          restart={(e) => engine?.restart(pointer(e))}
          menu={() => engine?.menu()}
        />
      ) : paused && showBuild && s.run ? (
        <section className="run-panel">
          <div className="run-sheet">
            <h2>Build atual</h2>
            <BuildList run={s.run} />
            <button
              className="secondary run-action"
              onClick={() => setShowBuild(false)}
            >
              Voltar à pausa
            </button>
          </div>
        </section>
      ) : playing ? (
        <Hud s={s} pause={() => engine?.pause()} />
      ) : (
        <div className={'shell' + (paused ? ' paused' : ' menu-home')}>
          <div className="scrim" />
          <div className="grain" />
          <header>
            <Brand />
            <div className="tools">
              <button
                className="icon-btn audio-button"
                title={s.prefs.volume ? 'Silenciar' : 'Ativar som'}
                aria-label={s.prefs.volume ? 'Silenciar' : 'Ativar som'}
                onClick={toggleSound}
              >
                <Icon name={s.prefs.volume ? 'volume' : 'muted'} size={17} />
              </button>
              <button
                className="fullscreen"
                aria-label={full ? 'Sair da tela cheia' : 'Tela cheia'}
                onClick={() => void engine?.fullscreen()}
              >
                <Icon name="expand" size={15} />
                <span>{full ? 'Sair da tela cheia' : 'Tela cheia'}</span>
              </button>
            </div>
          </header>
          <section className="hero">
            {s.state === 'ERROR' ? (
              <>
                <div className="eyebrow">
                  <i /> Sistema gráfico
                </div>
                <h1 className="short-title">
                  ARENA
                  <br />
                  <em>INDISPONÍVEL</em>
                </h1>
                <button className="primary" onClick={() => location.reload()}>
                  Tentar novamente <Icon name="reset" />
                </button>
              </>
            ) : paused ? (
              <>
                <div className="eyebrow">
                  <i /> Sessão em pausa
                </div>
                <h1 className="short-title">
                  PAUSADO<em>.</em>
                </h1>
                <div className="menu-actions">
                  <MenuButton
                    primary
                    icon="play"
                    disabled={s.restoring}
                    onClick={(e) => engine?.play(pointer(e))}
                  >
                    Continuar
                  </MenuButton>
                  <MenuButton
                    icon="reset"
                    disabled={s.restoring}
                    onClick={(e) => engine?.restart(pointer(e))}
                  >
                    Reiniciar
                  </MenuButton>
                  <MenuButton icon="sliders" onClick={() => setSettings(true)}>
                    Configurações
                  </MenuButton>
                  {s.run && (
                    <MenuButton icon="keys" onClick={() => setShowBuild(true)}>
                      Build atual
                    </MenuButton>
                  )}
                  <MenuButton icon="back" onClick={() => engine?.menu()}>
                    Menu principal
                  </MenuButton>
                </div>
              </>
            ) : (
              <>
                <div className="eyebrow">
                  <i /> {engine?.arena.name} · Sobrevivência
                  {arenas.size > 1 && (
                    <select
                      aria-label="Arena"
                      value={arenaId}
                      onChange={(e) => {
                        setEngine(null)
                        setArenaId(e.target.value)
                      }}
                    >
                      {[...arenas].map(([id, arena]) => (
                        <option key={id} value={id}>
                          {arena.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <h1>
                  TIRO SEM
                  <br />
                  <em>FREIO</em>
                </h1>
                <p className="intro">
                  Sobreviva à horda. Escolha uma carta a cada onda.
                </p>
                <div className="menu-actions mode-actions">
                  <button
                    className="primary menu-button"
                    disabled={s.state !== 'MENU' || s.restoring}
                    onClick={(e) => engine?.play(pointer(e), 'survival', seed)}
                  >
                    <Icon name="play" size={23} />
                    <span>
                      {s.state === 'INITIALIZING'
                        ? 'Carregando'
                        : 'Sobrevivência'}
                    </span>
                    <Icon name="arrow" size={22} />
                  </button>
                  <MenuButton
                    icon="play"
                    disabled={s.state !== 'MENU' || s.restoring}
                    onClick={(e) => engine?.play(pointer(e), 'training')}
                  >
                    Treinamento
                  </MenuButton>
                  <label className="seed-field">
                    Seed{' '}
                    <input
                      aria-label="Seed da run"
                      maxLength={80}
                      placeholder="Aleatória"
                      value={seed}
                      onChange={(e) => setSeed(e.target.value)}
                    />
                  </label>
                  <MenuButton icon="sliders" onClick={() => setSettings(true)}>
                    Configurações
                  </MenuButton>
                </div>
              </>
            )}
          </section>
          <div className="arena-id">
            <div className="locator">
              <Icon name="pin" size={20} />
            </div>
            <div>
              <small>ARENA 01</small>
              <b>{s.arenaName.toUpperCase()}</b>
            </div>
          </div>
          <Controls />
          <div className="touch-guide">
            Joystick para mover. Arraste para olhar. Use Mira, Tiro e Recarga.
          </div>
        </div>
      )}
      {s.touchAvailable && (
        <TouchControls
          area={touchArea}
          visible={playing && s.mobile && !rotate}
          p={s.mobilePrefs}
          dashProgress={s.dashProgress}
          dashReady={s.dashReady}
          jumps={s.jumps}
          sliding={s.sliding}
          aiming={s.combat?.weapon.ads ?? false}
          reloading={!!s.combat?.weapon.reload}
        />
      )}
      {s.notice && !rotate && (
        <div
          className={'notice' + (s.state === 'ERROR' ? ' error' : '')}
          role="status"
        >
          {s.notice}
          {s.restoring && (
            <button
              className="secondary mobile-option"
              onClick={() => location.reload()}
            >
              Recarregar arena
            </button>
          )}
        </div>
      )}
      {settings && engine && (
        <Settings
          engine={engine}
          p={s.prefs}
          mobile={s.touchAvailable ? s.mobilePrefs : undefined}
          preferTouch={s.mobile || matchMedia('(pointer: coarse)').matches}
          touchArea={touchArea}
          close={() => setSettings(false)}
        />
      )}
    </main>
  )
}
export default App
