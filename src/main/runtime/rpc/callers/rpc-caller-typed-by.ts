import type { AgentJournalTypedBy } from '../../../../shared/agent-session/journal/agent-journal-typed-by'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { isAgentRpcCaller, type RpcCallerIdentity } from './rpc-caller-identity'

export function typedByOf(context: {
  caller?: RpcCallerIdentity | undefined
  runtime: Partial<Pick<OrcaRuntimeService, 'pairedDeviceTypist'>>
}): AgentJournalTypedBy | undefined {
  const { caller } = context
  if (isAgentRpcCaller(caller)) {
    return { by: 'agent' }
  }
  if (caller?.kind === 'desktop') {
    return { by: 'host' }
  }
  if (caller?.kind !== 'paired-device') {
    return undefined
  }
  const typist = context.runtime.pairedDeviceTypist?.(caller.deviceId)
  return { by: 'device', deviceId: caller.deviceId, ...typist }
}
