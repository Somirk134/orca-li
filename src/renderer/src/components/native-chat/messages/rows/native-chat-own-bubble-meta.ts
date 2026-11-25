// Whether a row ends in the person's own bubble and its hover-only copy/time row, which keeps its
// height while invisible. Mirrors MessageRow's branches before NativeChatUserMessageRow: keep in step.
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import { deriveNativeChatRowContent } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-row-content'
import { nativeChatMessageRowBlocks } from './native-chat-message-row-words'

export function nativeChatRowEndsInOwnBubbleMeta(message: NativeChatMessage): boolean {
  if (message.role !== 'user' || message.from || message.automationSaved) {
    return false
  }
  const blocks = nativeChatMessageRowBlocks(message)
  if (blocks.some((block) => block.type === 'text' && block.providerFrame)) {
    return false
  }
  const { markdown, hasImages } = deriveNativeChatRowContent(blocks)
  // MessageRow draws nothing without words or images. The hover row shows a time or a copy
  // button, so an image-only prompt with no time has none (a rewind-only row just keeps its gap).
  if (markdown.length === 0 && !hasImages) {
    return false
  }
  return message.timestamp !== null || markdown.length > 0
}
