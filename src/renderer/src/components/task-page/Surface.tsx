import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import { TaskPageFrame } from './Frame'
import { TaskPageGitHubIssueDialog } from './github/issue-creation/IssueDialog'
import { TaskPageLinearProjectDialog } from './linear/creation/ProjectDialog'
import { TaskPageLinearIssueDialog } from './linear/creation/IssueDialog'

import { TaskPageLinearConnectDialog } from './linear/ConnectDialog'

export function TaskPageSurface({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element {
  return (
    <div className="relative flex h-full min-h-0 flex-1 overflow-hidden bg-background text-foreground">
      <TaskPageFrame model={model} />

      <TaskPageGitHubIssueDialog model={model} />

      <TaskPageLinearProjectDialog model={model} />

      <TaskPageLinearIssueDialog model={model} />

      <TaskPageLinearConnectDialog model={model} />
    </div>
  )
}
