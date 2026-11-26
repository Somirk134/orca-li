import type {
  ChatTranslationApi,
  ChatTranslationConfig,
  ChatTranslationResult
} from '../../../../../shared/chat-translation/chat-translation-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'

export function createWebChatTranslationApi(): ChatTranslationApi {
  return {
    getConfig: () => callRuntimeResult<ChatTranslationConfig>('chatTranslation.getConfig'),
    configure: (input) =>
      callRuntimeResult<ChatTranslationConfig>('chatTranslation.configure', input),
    translate: (input) =>
      callRuntimeResult<ChatTranslationResult>('chatTranslation.translate', input, 60000)
  }
}
