import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import type { WorkspaceSource as WorkspaceCreateSource } from '../../../../../shared/workspace/creation/workspace-source'
import type { LaunchSource } from '../../../../../shared/agent-launch/launch-source'

export type StartFixChecksAgentArgs = {
  repoId: string
  basePrompt: string
  item?: GitHubWorkItem
  worktreeId?: string | null
  groupId?: string | null
  launchSource: LaunchSource
  creationSource?: WorkspaceCreateSource
  openModalFallback?: () => void
  onSetupRequired?: () => void
}
