import { installDocPreviewProtocolHandler } from '../browser/document-preview/doc-preview-protocol'
import { installMediaPreviewProtocolHandler } from '../media/media-preview-protocol'

/** The protocol-scoped preview handlers, which must exist before any webview attaches. */
export function installPreviewProtocolHandlers(): void {
  installMediaPreviewProtocolHandler()
  installDocPreviewProtocolHandler()
}
