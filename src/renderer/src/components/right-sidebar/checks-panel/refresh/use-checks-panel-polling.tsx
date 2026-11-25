import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { useChecksDetailTimer } from './use-checks-detail-timer'
import {
  ChecksDetailPollingPolicy,
  nextChecksPollBackoffMs
} from '../../../../../../shared/github/checks/checks-detail-polling-policy'
import { useCallback, useEffect, useRef, useState } from 'react'
import { checksPanelAsyncResultKey } from './checks-panel-async-result-key'
import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'
import type { ChecksPanelComposerState } from '../review-actions/use-checks-panel-composer-state'
import { checksPanelLoadErrorMessage } from '../review-data/checks-panel-forge-owner'
import { isWslDistroNotRunningRefusal } from '../../../../../../shared/remote-runtime/wsl-hosts/wsl-distro-not-running-refusal'
export type ChecksPanelPollingInput = Pick<
  ChecksPanelContextState,
  'hostedReviewCacheKey' | 'pr' | 'prCacheKey' | 'prNumber'
> &
  Pick<
    ChecksPanelControllerState,
    | 'asyncResultKeyRef'
    | 'activeWorktree'
    | 'branch'
    | 'fetchPRChecks'
    | 'isPanelVisible'
    | 'pollIntervalRef'
    | 'prevChecksRef'
    | 'repo'
    | 'setChecks'
    | 'setChecksError'
    | 'setChecksLoading'
    | 'setComments'
    | 'setCommentsError'
    | 'setCommentsLoading'
  > &
  Pick<ChecksPanelComposerState, 'isCurrentAsyncResult'>
export function useChecksPanelPolling(model: ChecksPanelPollingInput) {
  const modelRef = useRef(model)
  const [policy] = useState(() => new ChecksDetailPollingPolicy())
  const policyRef = useRef(policy)
  useEffect(() => {
    modelRef.current = model
  })
  const { pr, prNumber, prCacheKey, branch, repo } = model
  const requestIdentity = JSON.stringify([
    repo?.id,
    repo?.path,
    repo?.executionHostId,
    repo?.connectionId,
    model.activeWorktree?.hostId,
    branch,
    'github',
    prNumber,
    pr?.headSha,
    pr?.prRepo?.owner,
    pr?.prRepo?.repo,
    pr?.prRepo?.host,
    prCacheKey
  ])
  const fetchChecks = useCallback(
    async ({
      force = false,
      prNumberOverride,
      wakeWslDistro = false,
      background = false
    }: {
      force?: boolean
      prNumberOverride?: number | null
      /** Opening the panel or tab: a user act that may start a stopped WSL distro. */
      wakeWslDistro?: boolean
      /** The panel's own timer: a paired host may answer from its last read at its cadence. */
      background?: boolean
    } = {}) => {
      const {
        repo,
        prNumber,
        branch,
        pr,
        prCacheKey,
        fetchPRChecks,
        isCurrentAsyncResult,
        setChecksLoading,
        setChecks,
        setChecksError,
        pollIntervalRef,
        prevChecksRef
      } = modelRef.current
      const targetPRNumber = prNumberOverride ?? prNumber
      if (!repo || !targetPRNumber) {
        return
      }
      setChecksLoading(true)
      try {
        const requestKey = checksPanelAsyncResultKey(
          prCacheKey,
          branch,
          targetPRNumber,
          pr?.prRepo,
          pr?.headSha
        )
        const result = await fetchPRChecks(
          repo.path,
          targetPRNumber,
          branch,
          pr?.headSha,
          pr?.prRepo,
          {
            force,
            throwOnError: true,
            repoId: repo.id,
            repoOwnerExecutionHostId: getRepoExecutionHostId(repo),
            ...(wakeWslDistro ? { wakeWslDistro: true } : {}),
            ...(background ? { background: true } : {})
          }
        )
        if (!isCurrentAsyncResult(requestKey)) {
          return
        }
        setChecks(result)
        // Unchanged details back off; a changed result restores the selected cadence.
        const signature = policyRef.current.accept(result)
        pollIntervalRef.current = nextChecksPollBackoffMs(
          pollIntervalRef.current,
          signature === prevChecksRef.current ? 'unchanged' : 'changed'
        )
        prevChecksRef.current = signature
      } catch (err) {
        if (
          !isCurrentAsyncResult(
            checksPanelAsyncResultKey(prCacheKey, branch, targetPRNumber, pr?.prRepo, pr?.headSha)
          )
        ) {
          return
        }
        // A stopped WSL distro is refused, not failed: the shown checks stay, Refresh starts it.
        if (!isWslDistroNotRunningRefusal(err)) {
          console.warn('Failed to fetch PR checks:', err)
        }
        setChecksError(checksPanelLoadErrorMessage(err, getRepoExecutionHostId(repo)))
        policyRef.current.fail()
        pollIntervalRef.current = nextChecksPollBackoffMs(pollIntervalRef.current, 'failed')
      } finally {
        if (
          isCurrentAsyncResult(
            checksPanelAsyncResultKey(prCacheKey, branch, targetPRNumber, pr?.prRepo, pr?.headSha)
          )
        ) {
          setChecksLoading(false)
        }
      }
    },
    []
  )
  useChecksDetailTimer({
    model,
    modelRef,
    policyRef,
    requestIdentity,
    fetchChecks
  })
  return { fetchChecks }
}
export type ChecksPanelPollingState = ReturnType<typeof useChecksPanelPolling>
