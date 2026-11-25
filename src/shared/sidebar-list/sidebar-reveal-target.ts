import type { ExecutionHostId } from '../execution-host/execution-host'

export type SidebarRevealNoneReason = 'no-workspace' | 'full-page-view' | 'archived'

export type SidebarRevealTarget =
  | { section: 'projects'; worktreeId: string; executionHostId: ExecutionHostId | null }
  | { section: 'none'; reason: SidebarRevealNoneReason }

export type SidebarRevealTargetInputs = {
  activeView: string
  activeWorkspaceId: string | null
  activeHostId: ExecutionHostId | null
  activeIsArchived: boolean
}

export function resolveSidebarRevealTarget(input: SidebarRevealTargetInputs): SidebarRevealTarget {
  if (input.activeView !== 'terminal') {
    return { section: 'none', reason: 'full-page-view' }
  }
  if (!input.activeWorkspaceId) {
    return { section: 'none', reason: 'no-workspace' }
  }
  if (input.activeIsArchived) {
    return { section: 'none', reason: 'archived' }
  }
  return {
    section: 'projects',
    worktreeId: input.activeWorkspaceId,
    executionHostId: input.activeHostId
  }
}

export function sidebarRevealTargetKey(target: SidebarRevealTarget): string {
  return target.section === 'projects'
    ? `projects:${target.executionHostId ?? ''}:${target.worktreeId}`
    : `none:${target.reason}`
}
