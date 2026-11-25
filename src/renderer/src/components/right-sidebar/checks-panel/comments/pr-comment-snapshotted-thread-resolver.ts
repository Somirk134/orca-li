import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { PendingPRCommentAiAckGithubResolveTarget } from './pr-comments-ai-launch-ack'
export type SnapshottedThreadResolveOutcome = {
  ok: boolean
  error?: string
}
export type SnapshottedThreadResolverDeps = {
  provider: HostedReviewInfo['provider']
  githubResolveTarget?: PendingPRCommentAiAckGithubResolveTarget
  resolveReviewThread: (
    repoPath: string,
    prNumber: number,
    threadId: string,
    resolve: boolean,
    options: {
      repoId: string
      repoOwnerExecutionHostId?: string
      prRepo?: PendingPRCommentAiAckGithubResolveTarget['prRepo']
    }
  ) => Promise<boolean>
  /** False once the panel moved to another review: host calls continue, UI writes stop. */
  isPanelStillOnLaunchReview: () => boolean
  onResolvedOptimistically: (threadId: string) => void
  onResolveFailed: (args: { threadId: string; error?: string }) => void
}
/** Use the snapshotted launch review for host resolves even if the panel switches before prompt delivery. */
export function buildSnapshottedThreadResolver(
  deps: SnapshottedThreadResolverDeps
): (threadId: string) => Promise<boolean> {
  return async (threadId: string): Promise<boolean> => {
    const outcome = await resolveOnHost(deps, threadId)
    if (!outcome.ok) {
      deps.onResolveFailed({ threadId, error: outcome.error })
      return false
    }
    // Gate optimistic rows to the launch review; guarded refresh reconciles whichever panel is showing.
    if (deps.isPanelStillOnLaunchReview()) {
      deps.onResolvedOptimistically(threadId)
    }
    return true
  }
}
async function resolveOnHost(
  deps: SnapshottedThreadResolverDeps,
  threadId: string
): Promise<SnapshottedThreadResolveOutcome> {
  try {
    if (deps.provider !== 'github' || !deps.githubResolveTarget) {
      return { ok: false }
    }
    const target = deps.githubResolveTarget
    const ok = await deps.resolveReviewThread(target.repoPath, target.prNumber, threadId, true, {
      repoId: target.repoId,
      repoOwnerExecutionHostId: target.ownerHostId,
      prRepo: target.prRepo
    })
    return { ok }
  } catch (err) {
    // A rejected host call must not abort the bulk acknowledgement pool.
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
