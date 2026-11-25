import type { AgentJournalRenderItem } from './agent-session/journal/agent-session-journal-types'
import { readAgentMessageSource } from './agent-session/journal/agent-session-message-source'
import { otherPersonTypistOf } from './agent-session/journal/agent-journal-typed-by'
import type { NativeChatMessage } from './native-chat/native-chat-types'

export function nativeChatMessageSenderFields(
  body: AgentJournalRenderItem['body'],
  role: NativeChatMessage['role']
): Pick<NativeChatMessage, 'from' | 'typedByOther'> {
  if (body.kind !== 'message' || role !== 'user') {
    return {}
  }
  const from = readAgentMessageSource(body.from)
  const typedByOther = from ? undefined : otherPersonTypistOf(body.typedBy)
  return { ...(from ? { from } : {}), ...(typedByOther ? { typedByOther } : {}) }
}
