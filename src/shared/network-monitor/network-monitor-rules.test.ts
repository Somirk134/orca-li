import { expect, it } from 'vitest'
import {
  matchingNetworkMonitorRule,
  normalizeNetworkMonitorRule,
  normalizeNetworkMonitorRules,
  parseNetworkMonitorDestination
} from './network-monitor-rules'

it('uses the same canonical host identity for rules and requests without widening domain boundaries', () => {
  const rules = normalizeNetworkMonitorRules([
    { domain: '例子.测试.', includeSubdomains: false },
    { domain: 'XN--FSQU00A.XN--0ZWM56D', includeSubdomains: true },
    { domain: 'EXAMPLE.COM.', includeSubdomains: false },
    { domain: '[2001:0DB8:0:0:0:0:0:1]', includeSubdomains: false },
    { domain: '127.1', includeSubdomains: false }
  ])
  expect(rules).toEqual([
    { domain: 'xn--fsqu00a.xn--0zwm56d', includeSubdomains: true },
    { domain: 'example.com', includeSubdomains: false },
    { domain: '2001:db8::1', includeSubdomains: false },
    { domain: '127.0.0.1', includeSubdomains: false }
  ])
  const destination = parseNetworkMonitorDestination('https://sub.例子.测试./private?token=secret')
  expect(destination).toEqual({
    domain: 'sub.xn--fsqu00a.xn--0zwm56d',
    port: 443,
    protocol: 'https'
  })
  expect(matchingNetworkMonitorRule(destination?.domain ?? '', rules)).toEqual(rules[0])
  expect(matchingNetworkMonitorRule('evilxn--fsqu00a.xn--0zwm56d', rules)).toBeUndefined()
  expect(matchingNetworkMonitorRule('example.com.evil.test', rules)).toBeUndefined()
  expect(matchingNetworkMonitorRule('sub.example.com', rules)).toBeUndefined()
  expect(parseNetworkMonitorDestination('ws://[2001:db8::1]:8080/socket')).toEqual({
    domain: '2001:db8::1',
    port: 8080,
    protocol: 'ws'
  })
  expect(parseNetworkMonitorDestination('http://0x7f000001/')).toEqual({
    domain: '127.0.0.1',
    port: 80,
    protocol: 'http'
  })
})

it('rejects ambiguous rule syntax and IP subdomain rules while excluding local protocols', () => {
  for (const domain of [
    'https://example.com',
    'user@example.com',
    'example.com:443',
    '[::1]:80',
    '[::1]trailing',
    '[::1]:80]',
    'example.com/path',
    'example.com?token=secret',
    '*.example.com',
    'example.com..',
    'example%2ecom',
    'example\\.com',
    'bad\n.example.com',
    'example.com\0',
    '-example.com',
    'example_.com',
    `${'a'.repeat(64)}.example.com`
  ]) {
    expect(() => normalizeNetworkMonitorRule({ domain, includeSubdomains: false })).toThrow()
  }
  for (const domain of ['127.0.0.1', '127.1', '::1', '[::1]']) {
    expect(() => normalizeNetworkMonitorRule({ domain, includeSubdomains: true })).toThrow(
      'IP address rules cannot include subdomains'
    )
  }
  expect(() =>
    normalizeNetworkMonitorRules(
      Array.from({ length: 201 }, () => ({ domain: 'example.com', includeSubdomains: false }))
    )
  ).toThrow('200')
  expect(() => parseNetworkMonitorDestination('https://[broken')).toThrow()
  expect(() => parseNetworkMonitorDestination('https://example.com:0')).toThrow()
  expect(parseNetworkMonitorDestination('file:///private/config')).toBeNull()
  expect(parseNetworkMonitorDestination('data:text/plain,private')).toBeNull()
})
