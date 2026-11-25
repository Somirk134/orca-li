// An admin's removal on disk must stop authentication within a second, not at orcad's next save.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { removeTreeSync } from '../../../../../shared/file-write/windows-transient-lock-removal'
import * as secureFile from '../../../../../shared/secure-storage/secure-file'
import { DeviceRegistry } from './device-registry'
import { DEVICE_REGISTRY_FILENAME } from './mobile-pairing-files'

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'orca-device-registry-auth-'))
  vi.useFakeTimers({ toFake: ['performance'] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  removeTreeSync(dir)
})

function registryPath(): string {
  return join(dir, DEVICE_REGISTRY_FILENAME)
}

describe('device registry auth checks see edits made on disk', () => {
  it('refuses every device once the file is deleted, and keeps working', () => {
    const registry = new DeviceRegistry(dir)
    const desktop = registry.addDevice('desktop', 'runtime')

    rmSync(registryPath())

    expect(registry.validateToken(desktop.token)).toBeNull()
    expect(registry.listDevices()).toEqual([])
    const added = registry.addDevice('second desktop', 'runtime')
    expect(registry.validateToken(added.token)?.deviceId).toBe(added.deviceId)
  })

  it('keeps what it has when the file turns corrupt, since that proves no removal', () => {
    const registry = new DeviceRegistry(dir)
    const desktop = registry.addDevice('desktop', 'runtime')

    writeFileSync(registryPath(), '{ not json')

    expect(registry.validateToken(desktop.token)?.deviceId).toBe(desktop.deviceId)
    expect(readFileSync(registryPath(), 'utf8')).toBe('{ not json')
  })

  it('does not read its own quarantine as a delete when the write after it failed', () => {
    const first = new DeviceRegistry(dir)
    const secondDesktop = first.addDevice('second desktop', 'runtime')
    first.updateLastSeen(secondDesktop.deviceId)
    const rows: unknown[] = JSON.parse(readFileSync(registryPath(), 'utf8'))
    writeFileSync(registryPath(), JSON.stringify([...rows, { deviceId: 'x', bogus: true }]))
    const registry = new DeviceRegistry(dir)
    vi.spyOn(secureFile, 'writeSecureJsonFile').mockImplementationOnce(() => {
      throw new Error('disk full')
    })

    expect(() => registry.addDevice('desktop', 'runtime')).toThrow('disk full')

    expect(registry.validateToken(secondDesktop.token)?.deviceId).toBe(secondDesktop.deviceId)
  })

  it('refuses a runtime key fork when its bearer ancestor is removed on disk', () => {
    const registry = new DeviceRegistry(dir)
    const parent = registry.addDevice('Parent desktop', 'runtime')
    registry.updateLastSeen(parent.deviceId)
    const fork = registry.forkDeviceKey(
      parent.deviceId,
      Buffer.alloc(32, 1).toString('base64'),
      'Migrated desktop'
    )
    const principal = { deviceId: fork.deviceId, credentialRevision: 0 }
    expect(registry.lookupDeviceKey(fork.deviceId)).toMatchObject({ kind: 'found' })
    expect(registry.resolveAuthenticatedPrincipal(principal)?.deviceId).toBe(fork.deviceId)

    const rows: { deviceId: string }[] = JSON.parse(readFileSync(registryPath(), 'utf8'))
    writeFileSync(
      registryPath(),
      JSON.stringify(rows.filter((row) => row.deviceId !== parent.deviceId))
    )
    vi.advanceTimersByTime(1_000)

    expect(registry.lookupDeviceKey(fork.deviceId)).toEqual({ kind: 'refused' })
    expect(registry.resolveAuthenticatedPrincipal(principal)).toBeNull()
    expect(registry.getDevice(fork.deviceId)).not.toBeNull()
  })
})
