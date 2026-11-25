import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { buildExecutionHostRegistry } from '../../execution-host/execution-host-registry'
import {
  createEnvironmentFromPairingOffer,
  isListedRemoteServer,
  isRepairableWithAccessLink
} from '../host-catalog/runtime-environments'
import { encodePairingOffer } from '../pairing/pairing'
import { readEnvironmentStore, writeEnvironmentStore } from './runtime-environment-store-file'
import {
  addOrUpdateEnvironmentFromPairingCode,
  listEnvironments,
  markEnvironmentUsed
} from './runtime-environment-store-operations'
import { writeRuntimeEnvironmentSidecarEntry } from './runtime-environment-sidecar'

it('keeps a legacy VM host accessible through ordinary pairing and preserves its SSH deployment', () => {
  const userDataPath = mkdtempSync(join(tmpdir(), 'orca-retired-vm-host-'))
  try {
    const offer = {
      v: 2 as const,
      scope: 'runtime' as const,
      endpoint: 'wss://legacy.example/runtime',
      deviceToken: 'existing-device-token',
      publicKeyB64: Buffer.alloc(32, 1).toString('base64'),
      pairedDeviceId: 'existing-device'
    }
    const legacy = createEnvironmentFromPairingOffer({
      id: 'existing-environment',
      name: 'Existing host',
      now: 100,
      offer,
      runtimeId: 'existing-runtime',
      source: 'ephemeral-vm'
    })
    writeEnvironmentStore(userDataPath, { version: 1, environments: [legacy] })
    const saved = listEnvironments(userDataPath)[0]
    expect(saved).toEqual(legacy)
    expect(isListedRemoteServer(saved)).toBe(true)
    expect(isRepairableWithAccessLink(saved)).toBe(true)
    expect(
      buildExecutionHostRegistry({
        repos: [],
        settings: {},
        runtimeEnvironments: [saved]
      }).map((host) => host.id)
    ).toEqual(['local', 'runtime:existing-environment'])

    const repaired = addOrUpdateEnvironmentFromPairingCode(userDataPath, {
      name: 'Existing host',
      pairingCode: encodePairingOffer({
        ...offer,
        endpoint: 'ws://127.0.0.1:41000/runtime'
      }),
      connectionDependency: 'ssh-tunnel',
      now: 200
    })
    expect(repaired.updatedExisting).toBe(true)
    expect(repaired.environment).toMatchObject({
      id: 'existing-environment',
      runtimeId: 'existing-runtime',
      source: 'ephemeral-vm',
      createdAt: 100,
      pairingRevision: 200,
      endpoints: [
        {
          deviceToken: 'existing-device-token',
          publicKeyB64: offer.publicKeyB64,
          endpoint: 'ws://127.0.0.1:41000/runtime'
        }
      ]
    })

    const deployment = {
      sshTargetId: 'runtime-ssh-existing',
      sshTargetGeneration: 3,
      localPort: 41000,
      remotePort: 6768
    }
    writeRuntimeEnvironmentSidecarEntry(
      userDataPath,
      [repaired.environment],
      repaired.environment,
      { orcadDeployment: deployment, orcadMigratedAt: '2026-01-01T00:00:00.000Z' }
    )
    markEnvironmentUsed(userDataPath, legacy.id, { now: 300 })
    const reopened = readEnvironmentStore(userDataPath).environments[0]
    expect(reopened).toMatchObject({
      ...repaired.environment,
      lastUsedAt: 300,
      updatedAt: 300,
      orcadDeployment: deployment,
      orcadMigratedAt: '2026-01-01T00:00:00.000Z'
    })
    expect(isListedRemoteServer(reopened)).toBe(true)
    expect(isRepairableWithAccessLink(reopened)).toBe(false)
  } finally {
    rmSync(userDataPath, { recursive: true, force: true })
  }
})
