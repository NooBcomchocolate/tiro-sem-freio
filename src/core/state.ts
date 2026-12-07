export type GameState =
  | 'INITIALIZING'
  | 'MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'DRAFT'
  | 'GAME_OVER'
  | 'ERROR'
const transitions: Record<GameState, readonly GameState[]> = {
  INITIALIZING: ['MENU', 'ERROR'],
  MENU: ['PLAYING', 'ERROR'],
  PLAYING: ['DRAFT', 'GAME_OVER', 'PAUSED', 'MENU', 'ERROR'],
  PAUSED: ['PLAYING', 'MENU', 'ERROR'],
  DRAFT: ['PLAYING', 'MENU', 'ERROR'],
  GAME_OVER: ['PLAYING', 'MENU', 'ERROR'],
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
