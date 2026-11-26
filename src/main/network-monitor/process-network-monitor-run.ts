import { NETWORK_MONITOR_PROFILE_ENV } from '../daemon/protocol/daemon-network-monitor-protocol'
import { prepareProcessNetworkMonitorEnvironment } from './process-network-monitor-environment'
import { takeProcessNetworkMonitorRelease } from './process-network-monitor-route-release'

export async function withProcessNetworkMonitorEnvironment<T>(
  environment: NodeJS.ProcessEnv,
  run: (environment: NodeJS.ProcessEnv) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  signal?.throwIfAborted()
  if (!environment[NETWORK_MONITOR_PROFILE_ENV]) {
    return run(environment)
  }
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(environment)) {
    if (value !== undefined) {
      values[key] = value
    }
  }
  const prepared = await prepareProcessNetworkMonitorEnvironment({
    environment: values,
    source: 'agent'
  })
  const childEnvironment = { ...environment, ...prepared }
  const release = takeProcessNetworkMonitorRelease(childEnvironment)
  try {
    signal?.throwIfAborted()
    return await run(childEnvironment)
  } finally {
    release()
  }
}
