import { useProjectGroupSetup } from './workspace-setup/use-project-group-setup'
import { useFolderSetupSupport } from '@/lib/workspace/creation/setup/folder-setup-support'
import type { DerivedComposerStateInput } from './composer-target-input-contracts'

import { useMemo } from 'react'
import {
  parseGitHubIssueOrPRNumber,
  parseGitHubIssueOrPRLink
} from '../../../../shared/github/repositories/links'
import { normalizeGitHubLinkQuery } from '../../../../shared/new-workspace/github-links'
import { githubRepoIdentityKey } from '../../../../shared/github/repositories/repository-identity-key'
import { getWorkspaceSourceProvider } from '../../../../shared/new-workspace/workspace-source'
import { isTaskProvider } from '../../../../shared/work-items/task-providers'
import {
  canUseIssueCommandForLinkedItemProvider,
  getWorkspaceSeedName,
  DEFAULT_ISSUE_COMMAND_TEMPLATE,
  renderIssueCommandTemplate
} from '@/lib/workspace/creation/new-workspace'
import { getSetupConfig } from '../../../../shared/workspace-setup/hooks/orca-hook-setup-config'
import { deriveWorkspaceSetupState } from '@/lib/workspace/creation/setup/workspace-setup-preparation'
import { useRetiredWorktreeNames } from '@/hooks/composer-state/workspace-identity/useRetiredWorktreeNames'
import { getSuggestedCreatureName } from '@/components/sidebar/workspace-creation/naming/worktree-name-suggestions'

