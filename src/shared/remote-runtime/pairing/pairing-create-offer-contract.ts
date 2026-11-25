import { z } from 'zod'

export const PAIRING_CREATE_OFFER_METHOD = 'pairing.createOffer'

export const PairingCreateOfferParamsSchema = z
  .object({
    scope: z.literal('runtime'),
    address: z.string().min(1).max(512).optional(),
    grantDesktopControl: z.boolean().optional(),
    rotate: z.boolean().optional(),
    /** The terminal `orca pair` ran in; one a paired client opened tags the offer with that client. */
    callerTerminalHandle: z.string().min(1).max(256).optional()
  })
  .strict()

export type PairingCreateOfferParams = z.infer<typeof PairingCreateOfferParamsSchema>

export type PairingCreateOfferResult =
  | {
      available: true
      scope: 'runtime'
      pairingUrl: string
      endpoint: string
      deviceId: string
    }
  | { available: false; reason: string; guidance: string }
