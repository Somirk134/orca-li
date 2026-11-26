export type ChatTranslationLanguage = 'en' | 'zh'

export type ChatTranslationConfig = {
  endpoint: string
  model: string
  hasApiKey: boolean
}

export type ChatTranslationConfigInput = {
  endpoint: string
  model: string
  /** Omitted keeps the saved key, empty clears it. */
  apiKey?: string
}

export type ChatTranslationRequest = {
  text: string
  targetLanguage: ChatTranslationLanguage
}

export type ChatTranslationResult = { text: string }

export type ChatTranslationProvenance = {
  originalText: string
  submittedText: string
}

export type ChatTranslationApi = {
  getConfig: () => Promise<ChatTranslationConfig>
  configure: (input: ChatTranslationConfigInput) => Promise<ChatTranslationConfig>
  translate: (input: ChatTranslationRequest) => Promise<ChatTranslationResult>
}
