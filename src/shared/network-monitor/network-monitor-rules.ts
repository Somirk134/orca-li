import { z } from 'zod'
import type { NetworkMonitorProtocol, NetworkMonitorRule } from './network-monitor-types'

const Rule = z.object({ domain: z.string().max(1024), includeSubdomains: z.boolean() }).strict()
const Rules = z.array(Rule).max(200)
const INVALID_DOMAIN = 'Enter a domain or IP address without a URL, port, or path.'

function isIpAddress(domain: string): boolean {
  return domain.includes(':') || /^\d+\.\d+\.\d+\.\d+$/u.test(domain)
}

function normalizeDomain(value: string): string {
  const domain = value.trim()
  if (
    !domain ||
    /\p{Cc}/u.test(value) ||
    /[\s/\\?#@%*]/u.test(domain) ||
    (domain.startsWith('[') && !domain.endsWith(']'))
  ) {
    throw new Error(INVALID_DOMAIN)
  }
  let hostname: string
  try {
    const host = domain.includes(':') && !domain.startsWith('[') ? `[${domain}]` : domain
    hostname = new URL(`http://${host}`).hostname.toLowerCase()
  } catch {
    throw new Error(INVALID_DOMAIN)
  }
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return hostname.slice(1, -1)
  }
  hostname = hostname.replace(/\.$/u, '')
  if (
    !hostname ||
    hostname.length > 253 ||
    hostname.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))
  ) {
    throw new Error(INVALID_DOMAIN)
  }
  return hostname
}

export function normalizeNetworkMonitorRule(value: NetworkMonitorRule): NetworkMonitorRule {
  const parsed = Rule.safeParse(value)
  if (!parsed.success) {
    throw new Error(INVALID_DOMAIN)
  }
  const domain = normalizeDomain(parsed.data.domain)
  if (parsed.data.includeSubdomains && isIpAddress(domain)) {
    throw new Error('IP address rules cannot include subdomains.')
  }
  return { domain, includeSubdomains: parsed.data.includeSubdomains }
}

export function normalizeNetworkMonitorRules(
  value: readonly NetworkMonitorRule[]
): NetworkMonitorRule[] {
  const parsed = Rules.safeParse(value)
  if (!parsed.success) {
    throw new Error('Use up to 200 valid network blocking rules.')
  }
  const rules = new Map<string, NetworkMonitorRule>()
  for (const input of parsed.data) {
    const rule = normalizeNetworkMonitorRule(input)
    const previous = rules.get(rule.domain)
    rules.set(rule.domain, {
      domain: rule.domain,
      includeSubdomains: rule.includeSubdomains || previous?.includeSubdomains === true
    })
  }
  return [...rules.values()]
}

export function parseNetworkMonitorDestination(url: string): {
  domain: string
  port: number
  protocol: NetworkMonitorProtocol
} | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    if (/^\s*(?:https?|wss?):/iu.test(url)) {
      throw new Error('The network destination is invalid.')
    }
    return null
  }
  const protocol = parsed.protocol.slice(0, -1)
  if (protocol !== 'http' && protocol !== 'https' && protocol !== 'ws' && protocol !== 'wss') {
    return null
  }
  const port = parsed.port
    ? Number(parsed.port)
    : protocol === 'https' || protocol === 'wss'
      ? 443
      : 80
  if (port < 1 || port > 65535) {
    throw new Error('The network destination is invalid.')
  }
  return { domain: normalizeDomain(parsed.hostname), port, protocol }
}

export function matchingNetworkMonitorRule(
  domain: string,
  rules: readonly NetworkMonitorRule[]
): NetworkMonitorRule | undefined {
  return rules.find(
    (rule) =>
      domain === rule.domain || (rule.includeSubdomains && domain.endsWith(`.${rule.domain}`))
  )
}
