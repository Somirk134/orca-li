import { z } from 'zod'

export const ChatTranslationProvenanceSchema = z.object({
  originalText: z.string().max(40000),
  submittedText: z.string().max(256 * 1024)
})
