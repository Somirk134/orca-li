import type {
  SshManagedServerUpdateNote,
  SshTarget
} from '../../../shared/remote-runtime/ssh/ssh-types'
import type { ManagedOrcadAutoUpdateOutcome } from '../../managed-server/lifecycle/orcad-managed-auto-update'
import { ORCAD_ACTIVATION_FENCE_BUSY_CODE } from '../../managed-server/activation/orcad-activation-fence-hold'

type HostServerUpdateReason =
  | 'connected'
  | 'updated'
  | 'update_deferred'
  | 'update_failed'
  | 'update_host_newer'
  | 'update_rolled_back'
  | 'update_check_failed'

export type ManagedServerUpdateDeps = {
  autoUpdate: (
    environmentId: string,
    options: { failedBefore: () => boolean; onUpdating: () => void }
  ) => Promise<ManagedOrcadAutoUpdateOutcome>
  /** A failure for this app version suppresses retries within the same launch. */
  recordedUpdateFailure: (target: SshTarget) => string | null
  /** True once an update failed on this host during this app launch; a restart retries once. */
  failedThisLaunch: (target: SshTarget) => boolean
  recordUpdateFailure: (target: SshTarget, reason: string) => void
  clearUpdateFailure: (target: SshTarget) => void
}

export type HostServerUpdateOnConnect = {
  note: SshManagedServerUpdateNote | undefined
  /** Recheck soon when another desktop's update holds the fence. */
  fenceBusy?: true
  reason: HostServerUpdateReason
}

/** Update failure must leave the host serving and cannot fail the caller. */
export async function checkManagedServerUpdate(
  target: SshTarget,
  environmentId: string,
  deps: ManagedServerUpdateDeps,
  onUpdating: () => void
): Promise<HostServerUpdateOnConnect> {
  let result: ManagedOrcadAutoUpdateOutcome
  try {
    result = await deps.autoUpdate(environmentId, {
      // Read under the lock: overlapping checks may record failure while this one waits.
      failedBefore: () =>
        deps.recordedUpdateFailure(target) !== null && deps.failedThisLaunch(target),
      onUpdating
    })
  } catch (error) {
    console.warn('[ssh] Could not check the managed Orca server for an update:', error)
    return {
      note: {
        state: 'check-failed',
        detail: error instanceof Error ? error.message : String(error)
      },
      reason: 'update_check_failed'
    }
  }
  // An overlapping update may have landed this build or recorded failure while the check waited.
  if (
    deps.recordedUpdateFailure(target) !== null &&
    (result.outcome === 'updated' || (result.outcome === 'skipped' && result.reason === 'current'))
  ) {
    deps.clearUpdateFailure(target)
  }
  switch (result.outcome) {
    case 'updated':
      return { note: undefined, reason: 'updated' }
    case 'deferred':
      return {
        note: { state: 'deferred', detail: result.reason },
        reason: 'update_deferred',
        ...(result.code === ORCAD_ACTIVATION_FENCE_BUSY_CODE ? { fenceBusy: true as const } : {})
      }
    case 'failed':
      deps.recordUpdateFailure(target, result.reason)
      return {
        note: { state: 'failed', detail: result.reason },
        reason: 'update_failed'
      }
    case 'skipped':
      return skipped(result.reason, deps.recordedUpdateFailure(target))
  }
}

function skipped(
  reason: Extract<ManagedOrcadAutoUpdateOutcome, { outcome: 'skipped' }>['reason'],
  failure: string | null
): HostServerUpdateOnConnect {
  switch (reason) {
    case 'host-newer':
      return { note: { state: 'host-newer' }, reason: 'update_host_newer' }
    // Re-offering a just-rolled-back build would make the host flap.
    case 'rolled-back':
      return { note: { state: 'rolled-back' }, reason: 'update_rolled_back' }
    case 'failed-before':
      return {
        note: failure ? { state: 'failed', detail: failure } : undefined,
        reason: 'update_failed'
      }
    case 'no-template':
    case 'migrating':
      return { note: { state: reason }, reason: 'connected' }
    case 'current':
      return { note: undefined, reason: 'connected' }
  }
}
