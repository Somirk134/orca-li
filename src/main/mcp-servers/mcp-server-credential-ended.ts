// Tells the relay a workspace credential ended (removed, or its sign-in replaced or signed out), so calls
// still open through it are cut.
import { resolve } from 'node:path'

/** A credential that ended: removed, or its sign-in replaced or signed out. */
export type McpServerCredentialEnded = { folder: string; credentialId: string }
const endedListeners = new Set<(ended: McpServerCredentialEnded) => void>()

/** Calls `listener` after each credential ends, so open calls through it can be cut. */
export function onMcpServerCredentialEnded(
  listener: (ended: McpServerCredentialEnded) => void
): () => void {
  endedListeners.add(listener)
  return () => endedListeners.delete(listener)
}

export function announceMcpServerCredentialsEnded(folder: string, ids: Iterable<string>): void {
  for (const credentialId of ids) {
    for (const listener of endedListeners) {
      try {
        listener({ folder: resolve(folder), credentialId })
      } catch (error) {
        console.warn('[bot-tool-credentials] an ended-credential listener failed:', error)
      }
    }
  }
}
