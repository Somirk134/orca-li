import { ipcMain } from 'electron'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { isTrustedUIRenderer } from './ui'
import {
  NativeChatPtyTranslationPrepareParams,
  NativeChatPtyTranslationWriteParams,
  NativeChatPtyTranslationSettleParams
} from '../../shared/rpc-contract/native-chat/native-chat-params'
import {
  preparePtyTranslation,
  writePtyTranslation,
  settlePtyTranslation
} from '../native-chat/translation/pty-translation-service'

export function registerNativeChatPtyTranslationHandlers(runtime: OrcaRuntimeService): void {
  ipcMain.handle('nativeChat:preparePtyTranslation', (event, input: unknown) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return preparePtyTranslation(runtime, NativeChatPtyTranslationPrepareParams.parse(input))
  })
  ipcMain.handle('nativeChat:writePtyTranslation', (event, input: unknown) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return writePtyTranslation(runtime, NativeChatPtyTranslationWriteParams.parse(input))
  })
  ipcMain.handle('nativeChat:settlePtyTranslation', (event, input: unknown) => {
    if (!isTrustedUIRenderer(event.sender)) {
      throw new Error('forbidden')
    }
    return settlePtyTranslation(runtime, NativeChatPtyTranslationSettleParams.parse(input))
  })
}
