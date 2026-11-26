import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import {
  buildGitHubWorkspaceSource,
  type WorkspaceSourceLinkedItem
} from '../../../../../shared/new-workspace/workspace-source'
import { parseGitHubIssueOrPRLink } from '../../../../../shared/github/repositories/links'
import type { RowEntry } from '../name-field/smart-workspace-name-field-model'

export type WorkItemSourceContexts = Record<'github', TaskSourceContext | null>
export function resolveWorkItemSourceRow(
  row: RowEntry,
  contexts: WorkItemSourceContexts
):
  | (WorkspaceSourceLinkedItem & { identifier?: string; taskSourceContext?: TaskSourceContext })
  | null {
  if (row.kind === 'github') {
    const { type, number, title, url, repoId } = row.item
    const source = buildGitHubWorkspaceSource(row.item)
    const context = contexts[row.kind]
    const github = parseGitHubIssueOrPRLink(url)
    const identity = github
      ? { provider: 'github' as const, ...github.slug }
      : context?.providerIdentity
    return {
      provider: source.provider,
      type,
      number,
      title,
      url,
      repoId,
      taskSourceContext: context ? { ...context, providerIdentity: identity } : undefined
    }
  }
  return null
}
