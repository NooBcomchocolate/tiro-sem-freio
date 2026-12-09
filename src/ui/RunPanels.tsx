import { useState } from 'react'
import type { Snapshot } from '../core/engine/GameSnapshot'
import type { Choice } from '../roguelike/Build'
import { draftTuning } from '../roguelike/catalog'
import './run.css'
type Run = NonNullable<Snapshot['run']>
const supplies = {
  heal: {
    name: 'Primeiros socorros',
    description: 'Recupera ' + draftTuning.recovery + ' HP.',
  },
  refill: { name: 'Carregador extra', description: 'Enche o carregador.' },
  dash: {
    name: 'Reserva cinética',
    description: 'Restaura todas as cargas de Dash.',
  },
}
export function BuildList({ run }: { run: Run }) {
  return (
    <div className="run-build">
      {run.build.length ? (
        <ul>
          {run.build.map(({ id, level }) => (
            <li key={id}>
              {run.cardInfo[id].name} <b>Nv. {level}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhuma melhoria adquirida.</p>
      )}
      <small>Seed · {run.seed}</small>
    </div>
  )
}
export function RunHud({ run, pulse }: { run: Run; pulse: number }) {
  return (
    <>
      <div className="run-hud" aria-label="Sobrevivência">
        <div>
          <strong>
            {Math.ceil(run.hp)} / {run.max} HP
          </strong>
          <span>
            Onda {run.wave} · {run.remaining} restantes
          </span>
        </div>
        <progress aria-label="Vida" max={run.max} value={run.hp} />
        {run.boss && (
          <div className="boss-status">
            <label>
              {run.bossName.toUpperCase()}{' '}
              <progress
                aria-label="Vida do boss"
                value={run.boss.hp}
                max={run.boss.max}
              />
            </label>
            {run.boss.objective && (
              <span aria-label="Objetivo do chefe">
                {run.boss.objective.state === 'exposed'
                  ? 'Núcleo exposto · ' +
                    run.boss.objective.time.toFixed(1) +
                    ' s'
                  : run.boss.objective.state === 'restoring'
                    ? 'Restaurando blindagem'
                    : run.boss.objective.label +
                      ' · ' +
                      run.boss.objective.count +
                      '/' +
                      run.boss.objective.total}
              </span>
            )}
          </div>
        )}
      </div>
      {run.hurt && pulse > 0 && (
        <div className="hurt-vignette" style={{ opacity: pulse }} />
      )}
      {(run.label || run.phase === 'preparation') && (
        <div className="run-notice">
          {run.phase === 'preparation'
            ? 'Onda ' + run.wave + ' · ' + (run.event || 'Prepare-se')
            : run.label}
        </div>
      )}
    </>
  )
}
export function Draft({
  run,
  choose,
  disabled,
}: {
  run: Run
  choose: (id: Choice, e: React.MouseEvent) => void
  disabled: boolean
}) {
  const [selected, setSelected] = useState<Choice | null>(null)
  return (
    <section
      className="run-panel draft-panel"
      aria-label="Seleção de cartas"
      onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => {
        if (e.button === 2) e.preventDefault()
      }}
    >
      <div className="run-sheet">
        <small>
          ONDA {run.wave} CONCLUÍDA
          {run.special ? ' · RECOMPENSA DO ' + run.bossName.toUpperCase() : ''}
          {run.healed > 0 ? ' · +' + Math.round(run.healed) + ' HP' : ''}
        </small>
        <h2>Escolha sua melhoria</h2>
        <div className="draft-grid">
          {run.choices.map((id) => {
            const def =
              id === 'heal' || id === 'refill' || id === 'dash'
                ? {
                    ...supplies[id],
                    rarity: 'Suprimento',
                    category: 'Recuperação',
                  }
                : run.cardInfo[id]
            const level = run.build.find((e) => e.id === id)?.level ?? 0
            return (
              <button
                key={id}
                className="draft-card"
                data-rarity={def.rarity}
                aria-pressed={selected === id}
                onClick={() => setSelected(id)}
              >
                <small>
                  {def.rarity} · {def.category}
                </small>
                <strong>{def.name}</strong>
                <span>{def.description}</span>
                <b>
                  {def.rarity === 'Suprimento'
                    ? 'Uso imediato'
                    : 'Nível ' + level + ' → ' + (level + 1)}
                </b>
              </button>
            )
          })}
        </div>
        <button
          className="primary run-action"
          disabled={!selected || disabled}
          onClick={(e) => selected && choose(selected, e)}
        >
          Confirmar melhoria
        </button>
      </div>
    </section>
  )
}
export function Results({
  run,
  restart,
  menu,
  disabled,
}: {
  run: Run
  restart: (e: React.MouseEvent) => void
  menu: () => void
  disabled: boolean
}) {
  const secs = Math.floor(run.elapsed)
  return (
    <section className="run-panel" aria-label="Resultado da partida">
      <div className="run-sheet">
        <small>{run.arenaName.toUpperCase()} · SOBREVIVÊNCIA</small>
        <h2>Fim da partida</h2>
        {run.endReason && <p>{run.endReason}</p>}
        <div className="run-stats">
          <span>
            Onda <b>{run.wave}</b>
          </span>
          <span>
            Eliminações <b>{run.kills}</b>
          </span>
          <span>
            Duração{' '}
            <b>
              {Math.floor(secs / 60)}m {secs % 60}s
            </b>
          </span>
        </div>
        <h3>Build final</h3>
        <BuildList run={run} />
        <button
          className="primary run-action"
          onClick={restart}
          disabled={disabled}
        >
          Reiniciar
        </button>
        <button className="secondary run-action" onClick={menu}>
          Menu principal
        </button>
      </div>
    </section>
  )
}
