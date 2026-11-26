import {
  NETWORK_MONITOR_PROFILE_ENV,
  NETWORK_MONITOR_ROUTE_ENV
} from '../daemon/protocol/daemon-network-monitor-protocol'

type RouteReleaser = (profileId: string, routeId: string) => () => void

let routeReleaser: RouteReleaser = () => () => {}

export function installProcessNetworkMonitorRouteReleaser(releaser: RouteReleaser): void {
  routeReleaser = releaser
}

export function takeProcessNetworkMonitorRelease(
  environment: Record<string, string | undefined>
): () => void {
  const profileId = environment[NETWORK_MONITOR_PROFILE_ENV]
  const routeId = environment[NETWORK_MONITOR_ROUTE_ENV]
  delete environment[NETWORK_MONITOR_PROFILE_ENV]
  delete environment[NETWORK_MONITOR_ROUTE_ENV]
  const release = profileId && routeId ? routeReleaser(profileId, routeId) : () => {}
  let released = false
  return () => {
    if (!released) {
      released = true
      release()
    }
  }
}
