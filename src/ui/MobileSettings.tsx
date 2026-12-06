import { useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { GameEngine } from '../core/engine/GameEngine'
import {
  controlIds,
  touchControls,
  type ControlId,
} from '../input/touchControls'
import {
  mobileDefaults,
  type MobilePreferences,
  type TouchLayout,
} from '../services/mobilePreferences'
import { useAreaSize } from './TouchControls'
import { placeControl, resolveTouchLayout } from './touchLayout'

type Patch = (p: Partial<MobilePreferences>) => void

export function LayoutEditor({
  area,
  p,
  update,
}: {
  area: RefObject<HTMLDivElement | null>
  p: MobilePreferences
  update: Patch
}) {
  const size = useAreaSize(area)
  const width = Math.max(size.width, size.height, 300)
  const height = Math.max(Math.min(size.width, size.height), 140)
  const [selected, select] = useState<ControlId>('joystick')
  const [draft, setDraft] = useState<TouchLayout>()
  const preview = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    id: ControlId
    pointer: number
    x: number
    y: number
    layout: TouchLayout
  } | null>(null)
  const layout = resolveTouchLayout(
    { ...p, layout: draft ?? p.layout },
    width,
    height,
  )

  function start(e: PointerEvent<HTMLButtonElement>, id: ControlId) {
    if (drag.current || e.button !== 0) return
    select(id)
    const box = e.currentTarget.getBoundingClientRect()
    drag.current = {
      id,
      pointer: e.pointerId,
      x: e.clientX - (box.left + box.width / 2),
      y: e.clientY - (box.top + box.height / 2),
      layout: p.layout,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.pointer !== e.pointerId) return
    const rect = preview.current!.getBoundingClientRect()
    const x = (e.clientX - rect.left - active.x) / rect.width
    const y = (e.clientY - rect.top - active.y) / rect.height
    active.layout = placeControl(
      p,
      active.id,
      {
        ...p.layout[active.id],
        x: p.handedness === 'left' ? 1 - x : x,
        y,
      },
      width,
      height,
    )
    setDraft(active.layout)
  }
  function end(e: PointerEvent<HTMLButtonElement>, save: boolean) {
    const active = drag.current
    if (!active || active.pointer !== e.pointerId) return
    drag.current = null
    setDraft(undefined)
    if (save && active.layout !== p.layout) update({ layout: active.layout })
  }
  return (
    <section className="layout-editor" aria-label="Editor de layout">
      <p>
        Arraste um controle na prévia. Selecione-o para ajustar seu tamanho.
      </p>
      <div
        className="layout-preview"
        ref={preview}
        style={{
          aspectRatio: width / height,
          width: `min(100%, ${(55 * width) / height}dvh)`,
        }}
      >
        <span className="layout-hud">PÁTIO SOLAR · 0,0 m/s</span>
        <span className="layout-pause" aria-hidden="true">
          Ⅱ
        </span>
        <span className="reticle" />
        {controlIds.map((id) => {
          const b = layout[id]
          return (
            <button
              key={id}
              type="button"
              className="layout-piece"
              aria-label={touchControls[id].label}
              aria-pressed={selected === id}
              style={{
                left: `${(b.x / width) * 100}%`,
                top: `${(b.y / height) * 100}%`,
                width: `${(b.size / width) * 100}%`,
                height: `${(b.size / height) * 100}%`,
              }}
              onClick={() => select(id)}
              onPointerDown={(e) => start(e, id)}
              onPointerMove={move}
              onPointerUp={(e) => end(e, true)}
              onPointerCancel={(e) => end(e, false)}
              onLostPointerCapture={(e) => end(e, false)}
              onKeyDown={(e) => {
                const x =
                  Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
                const y =
                  Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
                if (!x && !y) return
                e.preventDefault()
                const horizontal = (b.x + x * 10) / width
                update({
                  layout: placeControl(
                    p,
                    id,
                    {
                      x: p.handedness === 'left' ? 1 - horizontal : horizontal,
                      y: (b.y + y * 10) / height,
                      scale: p.layout[id].scale,
                    },
                    width,
                    height,
                  ),
                })
              }}
            >
              {touchControls[id].text}
            </button>
          )
        })}
      </div>
      <label className="range-row">
        <span>
          Tamanho individual{' '}
          <span className="range-value" aria-hidden="true">
            {Math.round(p.layout[selected].scale * 100)}%
          </span>
        </span>
        <input
          type="range"
          min="0.75"
          max="1.5"
          step="0.05"
          value={p.layout[selected].scale}
          onChange={(e) =>
            update({
              layout: placeControl(
                p,
                selected,
                { ...p.layout[selected], scale: e.target.valueAsNumber },
                width,
                height,
              ),
            })
          }
        />
      </label>
      <button
        type="button"
        className="secondary mobile-option"
        onClick={() => update({ layout: mobileDefaults.layout })}
      >
        Restaurar layout padrão
      </button>
    </section>
  )
}

