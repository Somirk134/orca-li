import { z } from 'zod'

export const ChatTranslationConfigureParams = z.object({
  endpoint: z.string().max(4096),
  model: z.string().max(200),
  apiKey: z.string().max(8192).optional()
})

export const ChatTranslationTranslateParams = z.object({
  text: z.string().max(40000),
  targetLanguage: z.enum(['en', 'zh'])
})
