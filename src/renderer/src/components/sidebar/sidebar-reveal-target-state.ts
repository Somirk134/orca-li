import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import {
  getIndexedAllWorktrees,
  getIndexedWorktreeMap
} from '@/store/slices/worktrees/listing/worktree-catalog-index'
import { getKnownSidebarWorktreeById } from './worktree-list/navigation/folder-reveal'
import { getActiveSidebarWorkspaceId } from '../../../../shared/workspace/identity/workspace-scope'
import {
  resolveSidebarRevealTarget,
  type SidebarRevealNoneReason,
  type SidebarRevealTarget
} from '../../../../shared/sidebar-list/sidebar-reveal-target'

function targetFrom(state: AppState): SidebarRevealTarget {
  const workspaceId = getActiveSidebarWorkspaceId(state.activeWorkspaceKey, state.activeWorktreeId)
  const worktreesByRepo = selectWorktreesByRepo(state)
  const archived = workspaceId
    ? getKnownSidebarWorktreeById(
        workspaceId,
        getIndexedWorktreeMap(worktreesByRepo),
        selectFolderWorkspaces(state) ?? [],
        getIndexedAllWorktrees(worktreesByRepo),
        state.activeWorkspaceExecutionHostId
      )?.isArchived === true
    : false
  return resolveSidebarRevealTarget({
    activeView: state.activeView,
    activeWorkspaceId: workspaceId,
    activeHostId: state.activeWorkspaceExecutionHostId ?? null,
    activeIsArchived: archived
  })
}

export function readSidebarRevealTarget(): SidebarRevealTarget {
  return targetFrom(useAppStore.getState())
}

export function useSidebarRevealUnavailableReason(): SidebarRevealNoneReason | null {
  return useAppStore((state) => {
    const target = targetFrom(state)
    return target.section === 'none' ? target.reason : null
  })
}
