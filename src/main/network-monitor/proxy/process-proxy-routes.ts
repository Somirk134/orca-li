import { randomBytes } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { isIP } from 'node:net'
import {
  getProxyUrlFromEnvironment,
  type NetworkProxySettings
} from '../../../shared/network/network-proxy'
import { parseNetworkMonitorDestination } from '../../../shared/network-monitor/network-monitor-rules'
import type { NetworkMonitorProtocol } from '../../../shared/network-monitor/network-monitor-types'

export type ProcessProxyTarget = {
  domain: string
  port: number
  protocol: NetworkMonitorProtocol
  url: URL
}

export type ProcessProxyRouteInput = {
  environment: Record<string, string>
  source: 'terminal' | 'agent'
  sessionId?: string
  proxySettings?: NetworkProxySettings
}

export type ProcessProxyRoute = ProcessProxyRouteInput & {
  authorization: string
  released: boolean
}

export function createProcessProxyRoute(input: ProcessProxyRouteInput): ProcessProxyRoute {
  const token = randomBytes(32).toString('hex')
  return {
    ...input,
    environment: { ...input.environment },
    proxySettings: input.proxySettings ? { ...input.proxySettings } : undefined,
    authorization: `Basic ${Buffer.from(`orca:${token}`).toString('base64')}`,
    released: false
  }
}

export function unwrapProcessProxyRouteInput(
  input: ProcessProxyRouteInput,
  routes: Map<string, ProcessProxyRoute>,
  port: number
): ProcessProxyRouteInput {
  const inherited = getProxyUrlFromEnvironment(input.environment)
  if (!inherited.ok || !inherited.value) {
    return input
  }
  const url = new URL(inherited.value)
  if (url.hostname !== '127.0.0.1' || Number(url.port) !== port) {
    return input
  }
  const authorization = `Basic ${Buffer.from(`${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`).toString('base64')}`
  const ancestor = routes.get(authorization)
  if (!ancestor) {
    return input
  }
  const environment = { ...input.environment }
  for (const key of Object.keys(environment)) {
    if (/^(?:https?|all|no)_proxy$/iu.test(key)) {
      delete environment[key]
    }
  }
  for (const [key, value] of Object.entries(ancestor.environment)) {
    if (/^(?:https?|all|no)_proxy$/iu.test(key)) {
      environment[key] = value
    }
  }
  return {
    ...input,
    environment,
    proxySettings: input.proxySettings ?? ancestor.proxySettings
  }
}

export function processProxyEnvironment(
  route: ProcessProxyRoute,
  port: number
): Record<string, string> {
  const credentials = Buffer.from(route.authorization.slice(6), 'base64').toString('utf8')
  const url = `http://${credentials}@127.0.0.1:${port}`
  const environment = { ...route.environment }
  for (const key of Object.keys(environment)) {
    if (/^(?:https?|all|no)_proxy$/iu.test(key)) {
      delete environment[key]
    }
  }
  return {
    ...environment,
    HTTP_PROXY: url,
    http_proxy: url,
    HTTPS_PROXY: url,
    https_proxy: url,
    ALL_PROXY: url,
    all_proxy: url,
    NO_PROXY: '',
    no_proxy: '',
    NODE_USE_ENV_PROXY: '1'
  }
}

export function requestProxyAuthorization(request: IncomingMessage): string | null {
  let count = 0
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    if (request.rawHeaders[index]?.toLowerCase() === 'proxy-authorization') {
      count += 1
    }
  }
  return count === 1 ? (request.headers['proxy-authorization'] ?? null) : null
}

export function parseProcessProxyTarget(
  raw: string | undefined,
  kind: 'http' | 'upgrade' | 'connect'
): ProcessProxyTarget {
  if (!raw || /[\p{Cc}\s]/u.test(raw)) {
    throw new Error('Invalid proxy destination')
  }
  const url = new URL(kind === 'connect' ? `https://${raw}` : raw)
  if (
    url.username ||
    url.password ||
    url.hash ||
    (kind === 'connect' &&
      (url.pathname !== '/' || url.search || !/^(?:\[[^\]]+\]|[^:]+):\d+$/u.test(raw))) ||
    (kind === 'http' && url.protocol !== 'http:' && url.protocol !== 'https:') ||
    (kind === 'upgrade' && !['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol))
  ) {
    throw new Error('Invalid proxy destination')
  }
  if (kind === 'upgrade') {
    url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:'
  }
  const destination = parseNetworkMonitorDestination(url.toString())
  if (!destination) {
    throw new Error('Invalid proxy destination')
  }
  return { ...destination, url }
}

export function processProxyAuthority(target: Pick<ProcessProxyTarget, 'domain' | 'port'>): string {
  return `${isIP(target.domain) === 6 ? `[${target.domain}]` : target.domain}:${target.port}`
}
