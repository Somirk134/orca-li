import type { PairedServerWorktreeRow } from '../../../shared/sidebar-list/feed-facts/paired-server-rows'
import {
  SERVER_FETCH_TIMEOUT_MS,
  SERVER_WORKTREE_LIMIT,
  WorktreePsReplySchema,
  stampServerWorktreeRows
} from './server-worktree-fetch'
import type { PairedServerSource } from './paired-server-source'
import type { ServerWorktreeRows } from './paired-server-workspace-context'
import {
  describePairedServers,
  pairedServerFence,
  type DescribedPairedServer
} from './paired-server-identity'

type CachedServerWorktrees = {
  fence: string
  worktrees: PairedServerWorktreeRow[]
}

/** Fetch only on phone requests; preserve last-known rows between them. */
export class OnDemandServerWorktreeRows implements ServerWorktreeRows {
  private readonly cached = new Map<string, CachedServerWorktrees>()
  // Identity-scoped fetches prevent re-pairing from joining old-server work.
  private readonly refreshing = new Map<string, Promise<void>>()

  constructor(private readonly hosts: PairedServerSource) {}

  // Disconnects retain rows; prune only removed servers when syncing.
  async sync(): Promise<void> {
    const configured = new Set(
      (await this.hosts.list()).environments.map((environment) => environment.id)
    )
    for (const environmentId of this.cached.keys()) {
      if (!configured.has(environmentId)) {
        this.cached.delete(environmentId)
      }
    }
  }

  async refresh(environmentId: string): Promise<void> {
    const host = (await describePairedServers(this.hosts)).find(
      (entry) => entry.environmentId === environmentId
    )
    if (!host) {
      return
    }
    const key = `${host.environmentId}\0${pairedServerFence(host.identity)}`
    const inFlight = this.refreshing.get(key)
    if (inFlight) {
      return inFlight
    }
    const refresh = this.fetchAsDesktop(host).finally(() => this.refreshing.delete(key))
    this.refreshing.set(key, refresh)
    return refresh
  }

  rows(environmentId: string, fence: string): readonly PairedServerWorktreeRow[] | null {
    const cached = this.cached.get(environmentId)
    return cached && cached.fence === fence ? cached.worktrees : null
  }

  private async fetchAsDesktop(host: DescribedPairedServer): Promise<void> {
    try {
      const response = await this.hosts.call(
        host,
        'worktree.ps',
        { limit: SERVER_WORKTREE_LIMIT, supportsWorktreeVisibilitySourceDefaults: true },
        // Bound the transport too, so the next poll cannot join an indefinitely hung call.
        { timeoutMs: SERVER_FETCH_TIMEOUT_MS, expected: host.identity }
      )
      const reply = response.ok ? WorktreePsReplySchema.safeParse(response.result) : null
      // Removed servers must not repopulate rows with late replies.
      if (
        !reply?.success ||
        !(await this.hosts.list()).environments.some(
          (entry) =>
            entry.id === host.environmentId &&
            pairedServerFence(entry) === pairedServerFence(host.identity)
        )
      ) {
        return
      }
      this.cached.set(host.environmentId, {
        // Capture identity before dispatch; transport checks cannot see later re-pairing.
        fence: pairedServerFence(host.identity),
        worktrees: stampServerWorktreeRows(host.environmentId, reply.data.worktrees)
      })
    } catch {}
  }
}
