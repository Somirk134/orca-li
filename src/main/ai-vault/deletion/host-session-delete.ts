import type { AgentSessionRecordStore } from '../../runtime/agent-session/records/agent-session-record-store'
import { captureLocalAgentSessionRecordStore } from '../../runtime/agent-session/records/local-agent-session-record-store-startup-open'
import { lstat, readdir, realpath, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { getAiVaultWslHomeDirs } from '../discovery/ai-vault-scan-roots'
import { invalidateAiVaultSessionListCache } from '../listing/cached-session-list'
import { deleteAiVaultSessionFile, type AiVaultSessionPathRemover } from './session-delete'
import { invalidateSessionParseCacheEntry } from '../parse-cache/session-parse-cache-store'
import { invalidateAiVaultBackgroundCache } from '../scan-service/session-scanner-background'
import type { AiVaultAgent } from '../../../shared/ai-vault/contracts/ai-vault-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type {
  AiVaultDeleteSessionArgs,
  AiVaultDeleteSessionResult
} from '../../../shared/ai-vault/contracts/ai-vault-session-deletion'

export type HostAiVaultSessionDeleteDeps = {
  removePath: AiVaultSessionPathRemover
  invalidateMultiHostListCache?: () => void
  invalidateBackgroundCache?: (paths: string[]) => Promise<void>
}

/** Plain-Node hosts have no Trash, so a remote delete removes the files outright. */
export const removeAiVaultSessionPathPermanently: AiVaultSessionPathRemover = (removal) =>
  rm(removal.path, { recursive: removal.kind === 'directory', force: true })

let remoteDeleteDeps: HostAiVaultSessionDeleteDeps = {
  removePath: removeAiVaultSessionPathPermanently
}

/** An Electron host swaps in its Trash and its own multi-host cache; orcad keeps the default. */
export function configureRemoteAiVaultSessionDelete(deps: HostAiVaultSessionDeleteDeps): void {
  remoteDeleteDeps = deps
}

/** A paired client's delete: never trust its host stamp, only this host's own files. */
export function deleteAiVaultSessionForRemoteClient(
  args: Omit<AiVaultDeleteSessionArgs, 'executionHostId'>
): Promise<AiVaultDeleteSessionResult> {
  return deleteHostAiVaultSession(
    { ...args, executionHostId: LOCAL_EXECUTION_HOST_ID },
    remoteDeleteDeps
  )
}

/** Validate against this host's roots, delete, then invalidate caches so the row cannot resurrect. */
export async function deleteHostAiVaultSession(
  args: AiVaultDeleteSessionArgs | undefined,
  deps: HostAiVaultSessionDeleteDeps
): Promise<AiVaultDeleteSessionResult> {
  const capture = captureLocalAgentSessionRecordStore()
  try {
    const translationRecords = (await capture.opened)?.store
    const removedPaths: string[] = []
    const transcriptPaths: string[] = []
    const wslHomeDirs = await getAiVaultWslHomeDirs()
    const filePath = args?.filePath ?? ''
    // SAFETY: the validator rejects any agent outside the deletable list.
    const agent = args?.agent as AiVaultAgent
    const result = await deleteAiVaultSessionFile(
      {
        agent,
        sessionId: args?.sessionId,
        filePath,
        executionHostId: args?.executionHostId,
        wslHomeDirs
      },
      async (removal) => {
        const canonical = await realpath(removal.path).catch(() => null)
        const canonicalTranscript = await realpath(filePath).catch(() => null)
        await deps.removePath(removal)
        removedPaths.push(removal.path, ...(canonical ? [canonical] : []))
        if (canonicalTranscript) {
          transcriptPaths.push(canonicalTranscript)
        }
      }
    )

    if (result.outcome === 'deleted' || removedPaths.length > 0) {
      try {
        // Missing files and WSL removals bypass the callback, but still own saved originals.
        await removeTranslationHistory(translationRecords, [
          ...(result.outcome === 'deleted'
            ? [filePath, resolve(filePath), ...transcriptPaths]
            : []),
          ...removedPaths
        ])
      } catch {
        return {
          outcome: 'failed',
          agent,
          error:
            'Session files were removed, but translation history cleanup failed. Retry deletion.'
        }
      } finally {
        deps.invalidateMultiHostListCache?.()
        invalidateAiVaultSessionListCache()
        invalidateSessionParseCacheEntry(filePath)
        await (deps.invalidateBackgroundCache ?? invalidateAiVaultBackgroundCache)([
          filePath
        ]).catch((error) => {
          console.warn('[ai-vault] background cache invalidation failed:', error)
        })
      }
    }

    return result
  } finally {
    capture.release()
  }
}

