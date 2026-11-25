import * as z from 'zod'
import { browserExtensionsBannerAssignmentSchema } from '../browser/extensions/browser-extensions-banner'

export type ChatUiLaunchTipTargeting =
  | { mode: 'all' }
  | { mode: 'eligible-harnesses'; eligible: boolean }
  | { mode: 'not-switched'; eligible: boolean }

export type ChatUiLaunchTipCohort =
  | 'control'
  | 'treatment'
  | 'treatment-live-switch'
  | 'treatment-swapped-buttons'
  | 'treatment-center'

export const featureEducationSettingsSchema = z.object({
  onboardingLanguageCohort: z.enum(['control', 'treatment']).optional().catch(undefined),
  chatUiLaunchTipCohort: z
    .enum([
      'control',
      'treatment',
      'treatment-live-switch',
      'treatment-swapped-buttons',
      'treatment-center'
    ])
    .optional()
    .catch(undefined),
  chatUiLaunchTipRolloutCohort: z.enum(['control', 'treatment']).optional().catch(undefined),
  chatUiLaunchTipButtonEmphasis: z.enum(['normal', 'swapped']).optional().catch(undefined),
  chatUiLaunchTipTargeting: z
    .discriminatedUnion('mode', [
      z.object({ mode: z.literal('all') }),
      z.object({ mode: z.literal('eligible-harnesses'), eligible: z.boolean() }),
      z.object({ mode: z.literal('not-switched'), eligible: z.boolean() })
    ])
    .optional()
    .catch(undefined),
  browserExtensionsBanner: browserExtensionsBannerAssignmentSchema.optional().catch(undefined)
})
export type FeatureEducationSettings = z.infer<typeof featureEducationSettingsSchema>
