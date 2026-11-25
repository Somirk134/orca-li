import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { removeTreeSync } from '../../../../../shared/file-write/windows-transient-lock-removal'
import { DeviceRegistry } from './device-registry'
import { devicePrincipalOf } from './device-principal'
import { DEVICE_REGISTRY_FILENAME } from './mobile-pairing-files'
import { parseHostAccessLink } from '../../../../../shared/remote-runtime/pairing/remote-pairing-address'
import { parseRemotePairingCode } from '../../../../../shared/remote-runtime/host-store/runtime-environment-store-operations'

it('accepts only explicit runtime links at the desktop pairing boundary', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orca-retired-phone-links-'))
  try {
    const fields = {
      v: 2,
      endpoint: 'ws://127.0.0.1:4677',
      deviceToken: 'pairing-ticket',
      publicKeyB64: Buffer.alloc(32, 9).toString('base64')
    }
    const code = (extra: Record<string, unknown>): string =>
      Buffer.from(JSON.stringify({ ...fields, ...extra })).toString('base64url')
    for (const legacy of [{}, { scope: 'mobile' }, { scope: 'future-scope' }]) {
      expect(parseHostAccessLink(code(legacy)).ok).toBe(false)
      expect(() => parseRemotePairingCode(dir, code(legacy))).toThrow()
    }
    const runtime = code({ scope: 'runtime' })
    expect(parseHostAccessLink(runtime).ok).toBe(true)
    expect(parseRemotePairingCode(dir, runtime)).toMatchObject({ ...fields, scope: 'runtime' })
    const relayed = code({ scope: 'runtime', relay: { v: 1 } })
    expect(parseHostAccessLink(relayed).ok).toBe(false)
    expect(() => parseRemotePairingCode(dir, relayed)).toThrow()
  } finally {
    removeTreeSync(dir)
  }
})

it('keeps retired phone grants revocable while denying bearer, key and bound-principal authentication', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orca-retired-phone-grants-'))
  try {
    const legacy = [
      { deviceId: 'missing-scope' },
      { deviceId: 'unknown-scope', scope: 'future-scope' },
      { deviceId: 'explicit-mobile', scope: 'mobile' }
    ].flatMap((identity) => [
      {
        ...identity,
        token: `${identity.deviceId}-token`,
        name: 'Retired phone',
        pairedAt: 1,
        lastSeenAt: 2,
        grants: ['desktop-control']
      },
      {
        ...identity,
        deviceId: `${identity.deviceId}-key`,
        credentialKind: 'device-key',
        devicePublicKeyB64: Buffer.alloc(32, 7).toString('base64'),
        name: 'Retired phone key',
        pairedAt: 1,
        lastSeenAt: 2,
        grants: ['desktop-control']
      }
    ])
    writeFileSync(join(dir, DEVICE_REGISTRY_FILENAME), JSON.stringify(legacy))
    const registry = new DeviceRegistry(dir)
    const loaded = registry.listDevices()
    expect(loaded.map((device) => device.deviceId)).toEqual([
      'missing-scope',
      'missing-scope-key',
      'unknown-scope',
      'unknown-scope-key',
      'explicit-mobile',
      'explicit-mobile-key'
    ])
    for (const device of loaded) {
      expect(device.scope).toBe('mobile')
      expect(device.grants).toBeUndefined()
      expect(
        registry.resolveAuthenticatedPrincipal({
          ...devicePrincipalOf(device),
          ...(device.token ? { deviceToken: device.token } : {})
        })
      ).toBeNull()
      if (device.token) {
        expect(registry.validateToken(device.token)).toBeNull()
      } else {
        expect(registry.lookupDeviceKey(device.deviceId).kind).toBe('refused')
      }
    }

    const runtime = registry.addDevice('Desktop', 'runtime', 'network', ['desktop-control'])
    registry.updateLastSeen(runtime.deviceId)
    const replacement = 'a'.repeat(48)
    registry.exchangePairingTicket(runtime.deviceId, runtime.token, replacement)
    const signedIn = registry.validateToken(replacement)!
    expect(signedIn).toMatchObject({
      deviceId: runtime.deviceId,
      scope: 'runtime',
      token: replacement,
      grants: ['desktop-control']
    })
    expect(
      registry.resolveAuthenticatedPrincipal({
        ...devicePrincipalOf(signedIn),
        deviceToken: signedIn.token
      })?.deviceId
    ).toBe(runtime.deviceId)
    const keyed = registry.forkDeviceKey(
      runtime.deviceId,
      Buffer.alloc(32, 8).toString('base64'),
      'Desktop key'
    )
    expect(registry.lookupDeviceKey(keyed.deviceId).kind).toBe('found')
    expect(registry.resolveAuthenticatedPrincipal(devicePrincipalOf(keyed))?.deviceId).toBe(
      keyed.deviceId
    )

    const reopened = new DeviceRegistry(dir)
    for (const device of loaded) {
      expect(reopened.getDevice(device.deviceId)?.scope).toBe('mobile')
      expect(reopened.removeDevice(device.deviceId)).toBe(true)
    }
    expect(new DeviceRegistry(dir).listDevices().map((device) => device.deviceId)).toEqual([
      runtime.deviceId,
      keyed.deviceId
    ])
    expect(reopened.validateToken(replacement)?.deviceId).toBe(runtime.deviceId)
    expect(reopened.lookupDeviceKey(keyed.deviceId).kind).toBe('found')
  } finally {
    removeTreeSync(dir)
  }
})

