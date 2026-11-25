import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import {
  type StateWriteOptions,
  withUnreadStateHint
} from '../loading-store/profile-writing/write-scheduling'

export function folderWorkspaceWriteOptions(
  workspace: FolderWorkspace,
  previous: Pick<FolderWorkspace, 'isUnread' | 'isArchived' | 'folderPath'>
): StateWriteOptions | undefined {
  return previous.folderPath === workspace.folderPath
    ? withUnreadStateHint(undefined, previous, workspace)
    : undefined
}
