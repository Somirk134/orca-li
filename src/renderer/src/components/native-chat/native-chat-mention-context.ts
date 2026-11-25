import { createContext } from 'react'
import type { NativeChatAgentMention } from './composer/native-chat-composer-types'

export const NativeChatMentionContext = createContext<readonly NativeChatAgentMention[]>([])
