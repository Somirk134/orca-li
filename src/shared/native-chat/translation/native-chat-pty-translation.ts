import type { ChatTranslationProvenance } from '../../chat-translation/chat-translation-types'

export type NativeChatPtyTranslationPrepare = {
  paneKey: string
  agent: string
  ptyId?: string
  terminal?: string
  translation: ChatTranslationProvenance
  imagePaths: string[]
}

export type NativeChatPtyTranslationTicket = { token: string }
export type NativeChatPtyTranslationWrite = { token: string; sequence: number; data: string }
export type NativeChatPtyTranslationSettle = {
  token: string
  outcome: 'submitted' | 'uncertain' | 'not-submitted'
}
export type NativeChatPtyTranslationApi = {
  preparePtyTranslation?: (
    input: NativeChatPtyTranslationPrepare
  ) => Promise<NativeChatPtyTranslationTicket>
  writePtyTranslation?: (input: NativeChatPtyTranslationWrite) => Promise<boolean>
  settlePtyTranslation?: (input: NativeChatPtyTranslationSettle) => Promise<void>
}
