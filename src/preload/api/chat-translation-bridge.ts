import { ipcRenderer } from 'electron'
import type { ChatTranslationApi } from '../../shared/chat-translation/chat-translation-types'

export const chatTranslationApi = {
  getConfig: () => ipcRenderer.invoke('chatTranslation:getConfig'),
  configure: (input) => ipcRenderer.invoke('chatTranslation:configure', input),
  translate: (input) => ipcRenderer.invoke('chatTranslation:translate', input)
} satisfies ChatTranslationApi
