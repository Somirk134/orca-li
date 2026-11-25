import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import React, { useCallback, useEffect, useRef } from 'react'
import { ENTRY_REFRESH_GRACE_MS, shouldEntryRefresh } from './checks-entry-refresh'
import { refreshHostedReviewCard } from '@/store/slices/hosted-review/hosted-review-card-refresh'
import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'
import type { ChecksPanelReviewState } from '../review-state/use-checks-panel-review-state'
import type { ChecksPanelPollingState } from './use-checks-panel-polling'
import type { ChecksPanelReviewDataState } from '../review-data/use-checks-panel-review-data'
type ChecksPanelEntryRefreshAndTitleActionsInput = Pick<
  ChecksPanelContextState,
  | 'activeReview'
  | 'clearTitleInputFocusTimer'
  | 'fallbackGitHubPRNumber'
  | 'hostedReviewCacheKey'
  | 'isFolder'
  | 'linkedPR'
  | 'pr'
  | 'prCacheKey'
  | 'prNumber'
> &
  Pick<
    ChecksPanelControllerState,
    | 'activeWorktreeId'
    | 'branch'
    | 'enqueueGitHubPRRefresh'
    | 'fetchHostedReviewForBranch'
    | 'fetchPRForBranch'
    | 'isPanelVisible'
    | 'mountedRef'
    | 'pollIntervalRef'
    | 'prevChecksRef'
    | 'repo'
    | 'setEditingTitle'
    | 'setTitleDraft'
    | 'setTitleSaving'
    | 'titleDraft'
    | 'titleInputFocusTimerRef'
    | 'titleInputRef'
  > &
  Pick<ChecksPanelReviewState, 'checksFetchedAt' | 'commentsFetchedAt' | 'prFetchedAt'> &
  Pick<ChecksPanelPollingState, 'fetchChecks'> &
  Pick<ChecksPanelReviewDataState, 'fetchComments'>
