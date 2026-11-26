import type { AppState } from '../types'

export type DrawnWorktreeCardStyleState = Pick<AppState, 'settings'>

export function selectDrawsNewWorktreeCards(state: DrawnWorktreeCardStyleState): boolean {
  return state.settings?.experimentalNewWorktreeCardStyle === true
}
