import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import { describePairedServerHosts } from '../../../shared/remote-runtime/host-catalog/paired-server-hosts'
import type {
  PairedServerListingEntry,
  PairedServerListing,
  PairedServerSource
} from './paired-server-source'

export type DescribedPairedServer = ReturnType<typeof describePairedServerHosts>[number] & {
  environmentId: string
  identity: Pick<PairedServerListingEntry, 'pairingRevision' | 'runtimeId'>
}

export async function describePairedServers(
  hosts: Pick<PairedServerSource, 'list'>,
  hostLabelOverrides: ReadonlyMap<ExecutionHostId, string> = new Map()
): Promise<DescribedPairedServer[]> {
  return describePairedServerListing(await hosts.list(), hostLabelOverrides)
}

export function describePairedServerListing(
  listing: PairedServerListing,
  hostLabelOverrides: ReadonlyMap<ExecutionHostId, string> = new Map()
): DescribedPairedServer[] {
  const identities = new Map(
    listing.environments.map((environment) => [environment.id, environment])
  )
  return describePairedServerHosts({ ...listing, hostLabelOverrides }).flatMap((host) => {
    const identity = identities.get(host.environmentId)
    if (!identity) {
      return []
    }
    return [
      {
        ...host,
        environmentId: host.environmentId,
        identity: { pairingRevision: identity.pairingRevision, runtimeId: identity.runtimeId },
        label: host.label,
        health: host.health,
        ...(host.installationId ? { installationId: host.installationId } : {}),
        ...(identity.stoppedOnDesktop ? { stoppedOnDesktop: true as const } : {}),
        ...(identity.unavailableOnDesktop ? { unavailableOnDesktop: true as const } : {})
      }
    ]
  })
}

export function pairedServerFence(identity: DescribedPairedServer['identity']): string {
  return `${identity.pairingRevision}\0${identity.runtimeId}`
}
