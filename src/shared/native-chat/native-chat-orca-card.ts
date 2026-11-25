import type { NativeChatMessage } from './native-chat-types'

export function isNativeChatOrcaCard(message: NativeChatMessage): boolean {
  return message.agentStart === true || message.automationSaved !== undefined
}
