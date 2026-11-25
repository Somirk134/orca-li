import type { ReactNode } from 'react'
import { NativeChatMentionContext } from './native-chat-mention-context'
import type { NativeChatAgentMention } from './composer/native-chat-composer-types'

export function NativeChatComposerMentionsProvider({
  agents,
  children
}: {
  agents: readonly NativeChatAgentMention[]
  children: ReactNode
}): React.JSX.Element {
  return (
    <NativeChatMentionContext.Provider value={agents}>{children}</NativeChatMentionContext.Provider>
  )
}
