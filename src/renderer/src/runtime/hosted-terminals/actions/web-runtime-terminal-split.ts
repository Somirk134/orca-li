import { toast } from 'sonner'

import type { RuntimeRpcResponse } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { RuntimeTerminalSplit } from '../../../../../shared/terminal/runtime/runtime-terminal-contracts'
import { unwrapRuntimeRpcResult } from '../../rpc/calls/runtime-rpc-result'
import { parseRemoteRuntimePtyId } from '../../../../../shared/remote-runtime/remote-runtime-pty-id'
import {
  captureRuntimeEnvironmentCall,
  captureWebSessionIntentOwner,
  isWebRuntimeSessionActive
} from '../../web-session-tabs-sync/identity/web-runtime-session-environment'
import {
  beginWebRuntimeSplitFocusRequest,
  captureWebRuntimeSplitFocusTarget,
  finishWebRuntimeSplitFocusRequest,
  focusSplitWebRuntimeTerminalPane,
  type WebRuntimeSplitSource
} from './web-runtime-split-focus'

export function splitWebRuntimeTerminal(
  ptyId: string | null | undefined,
  direction: 'horizontal' | 'vertical',
  source?: WebRuntimeSplitSource
): boolean {
  if (!ptyId) {
    return false
  }
  const remote = parseRemoteRuntimePtyId(ptyId)
  const environmentId = remote?.environmentId?.trim()
  if (!remote || !environmentId || !isWebRuntimeSessionActive(environmentId)) {
    return false
  }

  // Split on the host pane; local splits mint web-only panes the host mirrors as separate tabs.
  const intentOwner = captureWebSessionIntentOwner(environmentId)
  const focusTarget = source ? captureWebRuntimeSplitFocusTarget(ptyId, source) : null
  // Advance the fence for every source-bearing gesture, even when its pane metadata is stale.
  const focusRequest = source
    ? beginWebRuntimeSplitFocusRequest(intentOwner, source.worktreeId)
    : null
  void captureRuntimeEnvironmentCall(
    environmentId,
    intentOwner.pairingRevision
  )({
    method: 'terminal.split',
    params: {
      terminal: remote.handle,
      direction
    },
    timeoutMs: 15_000
  })
    .then(async (response) => {
      const result = unwrapRuntimeRpcResult(
        response as RuntimeRpcResponse<{ split: RuntimeTerminalSplit }>
      )
      await focusSplitWebRuntimeTerminalPane(intentOwner, focusTarget, focusRequest, result?.split)
    })
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error)
      // Report failed splits visibly or the requested pane silently never appears.
      toast.error(message)
      console.warn('[web-runtime-session] failed to split terminal:', message)
    })
    .finally(() => finishWebRuntimeSplitFocusRequest(focusRequest))
  return true
}
