import { Icon } from './Icons'
const controls = [
  ['W A S D', 'Mover'],
  ['Mouse', 'Olhar'],
  ['Espaço', 'Saltar'],
  ['Shift', 'Dash'],
  ['Ctrl', 'Slide / Slam'],
  ['Mouse E', 'Disparar'],
  ['Mouse D', 'Mira'],
  ['R', 'Recarregar'],
  ['Esc', 'Pausar'],
]
export function Controls() {
  return (
    <footer className="controls">
      <div className="control-title">
        <Icon name="keys" size={19} /> Controles
      </div>
      <div className="control-list">
        {controls.map(([key, name]) => (
          <div className="control" key={key}>
            <span className="key-group">
              {key === 'W A S D' ? (
                key.split(' ').map((k) => <kbd key={k}>{k}</kbd>)
              ) : key === 'Mouse' ? (
                <Icon name="mouse" size={19} />
              ) : (
                <kbd>{key}</kbd>
              )}
            </span>
            <span>{name}</span>
          </div>
        ))}
      </div>
    </footer>
  )
}
