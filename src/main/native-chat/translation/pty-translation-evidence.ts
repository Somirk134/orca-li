import { createHash } from 'node:crypto'
import type { ChatTranslationProvenance } from '../../../shared/chat-translation/chat-translation-types'
import type { NativeChatMessage } from '../../../shared/native-chat/native-chat-types'
import type { NativeChatPtyTranslationSettle } from '../../../shared/native-chat/translation/native-chat-pty-translation'

export type PtyTranslationOwner = {
  scope: string
  agent: string
  sessionId: string
  transcriptPath: string
  paneKey: string
  workspaceId: string
  terminal: string
  ptyId: string
  incarnation: string
}
export type PtyTranslationRow = {
  key: string
  order: number
  identity: string
  content: string | null
}
export type PtyTranslationEntry = {
  token: string
  owner: PtyTranslationOwner
  transcriptPath?: string
  translation: ChatTranslationProvenance
  content: string
  boundary: PtyTranslationRow | null
  createdAt: number
}
export type PtyTranslationOperation =
  | { action: 'prepare'; entry: PtyTranslationEntry }
  | { action: 'claim'; token: string; sequence: number; now: number }
  | ({ action: 'settle' } & NativeChatPtyTranslationSettle)
  | { action: 'enrich'; scope: string; rows: PtyTranslationRow[] }
  | { action: 'delete'; transcriptPaths: string[] }
export type PtyTranslationResult = {
  kind: 'pty-translation'
  owner?: PtyTranslationOwner
  patches?: { key: string; translation: ChatTranslationProvenance }[]
}

export const ptyTranslationDigest = (value: unknown): string =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function ptyTranslationContent(text: string, imagePaths: readonly string[]): string {
  return ptyTranslationDigest([text.replace(/\r\n/g, '\n').trim(), imagePaths])
}

export function ptyTranslationRow(message: NativeChatMessage): PtyTranslationRow | null {
  if (!Number.isSafeInteger(message.transcriptOrder) || message.transcriptOrder! < 0) {
    return null
  }
  const images = message.blocks.filter((block) => block.type === 'image-ref')
  const supported = message.blocks.every(
    (block) =>
      block.type === 'text' || (block.type === 'image-ref' && Boolean(block.path) && !block.url)
  )
  return {
    key: ptyTranslationDigest([message.id, message.transcriptOrder]),
    order: message.transcriptOrder!,
    identity: ptyTranslationDigest([message.id, message.role, message.blocks]),
    content:
      message.role === 'user' && supported
        ? ptyTranslationContent(
            message.blocks
              .flatMap((block) => (block.type === 'text' ? [block.text] : []))
              .join('\n'),
            images.flatMap((block) => (block.path ? [block.path] : []))
          )
        : null
  }
}