it('requires every runtime ancestor to remain a valid runtime grant', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orca-retired-phone-ancestry-'))
  try {
    const rows = [
      {
        deviceId: 'ancestor',
        token: 'ancestor-token',
        scope: 'runtime'
      },
      {
        deviceId: 'intermediate',
        token: 'intermediate-token',
        parentDeviceId: 'ancestor',
        scope: 'runtime'
      },
      {
        deviceId: 'descendant',
        token: 'descendant-token',
        parentDeviceId: 'intermediate',
        scope: 'runtime'
      },
      {
        deviceId: 'descendant-key',
        credentialKind: 'device-key',
        devicePublicKeyB64: Buffer.alloc(32, 9).toString('base64'),
        parentDeviceId: 'intermediate',
        forkedFrom: 'descendant',
        scope: 'runtime'
      }
    ].map((row) => ({ ...row, name: row.deviceId, pairedAt: 1, lastSeenAt: 2 }))
    const path = join(dir, DEVICE_REGISTRY_FILENAME)
    writeFileSync(path, JSON.stringify(rows))
    const registry = new DeviceRegistry(dir)
    expect(registry.validateToken('descendant-token')?.deviceId).toBe('descendant')
    expect(registry.lookupDeviceKey('descendant-key').kind).toBe('found')

    for (const ancestor of [
      { ...rows[0], scope: 'mobile' },
      { ...rows[0], parentDeviceId: 'descendant' }
    ]) {
      writeFileSync(path, JSON.stringify([ancestor, ...rows.slice(1)]))
      const reopened = new DeviceRegistry(dir)
      expect(reopened.validateToken('descendant-token')).toBeNull()
      expect(reopened.lookupDeviceKey('descendant-key').kind).toBe('refused')
      expect(
        reopened.resolveAuthenticatedPrincipal({
          deviceId: 'descendant',
          deviceToken: 'descendant-token',
          credentialRevision: 0
        })
      ).toBeNull()
      expect(
        reopened.resolveAuthenticatedPrincipal({
          deviceId: 'descendant-key',
          credentialRevision: 0
        })
      ).toBeNull()
      expect(reopened.getDevice('descendant-key')?.deviceId).toBe('descendant-key')
    }
  } finally {
    removeTreeSync(dir)
  }
})
