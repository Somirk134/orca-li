import { useSyncExternalStore } from 'react'
import type { AgentMessageSource } from '../../../../shared/agent-session/journal/agent-session-message-source'
function mailNoticeMessageIds(from: AgentMessageSource | undefined): readonly string[] {
  return from?.orchestration?.message === 'mail-notice'
    ? from.orchestration.messages.map((message) => message.messageId)
    : []
}

const folded = new Set<string>()
const listeners = new Set<() => void>()

export function foldClientAskMail(ids: readonly string[]): void {
  const fresh = ids.filter((id) => !folded.has(id))
  if (fresh.length === 0) {
    return
  }
  for (const id of fresh) {
    folded.add(id)
  }
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether every message a mail notice points at is shown on a request card. */
export function useFoldedIntoClientAsk(from: AgentMessageSource | undefined): boolean {
  const mail = mailNoticeMessageIds(from)
  // The row's own answer is the snapshot, so a fold elsewhere re-renders no other row.
  return useSyncExternalStore(
    subscribe,
    () => mail.length > 0 && mail.every((messageId) => folded.has(messageId))
  )
}
