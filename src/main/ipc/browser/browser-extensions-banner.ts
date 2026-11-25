import { ipcMain } from 'electron'
import { assignBrowserExtensionsBanner } from '../../browser/extensions/education/browser-extensions-banner'
import type { Store } from '../../persistence/loading-store/store'
import { isTrustedBrowserRenderer } from './browser-renderer-trust'

export function registerBrowserExtensionsBannerHandlers(store: Store): void {
  ipcMain.handle('browserExtensions:assignBanner', (event) =>
    isTrustedBrowserRenderer(event.sender)
      ? assignBrowserExtensionsBanner(store.getSettings())
      : { status: 'not_ready' }
  )
}
