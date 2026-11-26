import { ChatTranslationProvenanceSchema } from '../../chat-translation/chat-translation-provenance'
import { z } from 'zod'
import type { AgentType } from '../../agent-status/contracts/agent-status-types'

// Expose the same transcript readers over RPC for paired mobile/web native chat.

export const NativeChatSession = z.object({
  agent: z
    .unknown()
    .transform((v) => (typeof v === 'string' ? v : ''))
    .pipe(z.string().min(1, 'Missing agent'))
    .transform((v) => v as AgentType),
  sessionId: z
    .unknown()
    .transform((v) => (typeof v === 'string' ? v : ''))
    .pipe(z.string().min(1, 'Missing session id')),
  // Clamp history windows so paging past the cap stops cleanly instead of failing “load earlier”.
  limit: z
    .number()
    .int()
    .positive()
    .transform((value) => Math.min(value, MOBILE_NATIVE_CHAT_MAX_WINDOW))
    .optional(),
  // Use the same cleanup token for registration/unsubscribe; absent retains legacy agent:sessionId keys.
  subscriptionId: z.string().min(1).optional(),
  // Hook transcript paths locate files when provider session IDs no longer name them; optional for old clients.
  transcriptPath: z.string().min(1).optional(),
  // Gate pending snapshots: legacy clients mistake them for settled empty history and overwrite retention/unblock drafts.
  capabilities: z
    .object({
      transcriptPending: z.literal(1).optional(),
      transcriptSourceOrder: z.literal(1).optional()
    })
    .optional(),
  beforeOffset: z.number().int().nonnegative().optional(),
  // The newest row the client holds; a value this host can't read means no resume, not a failed subscribe.
  resumeAfter: z
    .object({
      id: z.string().min(1),
      transcriptOrder: z.number(),
      timestamp: z.number().nullable()
    })
    .optional()
    .catch(undefined)
})

export type NativeChatResumePoint = NonNullable<z.infer<typeof NativeChatSession>['resumeAfter']>

export const NativeChatUnsubscribe = z.object({
  subscriptionId: z.string().min(1).optional()
})

export const MOBILE_NATIVE_CHAT_MAX_WINDOW = 2000

const PtyTranslationToken = z.string().uuid()
export const NativeChatPtyTranslationPrepareParams = z
  .object({
    paneKey: z.string().min(1).max(1024),
    agent: z.string().min(1).max(80),
    ptyId: z.string().min(1).max(1024).optional(),
    terminal: z.string().min(1).max(1024).optional(),
    translation: ChatTranslationProvenanceSchema,
    imagePaths: z.array(z.string().min(1).max(32768)).max(32)
  })
  .strict()
  .refine((value) => Boolean(value.ptyId) !== Boolean(value.terminal), {
    message: 'An exact execution owner is required.'
  })
  .refine(
    (value) =>
      value.translation.submittedText.trim().length > 0 &&
      !value.translation.submittedText.trimStart().startsWith('/'),
    {
      message: 'A translated message is required.'
    }
  )
export const NativeChatPtyTranslationWriteParams = z
  .object({
    token: PtyTranslationToken,
    sequence: z.number().int().min(0).max(128),
    data: z
      .string()
      .min(1)
      .max(1024 * 1024)
  })
  .strict()
export const NativeChatPtyTranslationSettleParams = z
  .object({
    token: PtyTranslationToken,
    outcome: z.enum(['submitted', 'uncertain', 'not-submitted'])
  })
  .strict()
