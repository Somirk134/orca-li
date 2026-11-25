import type { Store } from '../../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { orcadAutomationsKeepHostBusy, startOrcadAutomations } from './orcad-automations'
import type { OrcadUsageClients } from './orcad-usage-service'

/** The host's automation schedules. */
export function startOrcadSchedulers(
  runtime: OrcaRuntimeService,
  store: Store,
  usage: OrcadUsageClients,
  registerCleanup: (cleanup: () => void) => void
): void {
  startOrcadAutomations(runtime, store, usage, registerCleanup)
}

export function orcadSchedulersKeepHostBusy(store: Store): boolean {
  return orcadAutomationsKeepHostBusy(store)
}
