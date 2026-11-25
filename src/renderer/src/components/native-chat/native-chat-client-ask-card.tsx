import type { NativeChatTextBlock } from '../../../../shared/native-chat/native-chat-types'
import { ClientAskCardSchema } from '../../../../shared/orchestration/mailbox/client-ask-card'
import { NativeChatClientAskRequestCard } from './NativeChatClientAskRequestCard'

export function nativeChatClientAskCard(
  block: NativeChatTextBlock,
  messageId: string,
  timestamp: number | null
): React.JSX.Element | null {
  const result = ClientAskCardSchema.safeParse(block.botRequest)
  return result.success ? (
    <NativeChatClientAskRequestCard
      card={result.data}
      client={result.data.client}
      cardId={messageId}
      timestamp={timestamp}
    />
  ) : null
}