/** Bytes a removal frees; symlinks count as themselves, never their targets. */
async function measurePathBytes(path: string): Promise<number> {
  const stats = await lstat(path).catch(() => null)
  if (!stats?.isDirectory()) {
    return stats?.size ?? 0
  }
  const entries = await readdir(path).catch(() => [])
  let total = 0
  for (const entry of entries) {
    total += await measurePathBytes(join(path, entry))
  }
  return total
}

/** Cleanup deletes for good: the Trash would keep the space it is meant to free. Caches clear once. */
export async function deleteHostAiVaultSessionsPermanently(
  targets: readonly { agent: AiVaultAgent; filePath: string }[],
  /** Asked right before each removal; false keeps that session (neither deleted nor failed). */
  shouldDelete: (target: {
    agent: AiVaultAgent
    filePath: string
  }) => Promise<boolean> = async () => true
): Promise<{ deleted: number; failed: number; freedBytes: number }> {
  const capture = captureLocalAgentSessionRecordStore()
  try {
    const translationRecords = (await capture.opened)?.store
    const removedPaths: string[] = []
    const wslHomeDirs = await getAiVaultWslHomeDirs()
    const deletedPaths: string[] = []
    let failed = 0
    let freedBytes = 0
    try {
      // Measured per validated removal, so companion folders count and a refused removal doesn't.
      for (const target of targets) {
        if (!(await shouldDelete(target))) {
          continue
        }
        const transcriptPaths: string[] = []
        const result = await deleteAiVaultSessionFile(
          { ...target, executionHostId: LOCAL_EXECUTION_HOST_ID, wslHomeDirs },
          async (removal) => {
            const sizeBytes = await measurePathBytes(removal.path)
            const canonical = await realpath(removal.path).catch(() => null)
            const canonicalTranscript = await realpath(target.filePath).catch(() => null)
            await removeAiVaultSessionPathPermanently(removal)
            removedPaths.push(removal.path, ...(canonical ? [canonical] : []))
            if (canonicalTranscript) {
              transcriptPaths.push(canonicalTranscript)
            }
            freedBytes += sizeBytes
          }
        )
        if (result.outcome === 'deleted') {
          deletedPaths.push(target.filePath)
          removedPaths.push(target.filePath, resolve(target.filePath), ...transcriptPaths)
        } else {
          failed += 1
        }
      }
    } finally {
      await invalidateDeletedAiVaultSessionPaths(deletedPaths, translationRecords, removedPaths)
    }
    return { deleted: deletedPaths.length, failed, freedBytes }
  } finally {
    capture.release()
  }
}

/** After a permanent delete: every list and parse cache, so deleted rows cannot resurrect. */
export async function invalidateDeletedAiVaultSessionPaths(
  deletedPaths: readonly string[],
  translationRecords?: AgentSessionRecordStore | null,
  translationPaths: readonly string[] = deletedPaths
): Promise<void> {
  if (deletedPaths.length === 0 && translationPaths.length === 0) {
    return
  }
  try {
    await removeTranslationHistory(translationRecords, translationPaths)
  } finally {
    remoteDeleteDeps.invalidateMultiHostListCache?.()
    invalidateAiVaultSessionListCache()
    for (const path of deletedPaths) {
      invalidateSessionParseCacheEntry(path)
    }
    await (remoteDeleteDeps.invalidateBackgroundCache ?? invalidateAiVaultBackgroundCache)([
      ...deletedPaths
    ]).catch((error) => {
      console.warn('[ai-vault] background cache invalidation failed:', error)
    })
  }
}

async function removeTranslationHistory(
  records: AgentSessionRecordStore | null | undefined,
  paths: readonly string[]
): Promise<void> {
  if (!records || paths.length === 0) {
    return
  }
  try {
    await records.ptyTranslation({ action: 'delete', transcriptPaths: [...new Set(paths)] })
  } catch {
    throw new Error(
      'Session files were removed, but translation history cleanup failed. Retry deletion.'
    )
  }
}
