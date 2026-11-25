import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
import { worktreeIdentityKey } from '../../../shared/worktree/id'
import {
  normalizePairedServerRow,
  type PairedServerWorktreeRow
} from '../../../shared/sidebar-list/feed-facts/paired-server-rows'
import type { PairedServerSource } from './paired-server-source'
import { describePairedServers, pairedServerFence } from './paired-server-identity'

export type ServerWorktreeRows = {
  sync: () => void | Promise<void>
  refresh: (environmentId: string) => Promise<void>
  rows: (environmentId: string, fence: string) => readonly PairedServerWorktreeRow[] | null
}

/** A paired server's workspace as the plugin host's active-workspace context needs it. */
export type PairedWorkspaceContext = {
  worktreeId: string
  path: string
  branch: string
  displayName: string
}

/** Below a plugin's 2 s readContext poll; a miss answers null instead of holding the call. */
export const PAIRED_WORKSPACE_CONTEXT_FETCH_TIMEOUT_MS = 1_500
/** A workspace the server does not list must not turn every poll into a worktree.ps. */
export const PAIRED_WORKSPACE_CONTEXT_MISS_REFETCH_MS = 10_000

/** Desktop-known health and workspace rows remain listable for offline/old servers; never inspect relayed replies. */
export class PairedServerWorkspaceContext {
  constructor(
    private readonly options: {
      hosts: PairedServerSource
      serverRows: ServerWorktreeRows
      hostLabelOverrides: () => ReadonlyMap<ExecutionHostId, string>
      now?: () => number
    }
  ) {}

  private readonly contextMissFetchedAt = new Map<string, number>()

  /**
   * The focused workspace on a paired server, from the rows the desktop already holds. Only a
   * cache miss on a reachable server fetches, bounded and at most once per miss window; anything
   * else answers null so the caller never waits on an unreachable host.
   */
  async workspaceContext(
    hostId: ExecutionHostId,
    worktreeId: string
  ): Promise<PairedWorkspaceContext | null> {
    const parsed = parseExecutionHostId(hostId)
    if (parsed?.kind !== 'runtime') {
      return null
    }
    const { environmentId } = parsed
    await this.options.serverRows.sync()
    const cached = await this.cachedWorkspaceContext(hostId, environmentId, worktreeId)
    if (cached !== undefined && cached !== null) {
      return cached
    }
    const host = (await describePairedServers(this.options.hosts)).find(
      (entry) => entry.environmentId === environmentId
    )
    if (host?.health !== 'available') {
      return null
    }
    const now = (this.options.now ?? Date.now)()
    const missKey = `${environmentId}\0${pairedServerFence(host.identity)}\0${worktreeId}`
    const lastFetch = this.contextMissFetchedAt.get(missKey)
    if (lastFetch !== undefined && now - lastFetch < PAIRED_WORKSPACE_CONTEXT_MISS_REFETCH_MS) {
      return null
    }
    if (this.contextMissFetchedAt.size >= 64) {
      this.contextMissFetchedAt.clear()
    }
    this.contextMissFetchedAt.set(missKey, now)
    await withinFetchBound(
      this.options.serverRows.refresh(environmentId).catch(() => {}),
      PAIRED_WORKSPACE_CONTEXT_FETCH_TIMEOUT_MS
    )
    const fetched = (await this.cachedWorkspaceContext(hostId, environmentId, worktreeId)) ?? null
    if (fetched) {
      this.contextMissFetchedAt.delete(missKey)
    }
    return fetched
  }

  /** undefined: no rows under the current pairing; null: rows hold no such workspace. */
  private async cachedWorkspaceContext(
    hostId: ExecutionHostId,
    environmentId: string,
    worktreeId: string
  ): Promise<PairedWorkspaceContext | null | undefined> {
    const current = (await this.options.hosts.list()).environments.find(
      (environment) => environment.id === environmentId
    )
    const rows = current
      ? this.options.serverRows.rows(environmentId, pairedServerFence(current))
      : null
    if (!rows) {
      return undefined
    }
    const key = worktreeIdentityKey(worktreeId)
    for (const raw of rows) {
      if (raw.removing === true) {
        continue
      }
      const row = normalizePairedServerRow(hostId, raw)
      if (row && (row.worktreeId === worktreeId || worktreeIdentityKey(row.worktreeId) === key)) {
        const displayName = [row.displayName, row.path].find((label) => label.trim().length > 0)
        return {
          worktreeId: row.worktreeId,
          path: row.path,
          branch: row.branch,
          displayName: displayName?.trim() ?? ''
        }
      }
    }
    return null
  }
}

/** Bound waiting even while the call sits in the desktop queue, before its own timeout starts. */
async function withinFetchBound(refresh: Promise<void>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const bound = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs)
  })
  try {
    return await Promise.race([refresh, bound])
  } finally {
    clearTimeout(timer)
  }
}
