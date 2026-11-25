import type { RemoteRuntimePassthroughSocket } from '../../../shared/remote-runtime/remote-runtime-passthrough-socket'
import type { RuntimeCapability } from '../../../shared/remote-runtime/protocol/protocol-version'
import { RemoteRuntimeClientError } from '../../../shared/remote-runtime/remote-runtime-client-error'
import type { MobileDesktopRelayHost, MobileDesktopRelayHosts } from './mobile-desktop-relay-hosts'
import { RelayedPhoneReplies } from './relayed-phone-frames'

const PHONE_RELAY_OPEN_BUDGET_MS = 27_000

export type OpenedRelayLink = {
  socket: RemoteRuntimePassthroughSocket
  hostToken: string
  host: MobileDesktopRelayHost
}

export type RelayedPhone = {
  connectionId: string
  deviceId: string
  deviceToken: string
  clientCapabilities: () => readonly RuntimeCapability[]
  reply: (frame: string) => void
  sendBinary: (bytes: Uint8Array<ArrayBufferLike>) => boolean | void
}

export class RelayLink {
  readonly abortController = new AbortController()
  readonly replies: RelayedPhoneReplies
  readonly opened: Promise<OpenedRelayLink>

  constructor(
    readonly environmentId: string,
    readonly phone: RelayedPhone,
    allocateStreamId: () => number,
    open: (link: RelayLink) => Promise<OpenedRelayLink>
  ) {
    this.replies = new RelayedPhoneReplies(allocateStreamId)
    this.opened = open(this)
  }

  /** One deadline covers server preparation, grant sync and socket connection. */
  readonly setup = relaySetupDeadline(PHONE_RELAY_OPEN_BUDGET_MS)

  async prepare(
    hosts: Pick<MobileDesktopRelayHosts, 'resolve' | 'userDisconnects'>,
    openingMethod: string
  ): Promise<MobileDesktopRelayHost | null> {
    const disconnects = hosts.userDisconnects?.(this.environmentId)
    // Ended links must stop preparing their server connection.
    const host = await hosts.resolve(this.environmentId, openingMethod, this.abortController.signal)
    this.abortController.signal.throwIfAborted()
    if (hosts.userDisconnects?.(this.environmentId) !== disconnects) {
      throw unavailable('The server was disconnected on this computer.')
    }
    return host
  }
}

export function linkKey(connectionId: string, environmentId: string): string {
  return `${connectionId}\0${environmentId}`
}

export function unavailable(message: string): RemoteRuntimeClientError {
  return new RemoteRuntimeClientError('remote_runtime_unavailable', message)
}

export function relayError(error: unknown, fallback: string): RemoteRuntimeClientError {
  return error instanceof RemoteRuntimeClientError ? error : unavailable(fallback)
}

/** A phone's refusal reply for a relayed request. */
export function failure(id: string, code: string, message: string): string {
  return JSON.stringify({ id, ok: false, error: { code, message }, _meta: { runtimeId: null } })
}

/** One deadline for everything a link does after its server is prepared (grant sync, then the
 *  socket), so a phone's request is answered within its own deadline. */
export function relaySetupDeadline(budgetMs: number): {
  within: <T>(step: Promise<T>) => Promise<T>
  remaining: () => number
} {
  const deadline = Date.now() + budgetMs
  const remaining = (): number => Math.max(0, deadline - Date.now())
  return {
    remaining,
    within: async (step) => {
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        return await Promise.race([
          step,
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(
              () => reject(unavailable('The server did not answer in time.')),
              remaining()
            )
          })
        ])
      } finally {
        clearTimeout(timer)
      }
    }
  }
}
