import { inCredentialFileOrder } from '../../credentials/credential-file-io'
// The person's own Linear login that Connect Linear hands this Mac (read,write, refreshed here with
// the app's client id alone). An API key saved for the same workspace always comes first.
import { readFile, unlink } from 'node:fs/promises'
import {
  readStoredCredentialToken,
  writeEncryptedCredential
} from '../../credentials/integration-credential-file'
import { LinearLoginSchema, type LinearLogin } from './linear-login-contract'
export type { LinearLogin } from './linear-login-contract'
import {
  ensureOrcaDir,
  ensureWorkspaceTokenDir,
  getWorkspaceLoginPath
} from './linear-credential-paths'
import { workspaceLoginFileCache } from './linear-workspace-registry'

async function refreshTokenOnDisk(workspaceId: string): Promise<string | undefined> {
  try {
    const raw = await readFile(getWorkspaceLoginPath(workspaceId))
    const token = readStoredCredentialToken('Linear', raw)
    return token ? LinearLoginSchema.parse(JSON.parse(token)).refreshToken : undefined
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

export async function saveWorkspaceLogin(
  workspaceId: string,
  login: LinearLogin,
  expectedRefreshToken?: string
): Promise<void> {
  return inCredentialFileOrder(`${getWorkspaceLoginPath(workspaceId)}.mutation`, async () => {
    if (
      expectedRefreshToken !== undefined &&
      (await refreshTokenOnDisk(workspaceId)) !== expectedRefreshToken
    ) {
      return
    }
    await ensureOrcaDir()
    await ensureWorkspaceTokenDir()
    await writeEncryptedCredential(
      'Linear',
      getWorkspaceLoginPath(workspaceId),
      JSON.stringify(login)
    )
    workspaceLoginFileCache.forget(workspaceId)
  })
}

/** The saved login, or null when there is none or it can't be read. */
export async function readWorkspaceLogin(workspaceId: string): Promise<LinearLogin | null> {
  const raw = await workspaceLoginFileCache.read(workspaceId)
  if (raw === null) {
    return null
  }
  try {
    return LinearLoginSchema.safeParse(JSON.parse(raw)).data ?? null
  } catch {
    return null
  }
}

export async function hasWorkspaceLogin(workspaceId: string): Promise<boolean> {
  return workspaceLoginFileCache.has(workspaceId)
}

export async function clearWorkspaceLogin(
  workspaceId: string,
  expectedRefreshToken?: string
): Promise<void> {
  return inCredentialFileOrder(`${getWorkspaceLoginPath(workspaceId)}.mutation`, async () => {
    if (
      expectedRefreshToken !== undefined &&
      (await refreshTokenOnDisk(workspaceId)) !== expectedRefreshToken
    ) {
      return
    }
    workspaceLoginFileCache.forget(workspaceId)
    try {
      await unlink(getWorkspaceLoginPath(workspaceId))
    } catch {
      // Nothing saved.
    }
  })
}
