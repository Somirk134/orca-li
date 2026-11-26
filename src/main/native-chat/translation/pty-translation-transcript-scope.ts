import { realpath, stat } from 'node:fs/promises'
import { ptyTranslationDigest } from './pty-translation-evidence'

export async function transcriptScope(
  hostId: string,
  agent: string,
  sessionId: string,
  path: string
) {
  const canonical = await realpath(path)
  const identity = await stat(canonical)
  if (!identity.isFile()) {
    throw new Error('The provider transcript cannot be verified.')
  }
  return ptyTranslationDigest([hostId, agent, sessionId, canonical, identity.dev, identity.ino])
}
