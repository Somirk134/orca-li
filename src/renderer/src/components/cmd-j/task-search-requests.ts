import { useAppStore } from '@/store'
import {
  linearSearchIssuesForTarget,
  linearStatusForTarget
} from '@/runtime/linear/runtime-linear-client'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import {
  getRepoExecutionHostId,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  normalizeTaskSourceContext,
  type TaskSourceContext
} from '../../../../shared/work-items/task-source-context'
import {
  normalizeVisibleTaskProviders,
  type TaskProvider
} from '../../../../shared/work-items/task-providers'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { PaletteFilterState } from './palette-filter'
import { getTaskEligibleRepos } from '../../../../shared/work-items/task-repo-selection'
import { getRepoBackedProviderAvailability } from '../task-page/source-selection/task-source-provider-availability'
import { getTaskPageRepoSourceContext } from '../../lib/work-items/task-repo-source-context'
import { makeCmdJTaskSearchResult, type CmdJTaskSearchResult } from './task-search-results'

const RESULT_LIMIT = 12
export type CmdJTaskSearchRequest = {
  id: string
  provider: TaskProvider
  hostId: ExecutionHostId
  hostLabel: string
  run: () => Promise<CmdJTaskSearchResult[]>
}

export function createCmdJTaskSearchRequests(args: {
  query: string
  repos: readonly Repo[]
  settings: GlobalSettings | null
  accountBackedTaskSourceHostId: ExecutionHostId
  filter: PaletteFilterState
  hostLabels: ReadonlyMap<string, string>
  signal: AbortSignal
}): CmdJTaskSearchRequest[] {
  const { query, settings, filter, signal, hostLabels } = args
  const state = useAppStore.getState()
  const providers = normalizeVisibleTaskProviders(settings?.visibleTaskProviders)
  const requests: CmdJTaskSearchRequest[] = []
  const eligibleRepos = args.repos.filter(
    (repo) =>
      (!filter.repoIds.length || filter.repoIds.includes(repo.id)) &&
      (!filter.hostIds.length || filter.hostIds.includes(getRepoExecutionHostId(repo)))
  )
  for (const repo of getTaskEligibleRepos(eligibleRepos)) {
    const provider = 'github'
    if (!providers.includes(provider)) {
      continue
    }
    const source = getTaskPageRepoSourceContext(repo, provider)
    if (!source) {
      continue
    }
    if (
      getRepoBackedProviderAvailability({
        provider,
        contexts: [source],
        preflightStatus: state.preflightStatus,
        preflightReady: source.hostId === 'local' && state.preflightStatusChecked
      }).length
    ) {
      continue
    }
    const hostLabel = hostLabels.get(source.hostId) ?? source.hostId
    requests.push({
      id: `${provider}:${source.hostId}:${repo.id}`,
      provider,
      hostId: source.hostId,
      hostLabel,
      run: async () => {
        if (signal.aborted) {
          return []
        }
        // Why: a search held by a pending source save is obsolete, not empty; re-read once it settles.
        const items = await state.githubSourceCollections.readCurrent(
          [repo],
          () =>
            state.fetchWorkItems(repo.id, repo.path, RESULT_LIMIT, `is:issue is:open ${query}`, {
              sourceContext: source,
              requireComplete: true
            }),
          signal
        )
        if (!items) {
          throw new Error('GitHub search did not settle.')
        }
        // Open-only is applied to what Cmd-J shows, after pending edits (a reopen) are added.
        return items
          .filter((issue) => issue.type === 'issue')
          .map((issue) => makeCmdJTaskSearchResult({ provider, issue }, source, repo.id, hostLabel))
      }
    })
  }
  const hostIds = filter.hostIds.length
    ? filter.hostIds
    : filter.repoIds.length
      ? [...new Set(eligibleRepos.map(getRepoExecutionHostId))]
      : [args.accountBackedTaskSourceHostId]
  const accountRequestIds = new Set<string>()
  for (const requestedHostId of hostIds) {
    const parsed = parseExecutionHostId(requestedHostId)
    if (!parsed) {
      continue
    }
    const initialRepo =
      eligibleRepos.find((repo) => getRepoExecutionHostId(repo) === requestedHostId) ?? null
    if (filter.repoIds.length && !initialRepo) {
      continue
    }
    const provider = 'linear'
    if (!providers.includes(provider) || parsed.kind === 'ssh') {
      continue
    }
    const hostId = parsed.id
    const requestId = `${provider}:${hostId}`
    const target = ipcOrRuntimeTargetForHostId(hostId)
    if (!target || accountRequestIds.has(requestId)) {
      continue
    }
    const hostLabel = hostLabels.get(hostId) ?? hostId
    const source = normalizeTaskSourceContext({
      provider,
      projectId:
        (initialRepo ? getTaskPageRepoSourceContext(initialRepo, 'github')?.projectId : null) ??
        initialRepo?.id ??
        'account-backed-task-source',
      hostId,
      repoId: initialRepo?.id ?? null
    })
    if (!source) {
      continue
    }
    accountRequestIds.add(requestId)
    requests.push({
      id: requestId,
      provider,
      hostId,
      hostLabel,
      run: async () => {
        if (signal.aborted) {
          return []
        }
        return searchLinear(source, target, query, signal, initialRepo?.id ?? null, hostLabel)
      }
    })
  }
  return requests
}

async function searchLinear(
  source: TaskSourceContext,
  target: RuntimeClientTarget,
  query: string,
  signal: AbortSignal,
  initialRepoId: string | null,
  hostLabel: string
): Promise<CmdJTaskSearchResult[]> {
  const status = await linearStatusForTarget(target)
  if (signal.aborted || !status.connected) {
    return []
  }
  const workspaceId = status.selectedWorkspaceId ?? status.activeWorkspaceId ?? undefined
  const issues = await linearSearchIssuesForTarget(target, query, RESULT_LIMIT, workspaceId)
  return issues.flatMap((issue) => {
    const itemSource = normalizeTaskSourceContext({
      ...source,
      providerIdentity: {
        provider: 'linear',
        workspaceId: issue.workspaceId ?? (workspaceId === 'all' ? null : workspaceId) ?? null,
        workspaceName: issue.workspaceName ?? null,
        teamId: issue.team.id,
        teamKey: issue.team.key
      },
      accountLabel: issue.workspaceName ?? null
    })
    return itemSource
      ? [
          makeCmdJTaskSearchResult(
            { provider: 'linear', issue },
            itemSource,
            initialRepoId,
            hostLabel
          )
        ]
      : []
  })
}
