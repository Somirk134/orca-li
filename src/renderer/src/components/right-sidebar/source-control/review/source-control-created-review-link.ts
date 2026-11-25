import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
type WorktreeReviewLink = Partial<{
  linkedPR: number
}>
type HostedReviewLookupLink = Partial<{
  linkedGitHubPR: number
}>
export type CreatedHostedReviewLink = {
  worktree: WorktreeReviewLink
  lookup: HostedReviewLookupLink
}
export function resolveCreatedHostedReviewLink(
  provider: HostedReviewProvider,
  number: number
): CreatedHostedReviewLink {
  switch (provider) {
    case 'github':
      return { worktree: { linkedPR: number }, lookup: { linkedGitHubPR: number } }
    default:
      return { worktree: {}, lookup: {} }
  }
}
