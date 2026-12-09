import { RunHud } from './RunPanels'
import { CombatHud } from './CombatHud'
import type { Snapshot } from '../core/engine/GameSnapshot'
import { Icon } from './Icons'
export function Hud({ s, pause }: { s: Snapshot; pause: () => void }) {
  const d = s.debug
  return (
    <div className="hud">
      <div className="hud-location">
        <Icon name="pin" size={17} /> {s.arenaName.toUpperCase()}
      </div>
      <button
        className="hud-pause icon-btn"
        title="Pausar"
        aria-label="Pausar jogo"
        onClick={pause}
      >
        <Icon name="pause" />
      </button>
      {s.combat && <CombatHud combat={s.combat} mobile={s.mobile} />}
      {s.run && <RunHud run={s.run} pulse={s.prefs.combatPulse} />}
      <div className="ability">{s.ability}</div>
      <div className="telemetry">
        <strong>{s.speed.toFixed(1)}</strong>
        <span>m/s</span>
        <i />
        <div>
          <small>DASH</small>
          <div className="charges">
            {Array.from({ length: s.totalCharges }, (_, i) => (
              <b key={i} className={i < s.charges ? 'ready' : ''} />
            ))}
          </div>
        </div>
        <i />
        <div>
          <small>SALTO AÉREO</small>
          <span className={s.jumps ? 'available' : ''}>
            {s.jumps ? 'Disponível' : 'Usado'}
          </span>
        </div>
      </div>
      {d && (
        <aside className="debug">
          <b>TELEMETRIA</b>
          <pre>
            {[
              d.fps + ' FPS   ' + d.frame.toFixed(2) + ' ms',
              'Simulação  ' + d.physics.toFixed(2) + ' ms',
              'Pos.    ' + d.position,
              ...(s.mobile
                ? ['Visão   ' + d.direction, 'Perfil  ' + d.renderProfile]
                : []),
              'Vel.    ' + d.velocity,
              'H / V   ' + s.speed.toFixed(1) + ' / ' + d.vertical.toFixed(1),
              'Solo    ' + (d.grounded ? 'sim' : 'não'),
              'Estado  ' + d.mode,
              'Dash    ' + s.charges + '   CD ' + d.cooldowns,
              'Saltos  ' + s.jumps,
              'Objetos ' + d.objects,
              '[ ]  Base ' + d.base.toFixed(1) + ' m/s',
              '− =  Gravidade ' + d.gravity.toFixed(1) + ' m/s²',
              ...d.combat,
            ].join('\n')}
          </pre>
        </aside>
      )}
    </div>
  )
}
