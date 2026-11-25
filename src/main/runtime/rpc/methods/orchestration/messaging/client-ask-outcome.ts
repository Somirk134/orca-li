import { ClientAskOutcomeParams } from '../../../../../../shared/rpc-contract/orchestration/client-ask-outcome-params'
import { defineOrchestrationMethod } from '../access/orchestration-method-access'
import { readClientAskOutcome } from './client-ask-card'

export const CLIENT_ASK_OUTCOME_METHOD = defineOrchestrationMethod({
  name: 'orchestration.clientAskOutcome',
  permission: 'workspace',
  params: ClientAskOutcomeParams,
  access: { kind: 'reads', targets: { messageId: 'message' } },
  handler: ({ messageId }, { runtime }) =>
    readClientAskOutcome(runtime.getOrchestrationDb(), messageId)
})
