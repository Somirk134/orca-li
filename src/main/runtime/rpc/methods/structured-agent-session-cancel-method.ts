import { defineMethod } from '../core'

import { CancelParams } from '../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-params'
import {
  requireStructuredCleanupHost,
  structuredCallerFor as callerFor
} from './structured-sessions/creation/structured-agent-session-gate'

/** Stops a turn in the caller's accessible session. */
export const STRUCTURED_AGENT_SESSION_CANCEL_METHOD = defineMethod({
  name: 'agentSession.cancel',
  permission: 'workspace',
  params: CancelParams,
  handler: async (params, ctx) => {
    return requireStructuredCleanupHost(ctx).cancel(callerFor(ctx), params)
  }
})
