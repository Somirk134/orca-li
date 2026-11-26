import { ipcMain } from 'electron'
import {
  ChatTranslationConfigureParams,
  ChatTranslationTranslateParams
} from '../../shared/rpc-contract/chat-translation/chat-translation-params'
import { getChatTranslationService } from '../chat-translation/chat-translation-service'
import type { Store } from '../persistence/loading-store/store'
import { isTrustedUIRenderer } from './ui'

export function registerChatTranslationHandlers(store: Store): void {
  const service = () => getChatTranslationService(store.getProfileStorageDirectory())

  ipcMain.handle('chatTranslation:getConfig', (event) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return service().getConfig()
  })
  ipcMain.handle('chatTranslation:configure', (event, input: unknown) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return service().configure(ChatTranslationConfigureParams.parse(input))
  })
  ipcMain.handle('chatTranslation:translate', (event, input: unknown) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return service().translate(ChatTranslationTranslateParams.parse(input))
  })
}
