import { useEffect, useState, useSyncExternalStore } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import {
  runtimeTargetEnvironmentId,
  runtimeTargetForOwnerEnvironment
} from '@/runtime/rpc/targets/runtime-client-target'
import {
  getWindowParkVisible,
  subscribeWindowParkVisibility
} from '@/lib/window-activity/window-park-visibility'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { CodexHistoryDiskUsage } from '../../../../../../shared/workspace-cleanup/codex-history-disk-usage'
import { createNonSecureContextUuid } from '../../../../../../shared/identifiers/non-secure-context-uuid'

// The host walks every Codex home within a minute, then answers with a lower bound.
const DISK_USAGE_TIMEOUT_MS = 2 * 60_000

/** What the host's Codex chat history takes; null until read, or when the host can't say. */
export function useCodexHistoryDiskUsage(
  owner: RuntimeClientTarget,
  /** False while settings search hides the row: the host walks nothing for it. */
  shown: boolean
): CodexHistoryDiskUsage | null {
  const environmentId = runtimeTargetEnvironmentId(owner)
  const ownerKey = environmentId ?? 'local'
  const windowVisible = useSyncExternalStore(
    subscribeWindowParkVisibility,
    getWindowParkVisible,
    getWindowParkVisible
  )
  const [state, setState] = useState<{
    ownerKey: string
    usage: CodexHistoryDiskUsage | null
  } | null>(null)
  const hasRead = state?.ownerKey === ownerKey

  useEffect(() => {
    // A hidden window or row waits until it becomes visible.
    if (!shown || !windowVisible || hasRead) {
      return
    }
    const target = runtimeTargetForOwnerEnvironment(environmentId)
    // Names this read so the host can stop the walk once no view waits for it.
    const consumerId = createNonSecureContextUuid()
    let current = true
    let settled = false
    void callRuntimeRpc<CodexHistoryDiskUsage>(
      target,
      'workspaceCleanup.codexHistoryDiskUsage',
      { consumerId },
      { timeoutMs: DISK_USAGE_TIMEOUT_MS }
    ).then(
      (usage) => {
        settled = true
        if (current) {
          setState({ ownerKey, usage })
        }
      },
      // An older host lacks the method; a failed walk shows no line.
      () => {
        settled = true
        if (current) {
          setState({ ownerKey, usage: null })
        }
      }
    )
    return () => {
      current = false
      if (!settled) {
        // Closed, hidden or switched host before the size arrived; an older host ignores this.
        void callRuntimeRpc(target, 'workspaceCleanup.releaseCodexHistoryDiskUsage', {
          consumerId
        }).catch(() => undefined)
      }
    }
  }, [environmentId, ownerKey, hasRead, shown, windowVisible])

  return state?.ownerKey === ownerKey ? state.usage : null
}
