import { useEffect, useRef, useState, type RefObject } from 'react'
import type { GameEngine } from '../core/engine/GameEngine'
import type { Preferences } from '../services/preferences'
import type { Quality } from '../config/game'
import type { WeaponDefinition } from '../config/combat'
import { Icon } from './Icons'
import { MobileSettings } from './MobileSettings'
import type { MobilePreferences } from '../services/mobilePreferences'
export function Settings({
  engine,
  p,
  mobile,
  preferTouch,
  touchArea,
  close,
}: {
  engine: GameEngine
  p: Preferences
  mobile?: MobilePreferences
  preferTouch: boolean
  touchArea: RefObject<HTMLDivElement | null>
  close: () => void
}) {
  const panel = useRef<HTMLDialogElement>(null)
  const [section, setSection] = useState<'general' | 'touch' | 'layout'>(
    preferTouch && mobile ? 'touch' : 'general',
  )
  function show(next: typeof section) {
    setSection(next)
    if (panel.current) panel.current.scrollTop = 0
  }
  useEffect(() => {
    const d = panel.current!
    d.showModal()
    return () => d.close()
  }, [])
  const range = (
    key:
      | 'sensitivity'
      | 'fov'
      | 'effects'
      | 'volume'
      | 'adsSensitivity'
      | 'cameraKick'
      | 'shake'
      | 'combatPulse',
    label: string,
    min: number,
    max: number,
    step: number,
    display: string,
  ) => (
    <label className="range-row">
      <span>
        {label}
        <span className="range-value" aria-hidden="true">
          {display}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={p[key]}
        onChange={(e) => engine.preferences({ [key]: +e.target.value })}
      />
    </label>
  )
  const toggle = (
    key:
      | 'aimAssist'
      | 'damageNumbers'
      | 'hitstop'
      | 'debugRays'
      | 'debugHitboxes'
      | 'debugWeakPoints'
      | 'debugPenetration',
    label: string,
  ) => (
    <label className="select-row">
      {label}
      <input
        type="checkbox"
        checked={p[key]}
        onChange={(e) => engine.preferences({ [key]: e.target.checked })}
      />
    </label>
  )
  const weaponNumber = (
    key:
      | 'damage'
      | 'capacity'
      | 'interval'
      | 'critical'
      | 'penetration'
      | 'retention'
      | 'range'
      | 'reload',
    label: string,
    min: number,
    max: number,
    step: number,
  ) => {
    const tuning: WeaponDefinition = engine.weaponTuning
    return (
      <label className="select-row">
        {label}
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          defaultValue={key === 'reload' ? tuning.reload.duration : tuning[key]}
          onChange={(e) => {
            if (!e.target.value || !e.target.validity.valid) return
            if (key === 'reload')
              tuning.reload.duration = e.target.valueAsNumber
            else tuning[key] = e.target.valueAsNumber
          }}
        />
      </label>
    )
  }
  return (
    <dialog
      ref={panel}
      className={section === 'layout' ? 'layout-dialog' : undefined}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-labelledby="settings-title"
    >
      <div className="dialog-top">
        <Icon name="sliders" />
        <button
          className="icon-btn"
          aria-label="Fechar configurações"
          onClick={close}
        >
          <Icon name="close" />
        </button>
      </div>
      <h2 id="settings-title">CONFIGURAÇÕES</h2>
      {mobile && (
        <nav className="settings-sections" aria-label="Seções de configurações">
          <button
            type="button"
            className="secondary mobile-option"
            aria-pressed={section === 'general'}
            onClick={() => show('general')}
          >
            Geral
          </button>
          <button
            type="button"
            className="secondary mobile-option"
            aria-pressed={section === 'touch'}
            onClick={() => show('touch')}
          >
            Mobile
          </button>
          <button
            type="button"
            className="secondary mobile-option"
            aria-pressed={section === 'layout'}
            onClick={() => show('layout')}
          >
            Editar layout
          </button>
        </nav>
      )}
      {section === 'general' ? (
        <>
          {range(
            'sensitivity',
            'Sensibilidade do mouse',
            0.2,
            3,
            0.05,
            p.sensitivity.toFixed(2) + '×',
          )}
          {range(
            'adsSensitivity',
            'Sensibilidade em ADS',
            0.15,
            1.5,
            0.05,
            p.adsSensitivity.toFixed(2) + '×',
          )}
          {range('fov', 'Campo de visão', 65, 115, 1, p.fov + '°')}
          {range(
            'effects',
            'Efeitos de câmera',
            0,
            1,
            0.05,
            Math.round(p.effects * 100) + '%',
          )}
          {range(
            'volume',
            'Volume',
            0,
            1,
            0.05,
            Math.round(p.volume * 100) + '%',
          )}
          <details>
            <summary>Combate e acessibilidade</summary>
            {range(
              'cameraKick',
              'Recuo de câmera',
              0,
              1,
              0.05,
              Math.round(p.cameraKick * 100) + '%',
            )}
            {range(
              'shake',
              'Tremor de câmera',
              0,
              1,
              0.05,
              Math.round(p.shake * 100) + '%',
            )}
            {range(
              'combatPulse',
              'Pulso visual',
              0,
              1,
              0.05,
              Math.round(p.combatPulse * 100) + '%',
            )}
            {toggle('hitstop', 'Hitstop em eliminações críticas')}
            {toggle('aimAssist', 'Magnetismo de mira')}
            {toggle('damageNumbers', 'Números de dano')}
          </details>
          <label className="select-row">
            Qualidade gráfica
            <select
              value={p.quality}
              onChange={(e) =>
                engine.preferences({ quality: e.target.value as Quality })
              }
            >
              {['Baixa', 'Média', 'Alta'].map((q) => (
                <option key={q}>{q}</option>
              ))}
            </select>
          </label>
          <label className="select-row">
            Depuração{' '}
            <input
              type="checkbox"
              checked={p.debug}
              onChange={(e) => engine.preferences({ debug: e.target.checked })}
            />
          </label>
          {p.debug && (
            <details>
              <summary>Ajustes temporários de desenvolvimento</summary>
              {toggle('debugRays', 'Raios de disparo')}
              {toggle('debugHitboxes', 'Hitboxes de alvos')}
              {toggle('debugWeakPoints', 'Pontos vulneráveis')}
              {toggle('debugPenetration', 'Impactos e penetração')}
              {weaponNumber('damage', 'Dano base', 1, 2000, 1)}
              {weaponNumber('capacity', 'Capacidade', 1, 12, 1)}
              {weaponNumber('interval', 'Intervalo (s)', 0.05, 3, 0.05)}
              {weaponNumber('reload', 'Recarga (s)', 0.2, 8, 0.1)}
              {weaponNumber('critical', 'Multiplicador de cabeça', 1, 10, 0.1)}
              {weaponNumber('penetration', 'Alvos por disparo', 1, 12, 1)}
              {weaponNumber('retention', 'Retenção por impacto', 0, 1, 0.05)}
              {weaponNumber('range', 'Alcance (m)', 5, 250, 5)}
              <label className="select-row">
                Velocidade base (m/s)
                <input
                  type="number"
                  min="1"
                  max={engine.tuning.max}
                  defaultValue={engine.tuning.base}
                  onChange={(e) => {
                    if (e.target.validity.valid && e.target.value)
                      engine.tuning.base = e.target.valueAsNumber
                  }}
                />
              </label>
              <label className="select-row">
                Gravidade (m/s²)
                <input
                  type="number"
                  min="1"
                  max="65"
                  defaultValue={engine.tuning.gravity}
                  onChange={(e) => {
                    if (e.target.validity.valid && e.target.value)
                      engine.tuning.gravity = e.target.valueAsNumber
                  }}
                />
              </label>
            </details>
          )}
        </>
      ) : (
        mobile && (
          <MobileSettings
            engine={engine}
            p={mobile}
            area={touchArea}
            edit={section === 'layout'}
          />
        )
      )}
      <button className="primary dialog-done" onClick={close}>
        Concluir
        <Icon name="arrow" />
      </button>
    </dialog>
  )
}
