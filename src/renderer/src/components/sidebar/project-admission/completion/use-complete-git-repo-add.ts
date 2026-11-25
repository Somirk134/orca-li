import type { AddRepoExistingWorkspaceSource } from '../../../../../../shared/repository/project-admission-source'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { useCallback } from 'react'

import { finishProjectAddWithDefaultCheckout } from './project-added-default-checkout'

export type GitRepoAddOutcome = { importedProjectGroupId?: string }

export type CompleteGitRepoAdd = (
  repoId: string,
  source: AddRepoExistingWorkspaceSource,
  executionHostId?: ExecutionHostId,
  outcome?: GitRepoAddOutcome
) => Promise<void>

type CompleteGitRepoAddOptions = {
  closeModal: () => void
  /** Hosted Add Project keeps the composer open and selects the project after completion. */
  finishProjectAdd?: CompleteGitRepoAdd
}

export function useCompleteGitRepoAdd({
  closeModal,
  finishProjectAdd
}: CompleteGitRepoAddOptions): CompleteGitRepoAdd {
  return useCallback(
    async (
      repoId: string,
      source: AddRepoExistingWorkspaceSource,
      executionHostId?: ExecutionHostId,
      outcome?: GitRepoAddOutcome
    ): Promise<void> => {
      if (finishProjectAdd) {
        await finishProjectAdd(repoId, source, executionHostId, outcome)
        return
      }
      await finishProjectAddWithDefaultCheckout({
        repoId,
        source,
        executionHostId,
        closeModal
      })
    },
    [closeModal, finishProjectAdd]
  )
}