export function useChecksPanelEntryRefreshAndTitleActions(
  model: ChecksPanelEntryRefreshAndTitleActionsInput
) {
  const {
    activeReview,
    activeWorktreeId,
    branch,
    checksFetchedAt,
    clearTitleInputFocusTimer,
    commentsFetchedAt,
    enqueueGitHubPRRefresh,
    fallbackGitHubPRNumber,
    fetchChecks,
    fetchComments,
    fetchHostedReviewForBranch,
    fetchPRForBranch,
    isFolder,
    isPanelVisible,
    linkedPR,
    mountedRef,
    pollIntervalRef,
    pr,
    prCacheKey,
    prFetchedAt,
    prNumber,
    prevChecksRef,
    repo,
    setEditingTitle,
    setTitleDraft,
    setTitleSaving,
    titleDraft,
    titleInputFocusTimerRef,
    titleInputRef
  } = model
  const handleEntryRefresh = useCallback(
    (options: { refreshChecks: boolean; refreshComments: boolean }) => {
      if (!repo || !branch || !activeWorktreeId) {
        return
      }
      // Tab entry is automatic: preserve rate-limit guards and force only panes already known stale.
      enqueueGitHubPRRefresh(activeWorktreeId, 'active', 80)
      if (options.refreshChecks) {
        void fetchChecks({ force: true, wakeWslDistro: true })
      }
      if (options.refreshComments) {
        void fetchComments({ force: true })
      }
    },
    [activeWorktreeId, branch, enqueueGitHubPRRefresh, fetchChecks, fetchComments, repo]
  )
  // Check freshness on tab entry to catch external changes before TTL expiry; see docs/refresh-on-checks-tab.md.
  const entryKey =
    isPanelVisible && repo && !isFolder && branch ? `${activeWorktreeId ?? ''}::${prCacheKey}` : ''
  const lastEntryKeyRef = useRef<string>('')
  useEffect(() => {
    if (!entryKey) {
      // Reset on hide so closing/reopening the same PR still reevaluates freshness.
      lastEntryKeyRef.current = ''
      return
    }
    if (lastEntryKeyRef.current === entryKey) {
      return
    }
    lastEntryKeyRef.current = entryKey
    const now = Date.now()
    const stale = shouldEntryRefresh({
      prFetchedAt,
      checksFetchedAt,
      commentsFetchedAt,
      prNumber,
      now,
      graceMs: ENTRY_REFRESH_GRACE_MS
    })
    if (!stale) {
      return
    }
    const cutoff = now - ENTRY_REFRESH_GRACE_MS
    const refreshChecks =
      prNumber !== null && (checksFetchedAt === undefined || checksFetchedAt < cutoff)
    const refreshComments =
      prNumber !== null && (commentsFetchedAt === undefined || commentsFetchedAt < cutoff)
    // Reset the previous PR's backoff so this forced fetch establishes its own baseline.
    pollIntervalRef.current = 30000
    prevChecksRef.current = ''
    handleEntryRefresh({ refreshChecks, refreshComments })
  }, [
    entryKey,
    prFetchedAt,
    checksFetchedAt,
    commentsFetchedAt,
    prNumber,
    handleEntryRefresh,
    pollIntervalRef,
    prevChecksRef
  ])
  const refreshHostedReviewAfterMutation = useCallback(async () => {
    if (!repo || !branch) {
      return
    }
    const refreshedPR = await fetchPRForBranch(repo.path, branch, {
      force: true,
      repoId: repo.id,
      repoOwnerExecutionHostId: getRepoExecutionHostId(repo),
      worktreeId: activeWorktreeId ?? undefined,
      linkedPRNumber: linkedPR,
      fallbackPRNumber: fallbackGitHubPRNumber,
      userRefresh: true
    })
    await refreshHostedReviewCard(fetchHostedReviewForBranch, {
      repoPath: repo.path,
      repoId: repo.id,
      repoOwnerExecutionHostId: getRepoExecutionHostId(repo),
      branch,
      userRefresh: true,
      linkedGitHubPR: linkedPR,
      fallbackGitHubPR: refreshedPR?.number ?? fallbackGitHubPRNumber
    }).catch(() => null)
  }, [
    activeWorktreeId,
    branch,
    fallbackGitHubPRNumber,
    fetchHostedReviewForBranch,
    fetchPRForBranch,
    linkedPR,
    repo
  ])
  const handleStartEdit = useCallback(() => {
    if (!activeReview) {
      return
    }
    setTitleDraft(activeReview.title)
    setEditingTitle(true)
    clearTitleInputFocusTimer()
    titleInputFocusTimerRef.current = setTimeout(() => {
      titleInputFocusTimerRef.current = null
      titleInputRef.current?.focus()
    }, 0)
  }, [
    activeReview,
    clearTitleInputFocusTimer,
    setEditingTitle,
    titleInputFocusTimerRef,
    setTitleDraft,
    titleInputRef
  ])
  const handleCancelEdit = useCallback(() => {
    clearTitleInputFocusTimer()
    setEditingTitle(false)
    setTitleDraft('')
  }, [clearTitleInputFocusTimer, setEditingTitle, setTitleDraft])
  const handleSaveTitle = useCallback(async () => {
    const nextTitle = titleDraft.trim()
    if (!repo || !activeReview || !nextTitle || nextTitle === activeReview.title) {
      clearTitleInputFocusTimer()
      setEditingTitle(false)
      return
    }
    setTitleSaving(true)
    try {
      if (!pr) {
        return
      }
      await window.api.gh.updatePRTitle({
        repoPath: repo.path,
        repoId: repo.id,
        prNumber: pr.number,
        title: nextTitle,
        prRepo: pr.prRepo ?? null
      })
    } finally {
      clearTitleInputFocusTimer()
      if (mountedRef.current) {
        setTitleSaving(false)
        setEditingTitle(false)
      }
      await refreshHostedReviewAfterMutation().catch(() => {})
    }
  }, [
    activeReview,
    repo,
    pr,
    titleDraft,
    refreshHostedReviewAfterMutation,
    clearTitleInputFocusTimer,
    mountedRef,
    setEditingTitle,
    setTitleSaving
  ])
  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        void handleSaveTitle()
      } else if (e.key === 'Escape') {
        handleCancelEdit()
      }
    },
    [handleSaveTitle, handleCancelEdit]
  )
  return {
    refreshHostedReviewAfterMutation,
    handleStartEdit,
    handleCancelEdit,
    handleSaveTitle,
    handleTitleKeyDown
  }
}
export type ChecksPanelEntryRefreshAndTitleActionsState = ReturnType<
  typeof useChecksPanelEntryRefreshAndTitleActions
>
