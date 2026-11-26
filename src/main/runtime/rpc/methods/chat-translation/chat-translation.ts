import {
  ChatTranslationConfigureParams,
  ChatTranslationTranslateParams
} from '../../../../../shared/rpc-contract/chat-translation/chat-translation-params'
import { getChatTranslationService } from '../../../../chat-translation/chat-translation-service'
import type { RuntimeStore } from '../../../construction/runtime-store-contract'
import { defineMethod } from '../../core'

function getRuntimeChatTranslationService(store: RuntimeStore) {
  const profileDirectory = store.getProfileStorageDirectory?.()
  if (!profileDirectory) {
    throw new Error('Chat translation is not supported on this host.')
  }
  return getChatTranslationService(profileDirectory)
}

export const CHAT_TRANSLATION_METHODS = [
  defineMethod({
    name: 'chatTranslation.getConfig',
    permission: 'workspace',
    params: null,
    handler: async (_, { runtime }) =>
      getRuntimeChatTranslationService(runtime.requireStore()).getConfig()
  }),
  defineMethod({
    name: 'chatTranslation.configure',
    permission: 'accounts-admin',
    params: ChatTranslationConfigureParams,
    handler: async (input, { runtime }) =>
      getRuntimeChatTranslationService(runtime.requireStore()).configure(input)
  }),
  defineMethod({
    name: 'chatTranslation.translate',
    permission: 'workspace',
    params: ChatTranslationTranslateParams,
    handler: async (input, { runtime }) =>
      getRuntimeChatTranslationService(runtime.requireStore()).translate(input)
  })
] as const
