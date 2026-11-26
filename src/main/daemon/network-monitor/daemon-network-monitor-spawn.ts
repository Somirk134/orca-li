import type { TerminalHostOptions } from '../terminal-host/terminal-host-options'
import {
  NETWORK_MONITOR_PROFILE_ENV,
  NETWORK_MONITOR_ROUTE_ENV
} from '../protocol/daemon-network-monitor-protocol'
import { createDaemonPtyEnvironment } from '../pty-subprocess/spawn-environment'
import { resolveWslSessionContext } from '../pty-subprocess/wsl-session-context'
import type { DaemonNetworkMonitorRegistry } from './daemon-network-monitor-registry'

export function networkMonitoredPtySpawn(
  spawn: TerminalHostOptions['spawnSubprocess'],
  registry: DaemonNetworkMonitorRegistry | undefined
): TerminalHostOptions['spawnSubprocess'] {
  return async (options) => {
    const profileId = options.env?.[NETWORK_MONITOR_PROFILE_ENV]
    if (!profileId || !registry) {
      return spawn(options)
    }
    const environment = createDaemonPtyEnvironment(options)
    delete environment[NETWORK_MONITOR_PROFILE_ENV]
    delete environment[NETWORK_MONITOR_ROUTE_ENV]
    const envToDelete = [
      ...(options.envToDelete ?? []),
      NETWORK_MONITOR_PROFILE_ENV,
      NETWORK_MONITOR_ROUTE_ENV
    ]
    if (resolveWslSessionContext(options)) {
      return spawn({ ...options, env: environment, envToDelete })
    }
    const route = await registry.registerRoute({
      profileId,
      environment,
      source: 'terminal',
      sessionId: options.sessionId
    })
    const release = (): void => {
      void registry.releaseRoute(profileId, route.routeId).catch(() => {})
    }
    try {
      const child = await spawn({ ...options, env: route.environment, envToDelete })
      child.onExit(release)
      return child
    } catch (error) {
      release()
      throw error
    }
  }
}