export function MobileSettings({
  engine,
  p,
  area,
  edit,
}: {
  engine: GameEngine
  p: MobilePreferences
  area: RefObject<HTMLDivElement | null>
  edit: boolean
}) {
  const update = (patch: Partial<MobilePreferences>) =>
    engine.mobilePreferences(patch)
  if (edit) return <LayoutEditor p={p} area={area} update={update} />
  function range(
    field:
      | 'horizontal'
      | 'vertical'
      | 'opacity'
      | 'buttonSize'
      | 'deadzone'
      | 'maxDpr',
    label: string,
    min: number,
    max: number,
    step: number,
    display: string,
  ) {
    return (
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
          value={p[field]}
          onChange={(e) => update({ [field]: e.target.valueAsNumber })}
        />
      </label>
    )
  }
  return (
    <div className="touch-options">
      {range(
        'horizontal',
        'Sensibilidade horizontal',
        0.2,
        3,
        0.05,
        p.horizontal.toFixed(2) + '×',
      )}
      {range(
        'vertical',
        'Sensibilidade vertical',
        0.2,
        3,
        0.05,
        p.vertical.toFixed(2) + '×',
      )}
      {range(
        'opacity',
        'Opacidade dos controles',
        0.25,
        1,
        0.01,
        Math.round(p.opacity * 100) + '%',
      )}
      {range(
        'buttonSize',
        'Tamanho dos botões',
        44,
        72,
        1,
        p.buttonSize + ' px',
      )}
      {range(
        'deadzone',
        'Zona morta do joystick',
        0,
        0.35,
        0.01,
        Math.round(p.deadzone * 100) + '%',
      )}
      <label className="select-row">
        Joystick
        <select
          value={p.joystick}
          onChange={(e) =>
            update({
              joystick: e.target.value === 'floating' ? 'floating' : 'fixed',
            })
          }
        >
          <option value="fixed">Fixo</option>
          <option value="floating">Flutuante</option>
        </select>
      </label>
      <label className="select-row">
        Mão dominante
        <select
          value={p.handedness}
          onChange={(e) =>
            update({ handedness: e.target.value === 'left' ? 'left' : 'right' })
          }
        >
          <option value="right">Destro</option>
          <option value="left">Canhoto</option>
        </select>
      </label>
      {typeof navigator.vibrate === 'function' && (
        <label className="select-row">
          Vibração
          <input
            type="checkbox"
            checked={p.haptics}
            onChange={(e) => update({ haptics: e.target.checked })}
          />
        </label>
      )}
      <label className="select-row">
        Qualidade gráfica mobile
        <select
          value={p.quality}
          onChange={(e) =>
            update({ quality: e.target.value as MobilePreferences['quality'] })
          }
        >
          <option>Auto</option>
          <option>Baixo</option>
          <option>Equilibrado</option>
          <option>Alto</option>
        </select>
      </label>
      {range(
        'maxDpr',
        'Limite de densidade de pixels',
        0.75,
        2,
        0.05,
        p.maxDpr.toFixed(2) + '×',
      )}
    </div>
  )
}
