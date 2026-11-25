// Dev builds track which caller changes the active workspace.
import type { StoreApi } from 'zustand'

type ActiveWorkspaceState = { activeWorktreeId: string | null }

export function logActiveWorkspaceChanges(store: StoreApi<ActiveWorkspaceState>): void {
  store.subscribe((state, previous) => {
    if (state.activeWorktreeId === previous.activeWorktreeId) {
      return
    }
    const caller = (new Error('active workspace changed').stack ?? '')
      .split('\n')
      .slice(2, 12)
      .join('\n')
    console.warn(
      `[active-workspace] ${previous.activeWorktreeId ?? 'none'} -> ${state.activeWorktreeId ?? 'none'}\n${caller}`
    )
  })
}
