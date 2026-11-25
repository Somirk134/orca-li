import React from 'react'
import { useTaskPageStoreBindings } from './use-task-page-store-bindings'
import { useTaskPageRepoSelection } from './use-task-page-repo-selection'
import { useTaskPageRuntimeHosts } from './use-task-page-runtime-hosts'
import { useTaskPageSourceAvailability } from './use-task-page-source-availability'
import { useTaskPageProviderState } from './use-task-page-provider-state'
import { useTaskPageGitHubListState } from './github/listing/use-task-page-github-list-state'
import { useTaskPageGitHubDetail } from './github/use-task-page-github-detail'
import { useTaskPageGitHubCacheReconciliation } from './github/cache/use-task-page-github-cache-reconciliation'
import { useTaskPageGitHubIssueDraft } from './github/issue-creation/use-task-page-github-issue-draft'
import { useTaskPageDetailRouting } from './use-task-page-detail-routing'
import { useTaskPageLinearViewState } from './linear/use-task-page-linear-view-state'

import { useTaskPageResumeRestoration } from './use-task-page-resume-restoration'
import { useTaskPageProviderMetadata } from './use-task-page-provider-metadata'

import { useTaskPageLinearListSelection } from './linear/issues/use-task-page-linear-list-selection'
import { useTaskPageLinearListProjection } from './linear/issues/use-task-page-linear-list-projection'
import { useTaskPageLinearBoard } from './linear/issues/use-task-page-linear-board'

import { useTaskPageLinearCreationState } from './linear/creation/use-task-page-linear-creation-state'
import { useTaskPageGitHubMutationState } from './github/mutations/use-task-page-github-mutation-state'

import { useTaskPageGitHubListProjection } from './github/listing/use-task-page-github-list-projection'
import { useTaskPageGitHubSearchPagination } from './github/listing/use-task-page-github-search-pagination'
import { useTaskPageGitHubLandingRefresh } from './github/refresh/use-task-page-github-landing-refresh'
import { useTaskPageGitHubQuietRefresh } from './github/refresh/use-task-page-github-quiet-refresh'
import { useTaskPageSearchActions } from './use-task-page-search-actions'
import { useTaskPageWorkspaceActions } from './use-task-page-workspace-actions'
import { useTaskPageGitHubIssueCreation } from './github/issue-creation/use-task-page-github-issue-creation'
import { useTaskPageLinearProjectCreation } from './linear/creation/use-task-page-linear-project-creation'
import { useTaskPageLinearIssueCreation } from './linear/creation/use-task-page-linear-issue-creation'

import { useTaskPageGlobalEffects } from './use-task-page-global-effects'
import { useTaskPageLinearListEffects } from './linear/issues/use-task-page-linear-list-effects'
import { useTaskPageLinearInOrcaEffects } from './linear/issues/use-task-page-linear-in-orca-effects'
import { useTaskPageLinearCollectionEffects } from './linear/projects/use-task-page-linear-collection-effects'

import { useTaskPageComposerActions } from './use-task-page-composer-actions'
import { TaskPageSurface } from './Surface'

export default function TaskPage(): React.JSX.Element {
  const stage1 = useTaskPageStoreBindings()
  const stage2 = useTaskPageRepoSelection(stage1)
  const stage3 = useTaskPageRuntimeHosts(stage2)
  const stage4 = useTaskPageSourceAvailability(stage3)
  const stage5 = useTaskPageProviderState(stage4)
  const stage6 = useTaskPageGitHubListState(stage5)
  const stage7 = useTaskPageGitHubDetail(stage6)
  const stage8 = useTaskPageGitHubCacheReconciliation(stage7)
  const stage9 = useTaskPageGitHubIssueDraft(stage8)
  const stage10 = useTaskPageDetailRouting(stage9)
  const stage11 = useTaskPageLinearViewState(stage10)
  const stage12 = useTaskPageResumeRestoration(stage11)
  const stage13 = useTaskPageProviderMetadata(stage12)
  const stage14 = useTaskPageLinearListSelection(stage13)
  const stage15 = useTaskPageLinearListProjection(stage14)
  const stage16 = useTaskPageLinearBoard(stage15)
  const stage17 = useTaskPageLinearCreationState(stage16)
  const stage18 = useTaskPageGitHubMutationState(stage17)
  const stage19 = useTaskPageGitHubListProjection(stage18)
  const stage20 = useTaskPageGitHubSearchPagination(stage19)
  const stage21 = useTaskPageGitHubLandingRefresh(stage20)
  const stage22 = useTaskPageGitHubQuietRefresh(stage21)
  const stage23 = useTaskPageSearchActions(stage22)
  const stage24 = useTaskPageWorkspaceActions(stage23)
  const stage25 = useTaskPageGitHubIssueCreation(stage24)
  const stage26 = useTaskPageLinearProjectCreation(stage25)
  const stage27 = useTaskPageLinearIssueCreation(stage26)
  const stage28 = useTaskPageGlobalEffects(stage27)
  const stage29 = useTaskPageLinearListEffects(stage28)
  const stage30 = useTaskPageLinearInOrcaEffects(stage29)
  const stage31 = useTaskPageLinearCollectionEffects(stage30)
  const stage32 = useTaskPageComposerActions(stage31)
  return <TaskPageSurface model={stage32} />
}
