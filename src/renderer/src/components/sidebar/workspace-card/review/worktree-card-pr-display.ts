import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { PRInfo } from '../../../../../../shared/github/pull-requests/pull-request-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { isGitHubPRSuppressed } from '../../../../../../shared/worktree/hosted-review/github-pr-suppression'

export function isCachedMergedBranchPRCurrentForWorktree(
  cachedPR: PRInfo | HostedReviewInfo | null | undefined,
  worktree: Pick<Worktree, 'head'>
): boolean {
  return (
    cachedPR?.state === 'merged' &&
    typeof cachedPR.headSha === 'string' &&
    cachedPR.headSha.length > 0 &&
    typeof worktree.head === 'string' &&
    worktree.head.length > 0 &&
    // A merged PR still belongs to a worktree behind web/update-branch commits; match main’s containment rule.
    (cachedPR.headSha === worktree.head || cachedPR.confirmedContainedHeadOid === worktree.head)
  )
}

export type WorktreeCardPrDisplay =
  | HostedReviewInfo
  | {
      provider: 'github'
      number: number
      title: string
      state?: HostedReviewInfo['state']
      url?: string
      status?: HostedReviewInfo['status']
      checksSummary?: HostedReviewInfo['checksSummary']
    }

type WorktreeCardPrDisplayOptions = {
  reviewHintKey?: string
  /** GitHub PR number proven by a branch-scoped lookup. */
  branchLookupGitHubPRNumber?: number | null
  suppressedGitHubPR?: number | null
}

function makeLinkedReviewFallback(
  number: number,
  review: HostedReviewInfo | null | undefined,
  t: Translate = translate
): WorktreeCardPrDisplay {
  const unavailable = t(
    'auto.components.sidebar.worktreeCardPrDisplay.prDetailsUnavailable',
    'PR details unavailable'
  )
  const loading = t('auto.components.sidebar.worktreeCardPrDisplay.loadingPr', 'Loading PR...')
  return {
    provider: 'github',
    number,
    // Persisted review links must remain visible while provider details warm up.
    title: review === null ? unavailable : loading
  }
}

export function getWorktreeCardPrDisplay(
  review: HostedReviewInfo | null | undefined,
  linkedPR: number | null,
  options: WorktreeCardPrDisplayOptions = {},
  t?: Translate
): WorktreeCardPrDisplay | null {
  if (review && review.provider !== 'github') {
    return null
  }
  if (
    review?.provider === 'github' &&
    isGitHubPRSuppressed(
      { linkedPR, suppressedGitHubPR: options.suppressedGitHubPR ?? null },
      review.number
    )
  ) {
    return null
  }
  if (review) {
    if (linkedPR === null) {
      // Why: GitHub refreshes retain a linked-style request hint; trust only the separately recorded branch-lookup provenance.
      if (
        review.provider === 'github' &&
        options.branchLookupGitHubPRNumber != null &&
        options.branchLookupGitHubPRNumber === review.number
      ) {
        return review
      }
      // Linked lookups can outlive their requesting metadata; only neutral branch results are safe when unlinked.
      return options.reviewHintKey === '' ? review : null
    }
    if (review.number === linkedPR) {
      return review
    }
    return makeLinkedReviewFallback(linkedPR, undefined, t)
  }

  if (linkedPR !== null) {
    return makeLinkedReviewFallback(linkedPR, review, t)
  }

  return null
}
