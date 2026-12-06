import { useEffect, useRef } from 'react'
import type { GameEngine } from '../core/engine/GameEngine'
import type { Preferences } from '../services/preferences'
import type { Quality } from '../config/game'
import { Icon } from './Icons'
export function Settings({
  engine,
  p,
  close,
}: {
  engine: GameEngine
  p: Preferences
  close: () => void
}) {
  const panel = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = panel.current!
    d.showModal()
    return () => d.close()
  }, [])
  const range = (
    key: 'sensitivity' | 'fov' | 'effects' | 'volume',
    label: string,
    min: number,
    max: number,
    step: number,
    display: string,
  ) => (
    <label className="range-row">
      <span>
        {label}
        <output>{display}</output>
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
  return (
    <dialog
      ref={panel}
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
      {range(
        'sensitivity',
        'Sensibilidade do mouse',
        0.2,
        3,
        0.05,
        p.sensitivity.toFixed(2) + '×',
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
      {range('volume', 'Volume', 0, 1, 0.05, Math.round(p.volume * 100) + '%')}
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
      <button className="primary dialog-done" onClick={close}>
        Concluir
        <Icon name="arrow" />
      </button>
    </dialog>
  )
}
