import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { GameEngine, initialSnapshot } from '../core/engine/GameEngine'
import { Brand, Icon, type Glyph } from './Icons'
import { Settings } from './Settings'
import { Controls } from './Controls'
import { Hud } from './Hud'
const idleSubscribe = () => () => {}
const initial = () => initialSnapshot
function MenuButton({
  icon,
  children,
  onClick,
  primary = false,
}: {
  icon: Glyph
  children: React.ReactNode
  onClick: () => void
  primary?: boolean
}) {
  return (
    <button
      className={primary ? 'primary menu-button' : 'secondary menu-button'}
      onClick={onClick}
    >
      <Icon name={icon} size={primary ? 23 : 19} />
      <span>{children}</span>
      {primary && <Icon name="arrow" size={22} />}
    </button>
  )
}
function App() {
  const canvas = useRef<HTMLCanvasElement>(null),
    savedVolume = useRef(0.55)
  const [engine, setEngine] = useState<GameEngine | null>(null),
    [settings, setSettings] = useState(false),
    [full, setFull] = useState(false)
  useEffect(() => {
    const e = new GameEngine(canvas.current!)
    setEngine(e)
    void e.init()
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => {
      e.dispose()
      document.removeEventListener('fullscreenchange', change)
    }
  }, [])
  const s = useSyncExternalStore(
    engine?.subscribe ?? idleSubscribe,
    engine?.getSnapshot ?? initial,
  )
  const playing = s.state === 'PLAYING',
    paused = s.state === 'PAUSED'
  const toggleSound = () => {
    if (s.prefs.volume > 0) {
      savedVolume.current = s.prefs.volume
      engine?.preferences({ volume: 0 })
    } else engine?.preferences({ volume: savedVolume.current })
  }
  return (
    <main className={playing ? 'game active' : 'game'}>
      <canvas ref={canvas} aria-label="Arena 3D Pátio Solar" />
      {playing ? (
        <Hud s={s} pause={() => engine?.pause()} />
      ) : (
        <div className={'shell' + (paused ? ' paused' : '')}>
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
                    onClick={() => engine?.play()}
                  >
                    Continuar
                  </MenuButton>
                  <MenuButton icon="reset" onClick={() => engine?.restart()}>
                    Reiniciar
                  </MenuButton>
                  <MenuButton icon="sliders" onClick={() => setSettings(true)}>
                    Configurações
                  </MenuButton>
                  <MenuButton icon="back" onClick={() => engine?.menu()}>
                    Menu principal
                  </MenuButton>
                </div>
              </>
            ) : (
              <>
                <div className="eyebrow">
                  <i /> Laboratório de movimento
                </div>
                <h1>
                  TIRO SEM
                  <br />
                  <em>FREIO</em>
                </h1>
                <p className="intro">
                  Domine o impulso, encadeie saltos e explore
                  <br className="wide" /> a arena em primeira pessoa.
                </p>
                <div className="menu-actions">
                  <button
                    className="primary menu-button"
                    disabled={s.state !== 'MENU'}
                    onClick={() => engine?.play()}
                  >
                    <Icon name="play" size={23} />
                    <span>
                      {s.state === 'INITIALIZING' ? 'Carregando' : 'Jogar'}
                    </span>
                    <Icon name="arrow" size={22} />
                  </button>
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
              <b>PÁTIO SOLAR</b>
            </div>
          </div>
          <Controls />
        </div>
      )}
      {s.notice && (
        <div
          className={'notice' + (s.state === 'ERROR' ? ' error' : '')}
          role="status"
        >
          {s.notice}
        </div>
      )}
      {settings && engine && (
        <Settings
          engine={engine}
          p={s.prefs}
          close={() => setSettings(false)}
        />
      )}
    </main>
  )
}
export default App
