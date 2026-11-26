import {
  getProxyBypassRulesFromEnvironment,
  normalizeProxyUrl
} from '../../../shared/network/network-proxy'
import {
  matchesProxyBypassRules,
  selectBrowserNetworkTunnelProxy,
  type BrowserNetworkTunnelProxy
} from '../../browser/network/tunnels/browser-network-tunnel-proxy-selection'
import type { ProcessProxyRoute, ProcessProxyTarget } from './process-proxy-routes'

export function selectProcessProxyUpstream(
  route: ProcessProxyRoute,
  target: ProcessProxyTarget
): BrowserNetworkTunnelProxy {
  const configured = normalizeProxyUrl(route.proxySettings?.httpProxyUrl)
  if (!configured.ok) {
    throw new Error('Invalid upstream proxy')
  }
  const destination = { host: target.domain, port: target.port }
  if (configured.value) {
    return selectBrowserNetworkTunnelProxy(destination, route.proxySettings ?? null, {})
  }
  const keys =
    target.protocol === 'http' || target.protocol === 'ws'
      ? ['HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy']
      : ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy']
  const raw = keys.map((key) => route.environment[key]).find(Boolean)
  const selected = normalizeProxyUrl(raw)
  if (!selected.ok) {
    throw new Error('Invalid upstream proxy')
  }
  if (
    !selected.value ||
    matchesProxyBypassRules(
      destination,
      `<-loopback>;${getProxyBypassRulesFromEnvironment(route.environment)}`,
      'no-proxy'
    )
  ) {
    return { kind: 'direct' }
  }
  const url = new URL(selected.value)
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    return { kind: 'http', url }
  }
  if (url.protocol === 'socks:' || url.protocol === 'socks5:') {
    return { kind: 'socks5', url }
  }
  return { kind: 'unsupported', protocol: url.protocol }
}
