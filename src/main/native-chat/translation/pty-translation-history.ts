import { subscribeNativeChatTranscript } from '../transcript-watch'
import type { NativeChatMessage } from '../../../shared/native-chat/native-chat-types'
import type {
  SubscribeNativeChatTranscriptArgs,
  NativeChatTranscriptSubscription
} from '../transcript-watching/transcript-watch-contract'
import { resolveSessionFilePath } from '../session-file-resolver'
import { ptyTranslationRow, type PtyTranslationOwner } from './pty-translation-evidence'
import { transcriptScope } from './pty-translation-transcript-scope'
import type { Runtime, TranslationRecords } from './pty-translation-runtime'

const historyListeners = new WeakMap<
  TranslationRecords,
  Set<{ agent: string; sessionId: string; refresh: () => void }>
>()

export function refreshPtyTranslationHistory(
  records: TranslationRecords,
  owner: PtyTranslationOwner
): void {
  for (const listener of historyListeners.get(records) ?? []) {
    if (listener.agent === owner.agent && listener.sessionId === owner.sessionId) {
      listener.refresh()
    }
  }
}

export async function enrichPtyTranslationMessages(
  runtime: Pick<Runtime, 'openAgentSessionRecordStore'>,
  args: Pick<SubscribeNativeChatTranscriptArgs, 'agent' | 'sessionId' | 'transcriptPath'>,
  messages: NativeChatMessage[],
  capturedRecords?: TranslationRecords
): Promise<NativeChatMessage[]> {
  if (messages.length === 0) {
    return messages
  }
  try {
    const path = await resolveSessionFilePath(args.agent, args.sessionId, args)
    if (!path) {
      return messages
    }
    const records = capturedRecords ?? (await runtime.openAgentSessionRecordStore())
    const scope = await transcriptScope(records.hostId, args.agent, args.sessionId, path)
    const rows = messages.slice(-2000).flatMap((message) => {
      const row = ptyTranslationRow(message)
      return row ? [row] : []
    })
    const result = await records.ptyTranslation({ action: 'enrich', scope, rows })
    const patches = new Map(result.patches?.map((patch) => [patch.key, patch.translation]))
    return messages.map((message) => {
      const row = ptyTranslationRow(message)
      const translation = row ? patches.get(row.key) : undefined
      return translation ? { ...message, translation } : message
    })
  } catch {
    return messages
  }
}

/** Serialize enrichment with delivery so a slower snapshot cannot overtake its append. */
export async function subscribePtyTranslationHistory(
  runtime: Pick<Runtime, 'openAgentSessionRecordStore'>,
  args: SubscribeNativeChatTranscriptArgs,
  signal?: AbortSignal
): Promise<NativeChatTranscriptSubscription> {
  if (!args.sourceOrder) {
    return subscribeNativeChatTranscript(args, signal)
  }
  const records = await runtime.openAgentSessionRecordStore().catch(() => null)
  if (!records) {
    return subscribeNativeChatTranscript(args, signal)
  }
  let recent: NativeChatMessage[] = []
  let delivered = new Map<string, string | undefined>()
  let lane = Promise.resolve()
  let closed = false
  let hasSnapshot = false
  const active = () => !closed && !signal?.aborted
  const enqueue = (run: () => Promise<void>) => {
    lane = lane
      .then(async () => {
        if (active()) {
          await run()
        }
      })
      .catch(() => {})
  }
  const remember = (messages: NativeChatMessage[]) => {
    delivered = new Map(
      messages.map((message) => [message.id, JSON.stringify(message.translation)])
    )
  }
  const enrich = () => enrichPtyTranslationMessages(runtime, args, recent, records)
  const changedMetadata = (messages: NativeChatMessage[]) =>
    messages.filter(
      (message) =>
        delivered.has(message.id) &&
        delivered.get(message.id) !== JSON.stringify(message.translation)
    )
  const listener = {
    agent: args.agent,
    sessionId: args.sessionId,
    refresh: () =>
      enqueue(async () => {
        if (!hasSnapshot) {
          return
        }
        const enriched = await enrich()
        const changed = changedMetadata(enriched)
        remember(enriched)
        if (active() && changed.length) {
          args.onAppend(changed)
        }
      })
  }
  const listeners = historyListeners.get(records) ?? new Set()
  listeners.add(listener)
  historyListeners.set(records, listeners)
  const close = () => {
    closed = true
    listeners.delete(listener)
    signal?.removeEventListener('abort', close)
  }
  signal?.addEventListener('abort', close, { once: true })
  if (signal?.aborted) {
    close()
  }
  try {
    const subscription = await subscribeNativeChatTranscript(
      {
        ...args,
        onTranscriptPending: () =>
          enqueue(async () => {
            args.onTranscriptPending?.()
          }),
        onInitialSnapshot: (messages, more, offset, error, nextLifecycle) =>
          enqueue(async () => {
            recent = messages.slice(-2000)
            hasSnapshot = true
            const enriched = await enrichPtyTranslationMessages(runtime, args, messages, records)
            remember(enriched.slice(-2000))
            if (active()) {
              args.onInitialSnapshot?.(enriched, more, offset, error, nextLifecycle)
            }
          }),
        onReplace: (messages, more, offset, nextLifecycle) =>
          enqueue(async () => {
            recent = messages.slice(-2000)
            hasSnapshot = true
            const enriched = await enrichPtyTranslationMessages(runtime, args, messages, records)
            remember(enriched.slice(-2000))
            if (active()) {
              args.onReplace?.(enriched, more, offset, nextLifecycle)
            }
          }),
        onAppend: (messages, nextLifecycle) =>
          enqueue(async () => {
            const byId = new Map(recent.map((message) => [message.id, message]))
            for (const message of messages) {
              byId.set(message.id, message)
            }
            const combined = [...byId.values()]
            recent = combined.slice(-2000)
            const enriched = await enrichPtyTranslationMessages(runtime, args, combined, records)
            const appended = new Set(
              [...messages, ...changedMetadata(enriched)].map((message) => message.id)
            )
            remember(enriched.slice(-2000))
            if (active()) {
              args.onAppend(
                enriched.filter((message) => appended.has(message.id)),
                nextLifecycle
              )
            }
          })
      },
      signal
    )
    if (!active()) {
      subscription.unsubscribe()
    }
    if (!subscription.watching) {
      close()
    }
    return {
      ...subscription,
      unsubscribe: () => {
        close()
        subscription.unsubscribe()
      }
    }
  } catch (error) {
    close()
    throw error
  }
}
