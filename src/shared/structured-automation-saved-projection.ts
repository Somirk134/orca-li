import type { AgentJournalRenderItem } from './agent-session/journal/agent-session-journal-types'
import { agentJournalItemRowOrigin } from './agent-session/journal/agent-session-journal-position'
import { agentJournalLinkageFields } from './agent-session/journal/agent-session-journal-producer'
import type { NativeChatMessage } from './native-chat/native-chat-types'
import { projectStructuredAgentStartItem } from './native-chat/transcript/messages/structured-agent-start-projection'

export function projectAutomationSavedItem(item: AgentJournalRenderItem): NativeChatMessage | null {
  if (item.body.kind !== 'automation-saved') {
    return null
  }
  const { change, automation } = item.body
  return {
    ...agentJournalItemRowOrigin(item),
    ...agentJournalLinkageFields(item),
    role: 'system',
    blocks: [],
    automationSaved: { change, automation }
  }
}

export function projectStructuredOrcaCardItem(
  item: AgentJournalRenderItem
): NativeChatMessage | null {
  return projectAutomationSavedItem(item) ?? projectStructuredAgentStartItem(item)
}
