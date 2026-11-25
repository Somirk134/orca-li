import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { boundHostList } from '@/components/host-picker/bounded-host-list'

export const RUN_TARGET_ADD_HOST_KEY = 'add-host'

export type RunTargetHostOption = {
  id: string
  hostId: ExecutionHostId
  label: string
  detail: string
  description?: string
  searchText?: string
  available: boolean
  /** Holds the host's position while a connection changes its availability. */
  group?: 'ready' | 'unavailable'
  icon?: React.ReactNode
  trailing?: (select: () => void) => React.ReactNode
  onSelect?: () => void
  keepOpen?: boolean
}

/** Hosts commit; Add host opens its submenu. */
export type RunTargetRowModel =
  | { key: string; kind: 'host'; option: RunTargetHostOption }
  | { key: typeof RUN_TARGET_ADD_HOST_KEY; kind: 'add-host' }

function matches(haystack: string, query: string): boolean {
  return haystack.toLowerCase().includes(query)
}

/** Show ready hosts first; bound and rank unready hosts, which may include every configured SSH host. */
function buildHostRows(
  hostOptions: readonly RunTargetHostOption[],
  query: string
): { rows: RunTargetRowModel[]; hiddenHostCount: number } {
  const hostMatches = (option: RunTargetHostOption): boolean =>
    query === '' ||
    matches(option.label, query) ||
    matches(option.detail, query) ||
    matches(option.searchText ?? option.description ?? '', query)

  const isReadyGroup = (option: RunTargetHostOption): boolean =>
    option.group ? option.group === 'ready' : option.available
  const ready = hostOptions.filter((option) => isReadyGroup(option) && hostMatches(option))
  const needsSetup = boundHostList(
    hostOptions
      .filter((option) => !isReadyGroup(option) && hostMatches(option))
      .map((option) => ({
        id: option.id,
        label: option.label,
        searchText: `${option.detail}\n${option.searchText ?? option.description ?? ''}`,
        option
      })),
    // Why the query again: ranks an exact name first so typing it always reaches the host.
    { query }
  )
  const rows: RunTargetRowModel[] = [...ready, ...needsSetup.shown.map(({ option }) => option)].map(
    (option) => ({ key: `host:${option.id}`, kind: 'host', option })
  )
  return { rows, hiddenHostCount: needsSetup.hiddenCount }
}

/** Filter hosts while keeping Add host reachable. */
export function buildRunTargetRows({
  hostOptions,
  query,
  hasAddHost
}: {
  hostOptions: readonly RunTargetHostOption[]
  query: string
  hasAddHost: boolean
}): {
  rows: RunTargetRowModel[]
  /** Hosts the row limit left out; typing narrows them in. */
  hiddenHostCount: number
} {
  const trimmed = query.trim().toLowerCase()
  const hostRows = buildHostRows(hostOptions, trimmed)
  const rows = hostRows.rows
  if (hasAddHost) {
    rows.push({ key: RUN_TARGET_ADD_HOST_KEY, kind: 'add-host' })
  }
  return { rows, hiddenHostCount: hostRows.hiddenHostCount }
}
