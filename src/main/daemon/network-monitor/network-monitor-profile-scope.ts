import { realpath } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'

export function networkMonitorProfileDirectory(userDataPath: string, profileId: string): string {
  if (!isAbsolute(userDataPath) || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/u.test(profileId)) {
    throw new Error('Invalid network monitoring profile.')
  }
  return join(resolve(userDataPath), 'profiles', profileId)
}

export async function verifiedNetworkMonitorProfileDirectory(
  userDataPath: string,
  profileId: string
): Promise<string> {
  const directory = networkMonitorProfileDirectory(userDataPath, profileId)
  const root = await realpath(userDataPath)
  const profiles = await realpath(join(userDataPath, 'profiles'))
  const actual = await realpath(directory)
  const key = (path: string): string => (process.platform === 'win32' ? path.toLowerCase() : path)
  if (
    key(profiles) !== key(join(root, 'profiles')) ||
    key(actual) !== key(join(profiles, profileId))
  ) {
    throw new Error('Invalid network monitoring profile.')
  }
  return actual
}
