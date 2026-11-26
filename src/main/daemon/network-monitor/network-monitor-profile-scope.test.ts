import { mkdir, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import {
  networkMonitorProfileDirectory,
  verifiedNetworkMonitorProfileDirectory
} from './network-monitor-profile-scope'

it('keeps monitor profiles inside their exact trusted directory through lexical and symlink aliases', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-network-profile-scope-'))
  const profiles = join(root, 'profiles')
  const local = join(profiles, 'local-default')
  const other = join(profiles, 'other')
  try {
    await mkdir(local, { recursive: true })
    await mkdir(other)
    expect(await verifiedNetworkMonitorProfileDirectory(root, 'local-default')).toBe(local)
    for (const id of ['../other', '/other', 'a/b', 'a\\b', '.', '..', '', 'a\u0000b']) {
      expect(() => networkMonitorProfileDirectory(root, id)).toThrow(
        'Invalid network monitoring profile'
      )
    }
    await symlink(other, join(profiles, 'alias'), 'junction')
    await expect(verifiedNetworkMonitorProfileDirectory(root, 'alias')).rejects.toThrow(
      'Invalid network monitoring profile'
    )
    const outside = join(root, 'outside')
    await mkdir(outside)
    await symlink(outside, join(profiles, 'escaped'), 'junction')
    await expect(verifiedNetworkMonitorProfileDirectory(root, 'escaped')).rejects.toThrow(
      'Invalid network monitoring profile'
    )
    const nested = join(root, 'nested')
    await mkdir(nested)
    await symlink(profiles, join(nested, 'profiles'), 'junction')
    await expect(verifiedNetworkMonitorProfileDirectory(nested, 'local-default')).rejects.toThrow(
      'Invalid network monitoring profile'
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
