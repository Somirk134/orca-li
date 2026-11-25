import { registerBrowserRemoteViewerIpcBridge } from '../browser/browser-remote-viewer-ipc-bridge'
import {
  applyClientHostedBrowserRows,
  hydrateClientHostedBrowserRows
} from '@/runtime/browser/client-hosting/client-hosted-browser-row-state'
import type { ClientHostedBrowserRowsEvent } from '../../../../../shared/browser/client-hosting/client-hosted-browser-rows'
import {
  setFitOverride,
  hydrateOverrides
} from '@/lib/pane-manager/terminal-fit/terminal-fit-overrides'
import { applyNativeChatLaunchDraftResolved } from '@/runtime/native-chat/launch-drafts/native-chat-launch-draft-runtime-resolution'
import { useAppStore } from '../../../store/index'

const MAX_PENDING_SURFACE_EVENTS = 300

type PendingFitEvent = {
  ptyId: string
  mode: 'remote-desktop-fit' | 'desktop-fit'
  cols: number
  rows: number
}

export function registerRuntimeSurfaceIpcBridge(
  unsubs: (() => void)[],
  isRuntimeEnvironmentActive: () => boolean
): () => void {
  let fitStateHydrated = isRuntimeEnvironmentActive()
  const pendingFitEvents: PendingFitEvent[] = []
  let disposed = false

  const applyPendingFitEvents = (): void => {
    for (const event of pendingFitEvents) {
      setFitOverride(event.ptyId, event.mode, event.cols, event.rows)
    }
    pendingFitEvents.length = 0
  }
  const enqueue = (event: PendingFitEvent): void => {
    pendingFitEvents.push(event)
    while (pendingFitEvents.length > MAX_PENDING_SURFACE_EVENTS) {
      pendingFitEvents.shift()
    }
  }

  unsubs.push(
    window.api.runtime.onTerminalFitOverrideChanged((event) => {
      if (isRuntimeEnvironmentActive()) {
        return
      }
      if (!fitStateHydrated) {
        enqueue(event)
        return
      }
      setFitOverride(event.ptyId, event.mode, event.cols, event.rows)
    })
  )
  const unsubscribeLaunchDraftResolution = window.api.runtime.onNativeChatLaunchDraftResolved?.(
    (event) => {
      applyNativeChatLaunchDraftResolved(useAppStore.getState(), {
        type: 'nativeChatLaunchDraftResolved',
        ...event
      })
    }
  )
  if (unsubscribeLaunchDraftResolution) {
    unsubs.push(unsubscribeLaunchDraftResolution)
  }
  unsubs.push(registerBrowserRemoteViewerIpcBridge())

  // These pages are paired-client renders of this runtime’s own workspaces; remote focus must not drop them or their unguarded hydration.
  let clientHostedRowsHydrated = false
  const pendingClientHostedRowEvents: ClientHostedBrowserRowsEvent[] = []
  const settleClientHostedRowHydration = (): void => {
    clientHostedRowsHydrated = true
    for (const event of pendingClientHostedRowEvents) {
      applyClientHostedBrowserRows(event)
    }
    pendingClientHostedRowEvents.length = 0
  }
  unsubs.push(
    window.api.runtime.onClientHostedBrowserRowsChanged((event) => {
      // Subscribe/buffer before snapshot reads so in-flight page creations cannot be overwritten by older snapshots.
      if (!clientHostedRowsHydrated) {
        pendingClientHostedRowEvents.push(event)
        while (pendingClientHostedRowEvents.length > MAX_PENDING_SURFACE_EVENTS) {
          pendingClientHostedRowEvents.shift()
        }
        return
      }
      applyClientHostedBrowserRows(event)
    })
  )
  void window.api.runtime
    .getClientHostedBrowserRows()
    .then((events) => {
      if (disposed) {
        return
      }
      hydrateClientHostedBrowserRows(events)
      settleClientHostedRowHydration()
    })
    .catch((error: unknown) => {
      if (disposed) {
        return
      }
      console.error('Failed to hydrate client-hosted browser rows:', error)
      settleClientHostedRowHydration()
    })

  // Subscribe before the snapshot so in-flight viewport claims replay after hydration.
  if (!isRuntimeEnvironmentActive()) {
    void window.api.runtime
      .getTerminalFitOverrides()
      .then((overrides) => {
        if (disposed) {
          return
        }
        hydrateOverrides(overrides)
        fitStateHydrated = true
        applyPendingFitEvents()
      })
      .catch((error: unknown) => {
        if (disposed) {
          return
        }
        console.error('Failed to hydrate terminal viewport state:', error)
        fitStateHydrated = true
        applyPendingFitEvents()
      })
  }

  return () => {
    disposed = true
    pendingFitEvents.length = 0
    pendingClientHostedRowEvents.length = 0
  }
}
