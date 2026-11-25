import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { WorkspaceAttachmentMutation } from '../../../../../../shared/workspace-attachments/workspace-attachment-mutation'
import { translate } from '@/i18n/i18n'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { normalizeGitRemoteUrl } from '../../../../../../shared/git/remotes/git-remote-identity'
import type { WorkspaceAttachment, Worktree } from '../../../../../../shared/worktree/types'
import type { WorktreeMeta } from '../../../../../../shared/worktree/meta-types'
import {
  getWorkspaceAttachments,
  workspaceAttachmentReferenceLabel
} from '../../../../../../shared/workspace-attachments/workspace-attachments'
import {
  getWorkspaceAttachmentKey,
  getWorkspaceAttachmentUrlScope
} from '../../../../../../shared/workspace-attachments/workspace-attachment-normalization'
import { parseGitHubIssueOrPRLink } from '../../../../../../shared/github/repositories/links'
import { parseLinearIssueInput } from '../../../../../../shared/linear/links'
import { isWorkItemLinkQueryTooLarge } from '../../../../../../shared/new-workspace/work-item-link-query-bounds'

export const ATTACHMENT_INPUT_KINDS = [
  { value: 'github-pr', label: () => translate('workspace.links.kind.github_pr', 'GitHub PR') },
  {
    value: 'github-issue',
    label: () => translate('workspace.links.kind.github_issue', 'GitHub issue')
  },
  {
    value: 'linear-issue',
    label: () => translate('workspace.links.kind.linear_task', 'Linear task')
  }
] as const
export type AttachmentInputKind = (typeof ATTACHMENT_INPUT_KINDS)[number]['value']

export function isAttachmentInputKind(value: string): value is AttachmentInputKind {
  return ATTACHMENT_INPUT_KINDS.some((kind) => kind.value === value)
}

export function workspaceAttachmentProviderLabel(item: WorkspaceAttachment): string {
  const labels = {
    github: 'GitHub',
    gitlab: 'GitLab',
    linear: 'Linear',
    jira: 'Jira',
    bitbucket: 'Bitbucket',
    'azure-devops': 'Azure DevOps',
    gitea: 'Gitea'
  }
  return labels[item.provider]
}

export function workspaceAttachmentLabel(item: WorkspaceAttachment): string {
  return workspaceAttachmentReferenceLabel(item, {
    mr: (number) => translate('workspace.links.mrReference', 'MR !{{number}}', { number }),
    pr: (number) => translate('workspace.links.prReference', 'PR #{{number}}', { number }),
    issue: (number) => translate('workspace.links.issueReference', 'Issue #{{number}}', { number })
  })
}

export function parseWorkspaceAttachmentInput(
  input: string,
  kind: AttachmentInputKind
): WorkspaceAttachment | null {
  const value = input.trim()
  if (!value || isWorkItemLinkQueryTooLarge(value)) {
    return null
  }
  const github = parseGitHubIssueOrPRLink(value)
  const linear = parseLinearIssueInput(value)
  if (/^https?:\/\//i.test(value)) {
    if (github) {
      return { provider: 'github', type: github.type, number: github.number, url: value }
    }
    if (linear) {
      return {
        provider: 'linear',
        type: 'issue',
        number: 0,
        identifier: linear.identifier,
        linearIdentifier: linear.identifier,
        url: value,
        linearOrganizationUrlKey: linear.organizationUrlKey
      }
    }
    return null
  }
  if (kind === 'linear-issue') {
    return linear
      ? {
          provider: 'linear',
          type: 'issue',
          number: 0,
          identifier: linear.identifier,
          linearIdentifier: linear.identifier
        }
      : null
  }
  const number = Number(value.replace(/^[#!]/, ''))
  if (!/^[#!]?\d+$/.test(value) || !Number.isSafeInteger(number) || number <= 0) {
    return null
  }
  return { provider: 'github', type: kind === 'github-pr' ? 'pr' : 'issue', number }
}

export function buildWorkspaceAttachmentEdits({
  initial,
  draft
}: {
  initial: readonly WorkspaceAttachment[]
  draft: readonly WorkspaceAttachment[]
}): Partial<WorktreeMeta> & WorkspaceAttachmentMutation {
  return JSON.stringify(initial) === JSON.stringify(draft)
    ? {}
    : { linkedItemsBase: [...initial], linkedItems: [...draft] }
}

export function getActiveWorkspaceReviewKey(worktree: Worktree | undefined): string | null {
  if (!worktree) {
    return null
  }
  const active = getWorkspaceAttachments(worktree).find(
    (item) => item.provider === 'github' && item.type === 'pr' && worktree.linkedPR === item.number
  )
  return active ? getWorkspaceAttachmentKey(active) : null
}

export function isSupportedWorkspaceAttachment(item: WorkspaceAttachment): boolean {
  return item.provider === 'github' || item.provider === 'linear'
}

export function canUseWorkspaceReviewForChecks(
  item: WorkspaceAttachment,
  repo: Repo | undefined,
  knownProvider?: HostedReviewProvider
): boolean {
  if (item.provider !== 'github' || item.type !== 'pr') {
    return false
  }
  const host = repo?.gitRemoteIdentity?.canonicalKey.split('/')[0].toLowerCase()
  const provider = knownProvider ?? (host === 'github.com' ? 'github' : undefined)
  if (provider && item.provider !== provider) {
    return false
  }
  return (
    (!item.url ? provider === item.provider : true) && isWorkspaceRepositoryAttachment(item, repo)
  )
}

export function isWorkspaceRepositoryAttachment(
  item: WorkspaceAttachment,
  repo: Repo | undefined
): boolean {
  if (!item.url) {
    return true
  }
  const remoteKey = repo?.gitRemoteIdentity?.canonicalKey
  if (!remoteKey) {
    return false
  }
  try {
    return normalizeGitRemoteUrl(getWorkspaceAttachmentUrlScope(item)) === remoteKey
  } catch {
    return false
  }
}
