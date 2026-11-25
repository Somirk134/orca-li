import type { AgentSessionAutoReviewApprovalResult } from '../../../../../../shared/agent-session/requests/approvals/agent-session-auto-review-approval'
import { AutoReviewApprovalParams } from '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-auto-review-params'
import { defineMethod } from '../../../core'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'

export const STRUCTURED_AGENT_SESSION_AUTO_REVIEW_METHODS = [
  defineMethod({
    name: 'agentSession.approveAutoReviewDenial',
    permission: 'workspace',
    params: AutoReviewApprovalParams,
    // Only this computer's own Orca window may approve. CLI and paired clients can be agents.
    handler: async ({ sessionId, itemId }, ctx): Promise<AgentSessionAutoReviewApprovalResult> => {
      if (ctx.caller?.kind !== 'desktop') {
        return { status: 'refused' }
      }
      const host = await requireInstalledStructuredHost(ctx, sessionId)
      return host.approveAutoReviewDenial(sessionId, itemId)
    }
  })
]
