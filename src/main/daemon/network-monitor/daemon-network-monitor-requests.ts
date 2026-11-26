import type { Socket } from 'node:net'
import { z } from 'zod'
import type { ConnectedDaemonClient } from '../server/daemon-client-connections'
import type { DaemonRequest } from '../protocol/daemon-rpc-contract'
import type { DaemonNetworkMonitorRegistry } from './daemon-network-monitor-registry'

const ProfileInput = z.object({ profileId: z.string().min(1).max(128) }).strict()
const ActivityInput = ProfileInput.extend({ limit: z.number().int().min(1).max(1000).optional() })
const RouteInput = ProfileInput.extend({
  source: z.enum(['terminal', 'agent']),
  sessionId: z
    .string()
    .min(1)
    .max(1024)
    .refine((value) =>
      [...value].every(
        (character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127
      )
    )
    .optional(),
  environment: z
    .record(z.string().min(1).max(1024), z.string().max(131072))
    .refine(
      (env) =>
        Object.keys(env).length <= 1024 && Buffer.byteLength(JSON.stringify(env)) <= 512 * 1024
    )
})
const ReleaseInput = ProfileInput.extend({ routeId: z.uuid() })

export function answerNetworkMonitorRequest(
  request: DaemonRequest,
  client: ConnectedDaemonClient | undefined,
  socket: Socket,
  registry: DaemonNetworkMonitorRegistry | undefined
): Promise<unknown> | undefined {
  if (
    request.type !== 'getNetworkMonitor' &&
    request.type !== 'reloadNetworkMonitor' &&
    request.type !== 'listNetworkMonitorActivity' &&
    request.type !== 'clearNetworkMonitorActivity' &&
    request.type !== 'registerNetworkMonitorRoute' &&
    request.type !== 'releaseNetworkMonitorRoute'
  ) {
    return undefined
  }
  if (!registry || !client?.authenticatedPairEstablished || client.controlSocket !== socket) {
    return Promise.reject(new Error('Process network monitoring is unavailable.'))
  }
  return (async () => {
    if (request.type === 'registerNetworkMonitorRoute') {
      return registry.registerRoute(RouteInput.parse(request.payload))
    }
    if (request.type === 'releaseNetworkMonitorRoute') {
      const input = ReleaseInput.parse(request.payload)
      await registry.releaseRoute(input.profileId, input.routeId)
      return { status: 'ready' }
    }
    if (request.type === 'listNetworkMonitorActivity') {
      const { profileId, ...input } = ActivityInput.parse(request.payload)
      return { status: 'ready', page: await registry.listActivity(profileId, input) }
    }
    const { profileId } = ProfileInput.parse(request.payload)
    if (request.type === 'clearNetworkMonitorActivity') {
      return { status: 'ready', ...(await registry.clearActivity(profileId)) }
    }
    const state =
      request.type === 'reloadNetworkMonitor'
        ? await registry.reload(profileId)
        : await registry.state(profileId)
    return { status: state.status }
  })()
}
