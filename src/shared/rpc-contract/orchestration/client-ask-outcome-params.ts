import { z } from 'zod'
import { requiredString } from '../rpc-param-primitives'

export const ClientAskOutcomeParams = z.object({
  messageId: requiredString('Missing messageId')
})
