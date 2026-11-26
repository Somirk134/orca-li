import { takeProcessNetworkMonitorRelease } from '../../../network-monitor/process-network-monitor-route-release'

export function releaseStructuredAgentNetworkRoute(
  launch: unknown,
  env: Record<string, string>
): () => Promise<void> {
  let released = false
  return async () => {
    if (released) {
      return
    }
    released = true
    takeProcessNetworkMonitorRelease(env)()
    if (
      launch &&
      typeof launch === 'object' &&
      'release' in launch &&
      typeof launch.release === 'function'
    ) {
      await launch.release()
    }
  }
}
