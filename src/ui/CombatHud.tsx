import type { CombatSnapshot } from '../core/engine/GameSnapshot'
import type { ReloadResult } from '../combat/reload/ActiveReload'

const reloadLabels: Record<ReloadResult, string> = {
  normal: 'Recarregada',
  perfect: 'Recarga perfeita',
  good: 'Recarga boa',
  failed: 'Recarga falha',
}

export function CombatHud({
  combat,
  mobile,
}: {
  combat: CombatSnapshot
  mobile: boolean
}) {
  const { weapon, kinetic, feedback } = combat
  const { reload, aimBlend, bonus, ammo, capacity } = weapon
  const reloadResult = reload?.result ?? feedback.reload
  return (
    <>
      <div
        className="scope-mask"
        data-ads={weapon.ads}
        style={{ opacity: aimBlend }}
        aria-hidden="true"
      >
        <div className="scope-lens">
          <i />
          <b />
        </div>
      </div>
      <div
        className={'reticle' + (feedback.noScope ? ' no-scope' : '')}
        style={{ opacity: 1 - aimBlend }}
        aria-hidden="true"
      >
        <i />
        <i />
        <i />
        <i />
      </div>
      {feedback.marker && (
        <div className={'hit-confirm ' + feedback.marker} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {feedback.pulse && (
        <div
          className={'combat-pulse ' + feedback.pulse}
          style={{ opacity: feedback.pulseOpacity }}
        />
      )}
      {feedback.numbers.map(({ id, x, y, damage, opacity, critical }) => (
        <span
          key={id}
          className={'damage-number' + (critical ? ' critical' : '')}
          style={{ left: x + '%', top: y + '%', opacity }}
        >
          {damage}
        </span>
      ))}
      {feedback.tricks.length > 0 && (
        <div className="trickshot">{feedback.tricks.join(' · ')}</div>
      )}
      {(reload || reloadResult) && (
        <div className={'active-reload ' + (reloadResult ?? '')}>
          <div className="reload-caption">
            <kbd>{mobile ? 'Recarga' : 'R'}</kbd>
            <span>
              {reloadResult ? reloadLabels[reloadResult] : 'Recarga ativa'}
            </span>
          </div>
          {reload && (
            <div
              className="reload-track"
              role="progressbar"
              aria-label="Recarga ativa"
              aria-valuenow={Math.round(reload.timeline * 100)}
            >
              <i
                className="reload-good"
                style={{
                  left: reload.good[0] * reload.nominalShare * 100 + '%',
                  width:
                    (reload.good[1] - reload.good[0]) *
                      reload.nominalShare *
                      100 +
                    '%',
                }}
              />
              <i
                className="reload-perfect"
                style={{
                  left: reload.perfect[0] * reload.nominalShare * 100 + '%',
                  width:
                    (reload.perfect[1] - reload.perfect[0]) *
                      reload.nominalShare *
                      100 +
                    '%',
                }}
              />
              {reload.nominalShare < 1 && (
                <i
                  className="reload-penalty"
                  style={{ left: reload.nominalShare * 100 + '%' }}
                />
              )}
              <i
                className="reload-playhead"
                style={{ left: reload.timeline * 100 + '%' }}
              />
            </div>
          )}
        </div>
      )}
      <div className="weapon-hud">
        {(bonus > 1 || kinetic >= 0.01) && (
          <div className="damage-bonuses">
            {bonus > 1 && (
              <span className="perfect-bonus">
                Próximo tiro +{Math.round((bonus - 1) * 100)}%
              </span>
            )}
            {kinetic >= 0.01 && (
              <span>Cinético +{Math.round(kinetic * 100)}%</span>
            )}
          </div>
        )}
        <div className="ammo-line">
          <strong aria-label="Munição atual">{ammo}</strong>
          <span> / {capacity}</span>
          <span aria-label="Reserva infinita">∞</span>
        </div>
        <div className="magazine-bars" aria-hidden="true">
          {Array.from({ length: capacity }, (_, i) => (
            <i key={i} className={i < ammo ? 'loaded' : ''} />
          ))}
        </div>
      </div>
    </>
  )
}
