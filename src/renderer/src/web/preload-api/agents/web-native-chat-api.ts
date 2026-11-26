import type { NativeChatPtyTranslationTicket } from '../../../../../shared/native-chat/translation/native-chat-pty-translation'
import { unwrapRuntimeRpcResult } from '../../../runtime/rpc/calls/runtime-rpc-result'
import type {
  NativeChatApi,
  NativeChatAppendedMessages
} from '../../../../../preload/api/native-chat/native-chat-api'
import { buildNativeChatUnsubscribe } from '../../../../../shared/native-chat/transcript/streaming/native-chat-stream-unsubscribe'
import {
  parseRuntimeNativeChatReadSessionResult,
  parseRuntimeNativeChatTurnLifecycle
} from '@/components/native-chat/session/terminal/read/native-chat-runtime-contract'
import { translate } from '@/i18n/i18n'
import { callEnvironmentEnvelope, callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import {
  getClientForEnvironment,
  requireActiveEnvironmentOrNull,
  requireActiveEnvironment
} from '../../runtime/client/web-runtime-session'

export function createWebNativeChatApi(): NativeChatApi {
  const tickets = new Map<string, { id: string; revision: number; runtimeId: string }>()
  return {
    preparePtyTranslation: async (input) => {
      const environment = requireActiveEnvironment()
      const revision = environment.pairingRevision ?? environment.createdAt
      const status = await callEnvironmentEnvelope(
        environment.id,
        'status.get',
        undefined,
        15_000,
        revision
      )
      unwrapRuntimeRpcResult(status)
      const runtimeId = status._meta?.runtimeId
      if (!runtimeId) {
        throw new Error('This host cannot verify reviewed sends. Your draft has been kept.')
      }
      const ticket = unwrapRuntimeRpcResult(
        await callEnvironmentEnvelope<NativeChatPtyTranslationTicket>(
          environment.id,
          'nativeChat.preparePtyTranslation',
          input,
          15_000,
          revision,
          runtimeId
        )
      )
      if (tickets.size >= 256) {
        tickets.delete(tickets.keys().next().value!)
      }
      tickets.set(ticket.token, { id: environment.id, revision, runtimeId })
      return ticket
    },
    writePtyTranslation: async (input) => {
      const owner = tickets.get(input.token)
      const active = requireActiveEnvironmentOrNull()
      if (
        !owner ||
        active?.id !== owner.id ||
        (active.pairingRevision ?? active.createdAt) !== owner.revision
      ) {
        throw new Error('The execution host changed. Review the draft again.')
      }
      return unwrapRuntimeRpcResult(
        await callEnvironmentEnvelope<boolean>(
          owner.id,
          'nativeChat.writePtyTranslation',
          input,
          15_000,
          owner.revision,
          owner.runtimeId
        )
      )
    },
    settlePtyTranslation: async (input) => {
      const owner = tickets.get(input.token)
      if (!owner) {
        throw new Error('The reviewed send is unavailable.')
      }
      tickets.delete(input.token)
      unwrapRuntimeRpcResult(
        await callEnvironmentEnvelope(
          owner.id,
          'nativeChat.settlePtyTranslation',
          input,
          15_000,
          owner.revision,
          owner.runtimeId
        )
      )
    },
    // The full output stays on the host that ran the agent; the web client shows the message.
    getConversationNameFailureOutput: async () => null,
    readSession: async (agent, sessionId, limit, transcriptPath, options) =>
      parseRuntimeNativeChatReadSessionResult(
        await callRuntimeResult<unknown>('nativeChat.readSession', {
          agent,
          sessionId,
          limit,
          transcriptPath,
          beforeOffset: options?.beforeOffset,
          capabilities: { transcriptSourceOrder: 1 }
        })
      ),
    subscribe: (args, onFrame) => {
      // No paired runtime yet: return a no-op teardown so the chat view mounts cleanly; only the not-paired case is swallowed.
      const environment = requireActiveEnvironmentOrNull()
      if (!environment) {
        onFrame({
          type: 'snapshot',
          messages: [],
          hasMore: false,
          error: translate(
            'components.native-chat.state.pairHost',
            'Pair a host to view agent chat history.'
          )
        })
        return () => {}
      }
      let handle: { unsubscribe: () => void } | null = null
      let cancelled = false
      let receivedInitial = false
      void getClientForEnvironment(environment)
        .subscribe(
          'nativeChat.subscribe',
          {
            agent: args.agent,
            sessionId: args.sessionId,
            subscriptionId: args.subscriptionId,
            transcriptPath: args.transcriptPath,
            limit: args.limit,
            capabilities: { transcriptPending: 1, transcriptSourceOrder: 1 }
          },
          {
            onResponse: (response) => {
              if (cancelled) {
                return
              }
              if (!response.ok) {
                if (!receivedInitial) {
                  receivedInitial = true
                  onFrame({
                    type: 'snapshot',
                    messages: [],
                    hasMore: false,
                    error: response.error.message
                  })
                }
                return
              }
              const result = response.result as {
                type?: string
                messages?: NativeChatAppendedMessages
                hasMore?: boolean
                error?: string
                lifecycle?: unknown
                pending?: boolean
              }
              const lifecycle = parseRuntimeNativeChatTurnLifecycle(result?.lifecycle)
              // No transcript behind this window yet — forwarded so the view can stop spinning, but it is not the settled initial read.
              const pending = result?.pending === true
              if (
                (result?.type === 'appended' ||
                  result?.type === 'snapshot' ||
                  result?.type === 'replacement') &&
                Array.isArray(result.messages)
              ) {
                if (!receivedInitial) {
                  if (!pending) {
                    receivedInitial = true
                  }
                  onFrame({
                    type: 'snapshot',
                    messages: result.messages,
                    hasMore: result.hasMore ?? result.messages.length >= (args.limit ?? 300),
                    ...(result.error ? { error: result.error } : {}),
                    ...(lifecycle ? { lifecycle } : {}),
                    ...(pending ? { pending: true } : {})
                  })
                } else if (result.type === 'snapshot') {
                  onFrame({
                    type: 'snapshot',
                    messages: result.messages,
                    hasMore: result.hasMore ?? false,
                    ...(result.error ? { error: result.error } : {}),
                    ...(lifecycle ? { lifecycle } : {}),
                    ...(pending ? { pending: true } : {})
                  })
                } else {
                  onFrame(
                    result.type === 'replacement'
                      ? {
                          type: 'replacement',
                          messages: result.messages,
                          hasMore: result.hasMore ?? false,
                          ...(lifecycle ? { lifecycle } : {})
                        }
                      : {
                          type: 'appended',
                          messages: result.messages,
                          ...(lifecycle ? { lifecycle } : {})
                        }
                  )
                }
              } else if (!receivedInitial) {
                // Unknown ok payloads otherwise never set receivedInitial, leaving the view loading forever.
                receivedInitial = true
                onFrame({
                  type: 'snapshot',
                  messages: [],
                  hasMore: false,
                  ...(result?.error ? { error: result.error } : {})
                })
              }
            }
          },
          {
            // Unsubscribe reaps the watcher on view toggle; pane tokens prevent cross-pane teardown.
            buildUnsubscribe: () =>
              buildNativeChatUnsubscribe(args.agent, args.sessionId, args.subscriptionId)
          }
        )
        .then((h) => {
          if (cancelled) {
            h.unsubscribe()
          } else {
            handle = h
          }
        })
        .catch((err: unknown) => {
          if (!cancelled && !receivedInitial) {
            receivedInitial = true
            onFrame({
              type: 'snapshot',
              messages: [],
              hasMore: false,
              error: err instanceof Error ? err.message : String(err)
            })
          }
        })
      return () => {
        cancelled = true
        handle?.unsubscribe()
      }
    }
  }
}
