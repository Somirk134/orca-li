import type { SharedControlReconnectScheduler } from './remote-runtime-shared-control-reconnect'
import { RemoteRuntimeClientError } from '../remote-runtime-client-error'
import { remoteRuntimeUnavailableError } from '../requests/remote-runtime-request-frames'
import {
  RUNTIME_IDLE_STOPPED_ERROR_CODE,
  RUNTIME_IDLE_STOPPED_MESSAGE
} from '../orcad-lifecycle/orcad-idle-stop-signal'
import type { RemoteRuntimeSharedControlConnectionOptions } from './remote-runtime-shared-control-types'

type HoldOptions = Pick<
  RemoteRuntimeSharedControlConnectionOptions,
  'isManuallyDisconnected' | 'isIdleStopped'
>

/** Hold retries while the server is manually disconnected or stopped idle. */
export async function prepareRetryHold(options: HoldOptions): Promise<() => boolean> {
  return () => (options.isManuallyDisconnected?.() ?? false) || (options.isIdleStopped?.() ?? false)
}

/** Refuse opens after intentional close or idle stop. */
export async function prepareOpenRefusal(
  intentionallyClosed: boolean,
  options: HoldOptions
): Promise<() => RemoteRuntimeClientError | null> {
  return () => {
    if (intentionallyClosed) {
      return remoteRuntimeUnavailableError()
    }
    if (options.isIdleStopped?.()) {
      return new RemoteRuntimeClientError(
        RUNTIME_IDLE_STOPPED_ERROR_CODE,
        RUNTIME_IDLE_STOPPED_MESSAGE
      )
    }
    return null
  }
}

export function schedulePreparedControlRetry(
  options: RemoteRuntimeSharedControlConnectionOptions,
  args: {
    current: () => boolean
    subscriptionCount: () => number
    reconnect: SharedControlReconnectScheduler
    open: () => void
    publish: () => void
  }
): void {
  void prepareRetryHold(options)
    .then((held) => {
      if (!args.current()) {
        return
      }
      args.reconnect.scheduleAfterSocketClose({
        intentionallyClosed: false,
        manuallyDisconnected: held(),
        capabilityPaused: options.isCapabilityPaused?.() ?? false,
        subscriptionCount: args.subscriptionCount(),
        open: args.open
      })
      args.publish()
    })
    .catch(() => {})
}
