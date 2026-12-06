import {
  memo,
  useLayoutEffect,
  useMemo,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'
import type { Snapshot } from '../core/engine/GameSnapshot'
import { controlIds, touchControls } from '../input/touchControls'
import type { MobilePreferences } from '../services/mobilePreferences'
import { resolveTouchLayout } from './touchLayout'

export function useAreaSize(ref: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const area = ref.current!
    const measure = () => {
      const width = area.clientWidth,
        height = area.clientHeight
      setSize((last) =>
        last.width === width && last.height === height
          ? last
          : { width, height },
      )
    }
    const watch = new ResizeObserver(measure)
    watch.observe(area)
    measure()
    return () => watch.disconnect()
  }, [ref])
  return size
}

function shape(x: number, y: number, size: number): CSSProperties {
  return { left: x, top: y, width: size, height: size }
}

export const TouchControls = memo(function TouchControls({
  area,
  visible,
  p,
  dashProgress,
  dashReady,
  jumps,
  grounded,
  aiming,
  reloading,
}: {
  area: RefObject<HTMLDivElement | null>
  visible: boolean
  p: MobilePreferences
  dashProgress: Snapshot['dashProgress']
  dashReady: boolean
  jumps: number
  grounded: boolean
  aiming: boolean
  reloading: boolean
}) {
  const { width, height } = useAreaSize(area)
  const layout = useMemo(
    () => resolveTouchLayout(p, width, height),
    [p, width, height],
  )
  return (
    <div
      ref={area}
      className="touch-area"
      style={{ '--control-opacity': p.opacity } as CSSProperties}
    >
      {visible && width > 0 && height > 0 && (
        <>
          {p.joystick === 'floating' && (
            <div
              className="floating-stick-zone"
              data-touch="floating"
              data-hand={p.handedness}
            />
          )}
          {controlIds.map((id) => {
            const { x, y, size } = layout[id]
            const control = touchControls[id]
            if (id === 'joystick')
              return (
                <div
                  key={id}
                  className="touch-control joystick"
                  data-touch="joystick"
                  data-mode={p.joystick}
                  aria-label={control.label}
                  role="img"
                  style={shape(x, y, size)}
                >
                  <span className="stick-knob" />
                </div>
              )
            return (
              <button
                key={id}
                className="touch-control touch-action"
                type="button"
                data-touch={id}
                aria-label={control.label}
                style={shape(x, y, size)}
                data-ready={id === 'dash' ? dashReady : undefined}
                data-reloading={id === 'reload' ? reloading : undefined}
                aria-pressed={id === 'aim' ? aiming : undefined}
                tabIndex={-1}
              >
                <span>{control.text}</span>
                {id === 'dash' && (
                  <span
                    className="touch-charges"
                    aria-label={`${dashProgress.filter((progress) => progress >= 1).length} cargas prontas`}
                  >
                    {dashProgress.map((progress, index) => (
                      <i
                        key={index}
                        style={
                          {
                            '--charge': Math.round(progress * 100) + '%',
                          } as CSSProperties
                        }
                      />
                    ))}
                  </span>
                )}
                {id === 'jump' && (
                  <i
                    className="air-jump"
                    data-ready={jumps > 0}
                    aria-label={
                      jumps > 0 ? 'Salto aéreo disponível' : 'Salto aéreo usado'
                    }
                  />
                )}
                {id === 'crouch' && <small>{grounded ? 'SOLO' : 'SLAM'}</small>}
              </button>
            )
          })}
        </>
      )}
    </div>
  )
})
