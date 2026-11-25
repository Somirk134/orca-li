import type { NativeChatBlock } from '../../native-chat/native-chat-types'

export function assistantProse(blocks: readonly NativeChatBlock[]): string {
  return blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n')
}
