import * as z from 'zod'
import {
  PAIRING_DEVICE_TOKEN_MAX_CHARACTERS,
  PAIRING_ENDPOINT_MAX_CHARACTERS,
  PAIRING_PUBLIC_KEY_MAX_CHARACTERS
} from './mobile-pairing-protocol-limits'
import { RuntimeHostDescriptorSchema } from '../host-status/runtime-host-descriptor'

export const PAIRING_OFFER_VERSION = 2
export const PairingOfferSchema = z.object({
  v: z.literal(PAIRING_OFFER_VERSION),
  endpoint: z.string().min(1).max(PAIRING_ENDPOINT_MAX_CHARACTERS),
  deviceToken: z.string().min(1).max(PAIRING_DEVICE_TOKEN_MAX_CHARACTERS),
  publicKeyB64: z.string().min(1).max(PAIRING_PUBLIC_KEY_MAX_CHARACTERS),
  pairedDeviceId: z.string().min(1).max(128).optional(),
  scope: z.enum(['mobile', 'runtime']).optional(),
  relay: z.never().optional(),
  hostDescriptor: RuntimeHostDescriptorSchema.optional().catch(undefined)
})

export type PairingOffer = z.infer<typeof PairingOfferSchema>