export function useDerivedComposerState(input: DerivedComposerStateInput) {
  const {
    selectedProjectGroup,
    isProjectGroupTarget,
    agentPrompt,
    checkedHooksContextKey,
    enableIssueAutomation,
    hasLoadedIssueCommand,
    issueCommandTemplate,
    linkDebouncedQuery,
    linkDirectItem,
    linkItems,
    linkedIssue,
    linkedPR,
    linkedWorkItem,
    name,
    repoId,
    selectedRepo,
    selectedRepoHookContextKey,
    selectedRepoSlug,
    setupDecision,
    worktreesByRepo,
    yamlHooks
  } = input

  const groupSetup = useProjectGroupSetup(isProjectGroupTarget ? selectedProjectGroup : null)

  const parsedLinkedIssueNumber = useMemo(
    () => (linkedIssue.trim() ? parseGitHubIssueOrPRNumber(linkedIssue) : null),
    [linkedIssue]
  )

  // Recover pasted PR numbers when no picker populated linkedPR.
  const effectiveLinkedPR = useMemo<number | null>(() => {
    if (linkedPR !== null) {
      return linkedPR
    }
    const fromName = parseGitHubIssueOrPRLink(name)
    if (fromName && fromName.type === 'pr') {
      // Require the resolved selected-repo slug to match, preventing links to a foreign same-numbered PR.
      if (
        selectedRepoSlug &&
        githubRepoIdentityKey(fromName.slug) === githubRepoIdentityKey(selectedRepoSlug)
      ) {
        return fromName.number
      }
    }
    return null
  }, [linkedPR, name, selectedRepoSlug])

  const currentYamlHooks = checkedHooksContextKey === selectedRepoHookContextKey ? yamlHooks : null

  const setupSupport = useFolderSetupSupport(selectedRepo)
  const setupSupported = setupSupport === 'supported'
  const setupConfig = useMemo(
    () => (selectedRepo && setupSupported ? getSetupConfig(selectedRepo, currentYamlHooks) : null),
    [currentYamlHooks, selectedRepo, setupSupported]
  )
  const isSetupCheckPending =
    setupSupport === 'pending' ||
    (setupSupported &&
      Boolean(selectedRepo) &&
      Boolean(selectedRepoHookContextKey) &&
      checkedHooksContextKey !== selectedRepoHookContextKey)
  const {
    setupPolicy,
    requiresExplicitSetupChoice,
    resolvedSetupDecision,
    shouldWaitForSetupCheck
  } = deriveWorkspaceSetupState(
    selectedRepo,
    setupConfig,
    setupDecision,
    setupSupport !== 'unsupported',
    isSetupCheckPending
  )
  const sourceProvider = linkedWorkItem ? getWorkspaceSourceProvider(linkedWorkItem) : null
  const linkedWorkItemProvider = isTaskProvider(sourceProvider) ? sourceProvider : null

  // Blank unseeded names need globally unique creature names; exclude retired paths too.
  const retiredNamesRefreshKey = useMemo(
    () =>
      (worktreesByRepo[repoId] ?? [])
        .map((worktree) => worktree.path)
        .sort()
        .join('\0'),
    [repoId, worktreesByRepo]
  )

  const retiredWorktreeNames = useRetiredWorktreeNames(repoId, retiredNamesRefreshKey)

  const fallbackCreatureName = useMemo(
    () => getSuggestedCreatureName(worktreesByRepo, undefined, retiredWorktreeNames),
    [worktreesByRepo, retiredWorktreeNames]
  )

  const workspaceSeedName = useMemo(
    () =>
      getWorkspaceSeedName({
        explicitName: name,
        prompt: agentPrompt,
        linkedIssueNumber: parsedLinkedIssueNumber,
        linkedPR,
        fallbackName: fallbackCreatureName
      }),
    [agentPrompt, fallbackCreatureName, linkedPR, name, parsedLinkedIssueNumber]
  )

  // Why: Linear uses sentinel numbers that are invalid in legacy {{issue}} templates.
  const shouldApplyLinkedOnlyTemplate =
    enableIssueAutomation &&
    !agentPrompt.trim() &&
    Boolean(linkedWorkItem) &&
    hasLoadedIssueCommand &&
    canUseIssueCommandForLinkedItemProvider(linkedWorkItemProvider)

  const linkedOnlyTemplatePrompt = useMemo(() => {
    if (!shouldApplyLinkedOnlyTemplate || !linkedWorkItem) {
      return ''
    }
    const template = issueCommandTemplate.trim() || DEFAULT_ISSUE_COMMAND_TEMPLATE
    return renderIssueCommandTemplate(template, {
      issueNumber: linkedWorkItem.type === 'issue' ? linkedWorkItem.number : null,
      artifactUrl: linkedWorkItem.url
    })
  }, [issueCommandTemplate, linkedWorkItem, shouldApplyLinkedOnlyTemplate])

  const normalizedLinkQuery = useMemo(
    () => normalizeGitHubLinkQuery(linkDebouncedQuery),
    [linkDebouncedQuery]
  )

  const filteredLinkItems = useMemo(() => {
    if (normalizedLinkQuery.tooLarge) {
      return []
    }
    if (normalizedLinkQuery.directNumber !== null) {
      return linkDirectItem ? [linkDirectItem] : []
    }

    const query = normalizedLinkQuery.query.trim().toLowerCase()
    if (!query) {
      return linkItems
    }

    return linkItems.filter((item) => {
      const text = [
        item.type,
        item.number,
        item.title,
        item.author ?? '',
        item.labels.join(' '),
        item.branchName ?? '',
        item.baseRefName ?? ''
      ]
        .join(' ')
        .toLowerCase()
      return text.includes(query)
    })
  }, [
    linkDirectItem,
    linkItems,
    normalizedLinkQuery.directNumber,
    normalizedLinkQuery.query,
    normalizedLinkQuery.tooLarge
  ])

  return {
    groupSetup,
    parsedLinkedIssueNumber,
    effectiveLinkedPR,
    currentYamlHooks,
    setupConfig,
    setupSupport,
    setupPolicy,
    linkedWorkItemProvider,
    requiresExplicitSetupChoice,
    resolvedSetupDecision,
    isSetupCheckPending,
    shouldWaitForSetupCheck,
    retiredNamesRefreshKey,
    retiredWorktreeNames,
    fallbackCreatureName,
    workspaceSeedName,
    shouldApplyLinkedOnlyTemplate,
    linkedOnlyTemplatePrompt,
    normalizedLinkQuery,
    filteredLinkItems
  }
}
