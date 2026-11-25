import { z } from 'zod'

export const browserExtensionsBannerSchema = z.enum([
  'none',
  'plain_bring',
  'colored_bring',
  'plain_everyday',
  'colored_everyday'
])
export type BrowserExtensionsBanner = z.infer<typeof browserExtensionsBannerSchema>
export type BrowserExtensionsBannerLook = Exclude<BrowserExtensionsBanner, 'none'>

export const browserExtensionsBannerAssignmentSchema = z.object({
  banner: browserExtensionsBannerSchema,
  assignedAt: z.number().int().positive(),
  hadExtensions: z.boolean()
})
export type BrowserExtensionsBannerAssignment = z.infer<
  typeof browserExtensionsBannerAssignmentSchema
>

export type BrowserExtensionsBannerAssignmentReply =
  | { status: 'active'; banner: BrowserExtensionsBanner }
  /** No assignment applies here; the banner uses its default look. */
  | { status: 'not_enrolled' }
  /** Nothing was written; a later request is evaluated afresh. */
  | { status: 'not_ready' }
  /** Held until the next launch. */
  | { status: 'deferred' }

/** The banner an install follows, or undefined while none is in effect. */
export function activeBrowserExtensionsBanner(
  saved: BrowserExtensionsBannerAssignment | undefined
): BrowserExtensionsBanner | undefined {
  if (!saved) {
    return undefined
  }
  // Why checked here: settings arrive unparsed in windows, and an unknown value must not pick a look.
  return browserExtensionsBannerSchema.options.includes(saved.banner) ? saved.banner : undefined
}

export function browserExtensionsBannerStyle(look: BrowserExtensionsBannerLook): {
  coloredIcons: boolean
  copy: 'bring' | 'everyday'
} {
  return {
    coloredIcons: look === 'colored_bring' || look === 'colored_everyday',
    copy: look === 'plain_everyday' || look === 'colored_everyday' ? 'everyday' : 'bring'
  }
}
