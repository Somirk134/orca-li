import { describePairedServerHosts } from '../../../../shared/remote-runtime/host-catalog/paired-server-hosts'
import { listEnvironments } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import type { KnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { classifyRuntimeEnvironmentHost } from '../../../../shared/remote-runtime/host-catalog/runtime-environment-host-kind'
import {
  runtimeEnvironmentStatusFromSnapshot,
  type RuntimeEnvironmentStatus
} from '../../../../shared/remote-runtime/host-status/runtime-host-status'
import type {
  PairedServerSource,
  PairedServerWatch
} from '../../../runtime/hosts/paired-server-source'
import type { ManagedRuntimeCallPreparation } from '../managed-orcad/runtime-environment-managed-tunnel'
import { wslHostsGateOpen } from '../../../wsl/host-lifecycle/wsl-host-gate'
import type { WslHostBackgroundReach } from '../../../wsl/host-lifecycle/wsl-host-background-reach'
import {
  getWslHostBackgroundGate,
  getWslHostService,
  onWslHostStatusesChanged
} from '../../../wsl/host-lifecycle/wsl-host-service-instance'
import type { SshConnectionState } from '../../../../shared/remote-runtime/ssh/ssh-types'
import {
  getRegisteredSshState,
  listRegisteredSshTargets
} from '../../../ssh/targets/ssh-target-registry'
import { getRuntimeEnvironmentStatusSnapshots } from '../connections/runtime-environment-request-connections'
import {
  callRuntimeEnvironment,
  subscribeRuntimeEnvironment
} from '../requests/runtime-environment-transport-routing'
import type { RemoteRuntimeTransportSubscription } from '../../../../shared/remote-runtime/requests/remote-runtime-subscription-contract'
import { isRuntimeSubscriptionReplayResponse } from '../../../../shared/remote-runtime/rpc/runtime-subscription-replay'
import { isRuntimeEnvironmentManuallyDisconnected } from '../connectivity/runtime-environment-manual-disconnect'
import { onRuntimeEnvironmentStatusPublished } from '../status/runtime-environment-status-owner'
import { watchRuntimeEnvironmentRegistry } from '../catalog/runtime-environment-preference'
import { getRuntimeEnvironmentTransportGeneration } from '../connections/runtime-environment-transport-generation'
import { getRuntimeEnvironmentRegistryRoot } from '../catalog/runtime-environment-registry-root'

const retirementListeners = new Set<(environmentId: string) => void>()

export function retirePairedServerEnvironment(environmentId: string): void {
  for (const listener of retirementListeners) {
    listener(environmentId)
  }
}

// Background catalog reads must never start the desktop's WSL distro.
const BACKGROUND_CALL_PREPARATION: ManagedRuntimeCallPreparation = {
  wslStart: 'never'
}

/** Configured servers with last-known WSL availability. */
async function listPairedEnvironments(
  userDataPath: string
): Promise<{ environment: KnownRuntimeEnvironment; reach: WslHostBackgroundReach | null }[]> {
  // Read WSL records once for the entire catalog.
  const wslReaches = wslHostsGateOpen() ? await getWslHostBackgroundGate()?.reachAll() : undefined
  const listed: { environment: KnownRuntimeEnvironment; reach: WslHostBackgroundReach | null }[] =
    []
  for (const environment of await listEnvironments(userDataPath)) {
    const reach =
      classifyRuntimeEnvironmentHost(environment).kind === 'wsl'
        ? (wslReaches?.get(environment.id) ?? 'hidden')
        : null
    if (reach !== 'hidden') {
      listed.push({ environment, reach })
    }
  }
  return listed
}

// Report stopped and unavailable WSL hosts without starting them.
function desktopWslHostFlags(reach: WslHostBackgroundReach | null): {
  stoppedOnDesktop?: true
  unavailableOnDesktop?: true
} {
  if (reach === 'stopped') {
    return { stoppedOnDesktop: true }
  }
  return reach === 'unavailable' ? { unavailableOnDesktop: true } : {}
}

/** Bind catalog requests to saved environment IDs and pairing identity. */
export function createRuntimeEnvironmentPairedServerSource(): PairedServerSource {
  const userDataPath = getRuntimeEnvironmentRegistryRoot()
  return {
    list: async () => {
      const listed = await listPairedEnvironments(userDataPath)
      const environments = listed.map(({ environment }) => environment)
      const reachById = new Map(listed.map(({ environment, reach }) => [environment.id, reach]))
      const statusByEnvironmentId = new Map<string, RuntimeEnvironmentStatus>()
      for (const snapshot of getRuntimeEnvironmentStatusSnapshots()) {
        const environment = environments.find((entry) => entry.id === snapshot.environmentId)
        // Earlier pairings cannot establish the current server status.
        if (
          environment &&
          pairingRevision(environment) === snapshot.pairingRevision &&
          // A WSL host's last status counts only while the desktop holds it connected.
          (reachById.get(environment.id) ?? 'ready') === 'ready'
        ) {
          statusByEnvironmentId.set(environment.id, runtimeEnvironmentStatusFromSnapshot(snapshot))
        }
      }
      const sshTargets = listRegisteredSshTargets()
      const sshConnectionStates = new Map<string, SshConnectionState>()
      for (const target of sshTargets) {
        const state = getRegisteredSshState(target.id)
        if (state) {
          sshConnectionStates.set(target.id, state)
        }
      }
      return {
        sshTargetLabels: new Map(sshTargets.map((target) => [target.id, target.label])),
        sshConnectionStates,
        environments: environments.map((environment) => ({
          id: environment.id,
          name: environment.name,
          source: environment.source,
          orcadDeployment: environment.orcadDeployment,
          pairingRevision: pairingRevision(environment),
          runtimeId: environment.runtimeId,
          ...(environment.pairedDeviceId ? { pairedDeviceId: environment.pairedDeviceId } : {}),
          ...desktopWslHostFlags(reachById.get(environment.id) ?? null)
        })),
        statusByEnvironmentId
      }
    },
    call: (host, method, params, options) =>
      callRuntimeEnvironment(
        userDataPath,
        host.environmentId,
        method,
        params,
        options?.timeoutMs,
        options?.expected?.pairingRevision,
        undefined,
        {
          preparation: BACKGROUND_CALL_PREPARATION,
          ...(options?.signal ? { signal: options.signal } : {}),
          ...(options?.expected?.runtimeId
            ? { expectedEnvironmentRuntimeId: options.expected.runtimeId }
            : {})
        }
      ),
    onEnvironmentRetired: (listener) => {
      retirementListeners.add(listener)
      return () => retirementListeners.delete(listener)
    },
    // A WSL host's reach (hidden, stopped, ready) is part of its listing too.
    onStatusChanged: (listener) => {
      const stopStatus = onRuntimeEnvironmentStatusPublished((snapshot) => {
        const health = describePairedServerHosts({
          environments: [{ id: snapshot.environmentId }],
          statusByEnvironmentId: new Map([
            [snapshot.environmentId, runtimeEnvironmentStatusFromSnapshot(snapshot)]
          ]),
          sshTargetLabels: new Map(),
          sshConnectionStates: new Map(),
          hostLabelOverrides: new Map()
        })[0]?.health
        listener({ environmentId: snapshot.environmentId, inContact: health === 'available' })
      })
      const stopWsl = onWslHostStatusesChanged(() => {
        for (const status of getWslHostService()?.getStatuses() ?? []) {
          if (status.state !== 'ready') {
            listener({ environmentId: status.environmentId, inContact: false })
          }
        }
        listener()
      })
      return () => {
        stopStatus()
        stopWsl()
      }
    },
    // Its own watch: serve has no window, so the renderer catalog broadcast never runs there.
    onCatalogChanged: (listener) =>
      watchRuntimeEnvironmentRegistry(userDataPath, listener, 'Paired server list'),
    watchChanges: async (host, expected, callbacks) =>
      await watchRuntimeEnvironmentChanges(userDataPath, host.environmentId, expected, callbacks)
  }
}

/** Main's own client-event stream to one server, bound to the transport and pairing it opened on. */
async function watchRuntimeEnvironmentChanges(
  userDataPath: string,
  environmentId: string,
  expected: { pairingRevision: number; runtimeId: string | null },
  callbacks: Parameters<PairedServerSource['watchChanges']>[2]
): Promise<PairedServerWatch> {
  const controller = new AbortController()
  let subscription: RemoteRuntimeTransportSubscription | null = null
  const generation = getRuntimeEnvironmentTransportGeneration(environmentId)
  const current = (): boolean =>
    !controller.signal.aborted &&
    getRuntimeEnvironmentTransportGeneration(environmentId) === generation
  const close = (): void => {
    controller.abort()
    subscription?.close()
  }
  const end = (): void => {
    if (!controller.signal.aborted) {
      close()
      callbacks.onClose()
    }
  }
  const environment = (await listPairedEnvironments(userDataPath)).find(
    (entry) => entry.environment.id === environmentId
  )?.environment
  if (
    !environment ||
    isRuntimeEnvironmentManuallyDisconnected(environmentId) ||
    pairingRevision(environment) !== expected.pairingRevision ||
    environment.runtimeId !== expected.runtimeId
  ) {
    queueMicrotask(end)
    return { close, current }
  }
  subscribeRuntimeEnvironment(
    userDataPath,
    environmentId,
    'runtime.clientEvents.subscribe',
    undefined,
    15_000,
    {
      onEvent: (payload) => {
        if (payload.type === 'response' && payload.response.ok && current()) {
          const { response } = payload
          // A replay may stand for missed events of any kind.
          const change = isRuntimeSubscriptionReplayResponse(response)
            ? 'reposChanged'
            : workspaceChangeOf(response.result)
          if (change) {
            callbacks.onChange({ catalog: change !== 'worktreesChanged' })
          }
        }
      },
      onClose: end
    },
    current,
    controller.signal,
    BACKGROUND_CALL_PREPARATION
  ).then((opened) => {
    subscription = opened
    if (controller.signal.aborted) {
      opened.close()
    }
  }, end)
  return { close, current }
}

function workspaceChangeOf(message: unknown): 'ready' | 'worktreesChanged' | 'reposChanged' | null {
  if (typeof message !== 'object' || message === null || !('type' in message)) {
    return null
  }
  const { type } = message
  return type === 'ready' || type === 'worktreesChanged' || type === 'reposChanged' ? type : null
}

function pairingRevision(environment: KnownRuntimeEnvironment): number {
  return environment.pairingRevision ?? environment.createdAt
}
