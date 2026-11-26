import type { ChatTranslationApi } from '../../../../../shared/chat-translation/chat-translation-types'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'

export function createHostChatTranslationSettingsApi(owner: {
  environmentId: string
  pairingRevision: number
}): Pick<ChatTranslationApi, 'getConfig' | 'configure'> {
  const target = { kind: 'environment' as const, environmentId: owner.environmentId }
  const options = {
    timeoutMs: 15_000,
    expectedEnvironmentPairingRevision: owner.pairingRevision
  }
  return {
    getConfig: () => callRuntimeRpc(target, 'chatTranslation.getConfig', undefined, options),
    configure: (input) => callRuntimeRpc(target, 'chatTranslation.configure', input, options)
  }
}
