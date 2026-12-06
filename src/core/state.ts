export type GameState = 'INITIALIZING' | 'MENU' | 'PLAYING' | 'PAUSED' | 'ERROR'
const transitions: Record<GameState, readonly GameState[]> = {
  INITIALIZING: ['MENU', 'ERROR'],
  MENU: ['PLAYING', 'ERROR'],
  PLAYING: ['PAUSED', 'MENU', 'ERROR'],
  PAUSED: ['PLAYING', 'MENU', 'ERROR'],
  ERROR: ['INITIALIZING'],
}
export class GameStateMachine {
  current: GameState = 'INITIALIZING'
  transition(to: GameState) {
    if (!transitions[this.current].includes(to)) return false
    this.current = to
    return true
  }
}
