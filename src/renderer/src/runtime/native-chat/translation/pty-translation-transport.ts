import type {
  NativeChatPtyTranslationPrepare,
  NativeChatPtyTranslationSettle,
  NativeChatPtyTranslationTicket
} from '../../../../../shared/native-chat/translation/native-chat-pty-translation'
import { isRemoteRuntimePtyId } from '../../../../../shared/remote-runtime/remote-runtime-pty-id'
import { getRemoteRuntimePtyOwner } from '../../hosted-terminals/identity/remote-runtime-pty-owner'
import { callRuntimeRpc, callRuntimeRpcResponse } from '../../rpc/calls/runtime-rpc-call'
import { captureRuntimeEnvironmentRequestRevision } from '../../rpc/environment-revisions/runtime-environment-revision'

export async function prepareReviewedPtySend(
  ptyId: string,
  input: Omit<NativeChatPtyTranslationPrepare, 'ptyId' | 'terminal'>
) {
  const owner = getRemoteRuntimePtyOwner(ptyId)
  let sequence = 0
  if (owner) {
    const expectedEnvironmentPairingRevision = captureRuntimeEnvironmentRequestRevision(
      owner.target.environmentId
    )
    const prepared = await callRuntimeRpcResponse<NativeChatPtyTranslationTicket>(
      owner.target,
      'nativeChat.preparePtyTranslation',
      { ...input, terminal: owner.terminal },
      { expectedEnvironmentPairingRevision }
    )
    const expectedEnvironmentRuntimeId = prepared._meta?.runtimeId
    if (!expectedEnvironmentRuntimeId) {
      throw new Error('This host cannot verify reviewed sends. Your draft has been kept.')
    }
    const options = { expectedEnvironmentPairingRevision, expectedEnvironmentRuntimeId }
    return {
      write: (data: string) =>
        callRuntimeRpc<boolean>(
          owner.target,
          'nativeChat.writePtyTranslation',
          { token: prepared.result.token, sequence: sequence++, data },
          options
        ),
      settle: (outcome: NativeChatPtyTranslationSettle['outcome']) =>
        callRuntimeRpc<void>(
          owner.target,
          'nativeChat.settlePtyTranslation',
          { token: prepared.result.token, outcome },
          options
        )
    }
  }
  if (isRemoteRuntimePtyId(ptyId)) {
    throw new Error('The execution host cannot be verified. Your draft has been kept.')
  }
  const api = window.api.nativeChat
  if (!api.preparePtyTranslation || !api.writePtyTranslation || !api.settlePtyTranslation) {
    throw new Error('This host does not support durable reviewed sends. Your draft has been kept.')
  }
  const ticket = await api.preparePtyTranslation({ ...input, ptyId })
  const write = api.writePtyTranslation
  const settle = api.settlePtyTranslation
  return {
    write: (data: string) => write({ token: ticket.token, sequence: sequence++, data }),
    settle: (outcome: NativeChatPtyTranslationSettle['outcome']) =>
      settle({ token: ticket.token, outcome })
  }
}
