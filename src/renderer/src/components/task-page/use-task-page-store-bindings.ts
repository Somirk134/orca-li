import { useTranslation } from 'react-i18next'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { useAppStore } from '@/store/index'
import { useRepoMap } from '@/store/repos/use-repository-catalog'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { localPreflightContextKey } from '@/runtime/hosts/preflight/local-preflight-context-key'
import { getLocalPreflightContext } from '@/runtime/hosts/preflight/local-preflight-context'
import { isEnvironmentRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { getScreenSubmitShortcutLabel } from '@/lib/keyboard/screen-submit-shortcut'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'

export function useTaskPageStoreBindings() {
  useTranslation()
  const settings = useAppStore((s) => s.settings)
  const persistedUIReady = useAppStore((s) => s.persistedUIReady)
  const taskResumeState = useAppStore((s) => s.taskResumeState)
  const setTaskResumeState = useAppStore((s) => s.setTaskResumeState)
  const pageData = useAppStore((s) => s.taskPageData)
  const openTaskPage = useAppStore((s) => s.openTaskPage)
  const closeTaskPage = useAppStore((s) => s.closeTaskPage)
  const activeModal = useAppStore((s) => s.activeModal)
  const repos = useAppStore((s) => s.repos)
  const sshConnectionStates = useAppStore((s) => s.sshConnectionStates)
  const sshTargetLabels = useAppStore((s) => s.sshTargetLabels)
  const runtimeEnvironments = useAppStore((s) => s.runtimeEnvironments)
  const runtimeStatusByEnvironmentId = useRuntimeStatusByEnvironmentId()
  const repoMap = useRepoMap()
  const allWorktrees = useAllWorktrees()
  const openModal = useAppStore((s) => s.openModal)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const fetchWorkItemsAcrossRepos = useAppStore((s) => s.fetchWorkItemsAcrossRepos)
  const fetchPRChecks = useAppStore((s) => s.fetchPRChecks)
  const getCachedWorkItems = useAppStore((s) => s.getCachedWorkItems)
  const setIssueSourcePreference = useAppStore((s) => s.setIssueSourcePreference)
  // Eviction alone cannot restart fetch because its dependencies exclude workItemsCache.
  const workItemsInvalidationNonce = useAppStore((s) => s.workItemsInvalidationNonce)
  const preflightStatus = useAppStore((s) => s.preflightStatus)
  const preflightStatusChecked = useAppStore((s) => s.preflightStatusChecked)
  const preflightStatusContextKey = useAppStore((s) => s.preflightStatusContextKey)
  const folderWorkspaces = useAppStore((s) => selectFolderWorkspaces(s))
  const refreshPreflightStatus = useAppStore((s) => s.refreshPreflightStatus)
  const expectedPreflightContextKey = useAppStore((s) =>
    localPreflightContextKey(getLocalPreflightContext(s))
  )

  // Submit handlers must fence against the current provider context immediately.
  // react-doctor-disable-next-line react-doctor/no-ref-current-in-render

  const preflightStatusCurrent = preflightStatusContextKey === expectedPreflightContextKey
  // Why: the shared preflight follows the focused host; only a local one answers for desktop-owned repos.
  const preflightDescribesDesktop = !isEnvironmentRuntimeContextKey(expectedPreflightContextKey)

  const submitShortcutLabel = getScreenSubmitShortcutLabel()
  return {
    settings,
    persistedUIReady,
    taskResumeState,
    setTaskResumeState,
    pageData,
    openTaskPage,
    closeTaskPage,
    activeModal,
    repos,
    sshConnectionStates,
    sshTargetLabels,
    runtimeEnvironments,
    runtimeStatusByEnvironmentId,
    repoMap,
    allWorktrees,
    openModal,
    updateSettings,
    fetchWorkItemsAcrossRepos,
    fetchPRChecks,
    getCachedWorkItems,
    setIssueSourcePreference,
    workItemsInvalidationNonce,
    preflightStatus,
    preflightStatusChecked,
    preflightStatusContextKey,
    folderWorkspaces,
    refreshPreflightStatus,
    expectedPreflightContextKey,

    preflightStatusCurrent,
    preflightDescribesDesktop,

    submitShortcutLabel
  }
}
export type TaskPageStoreBindingsModel = ReturnType<typeof useTaskPageStoreBindings>
