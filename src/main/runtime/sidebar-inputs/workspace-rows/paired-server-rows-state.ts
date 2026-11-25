import type { PairedServerWorktreeRow } from '../../../../shared/sidebar-list/feed-facts/paired-server-rows'
import type { PairedServerListingEntry, PairedServerWatch } from '../../hosts/paired-server-source'
import type { PairedServerCatalog } from '../../../../shared/sidebar-list/catalog/sidebar-project-catalog'
export type ServerEntry = {
  environmentId: string
  fence: string
  identity: Pick<PairedServerListingEntry, 'pairingRevision' | 'runtimeId'>
  inContact: boolean
  /** Moves on every contact change, so an answer can tell it predates a gap. */
  contactGeneration: number
  /** Null until a fetch under this pairing answered. */
  rows: PairedServerWorktreeRow[] | null
  /** The rows are the server's answer since it last came into contact; else unverifiable. */
  confirmed: boolean
  /** Its repos and project groups as last fetched under this pairing; null until one answered. */
  catalog: PairedServerCatalog | null
  /** A catalog change may have gone unread: set on contact and on a catalog change event. */
  catalogStale: boolean
  watch: PairedServerWatch | null
  watchSetup: object | null
  refreshing: Promise<void> | null
  refreshAgain: boolean
}

export function newPairedServerEntry(
  environmentId: string,
  fence: string,
  identity: ServerEntry['identity']
): ServerEntry {
  return {
    environmentId,
    fence,
    identity,
    inContact: false,
    contactGeneration: 0,
    rows: null,
    confirmed: false,
    catalog: null,
    catalogStale: true,
    watch: null,
    watchSetup: null,
    refreshing: null,
    refreshAgain: false
  }
}
