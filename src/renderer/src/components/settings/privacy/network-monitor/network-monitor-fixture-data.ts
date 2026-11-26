import type {
  NetworkMonitorActivity,
  NetworkMonitorState
} from '../../../../../../shared/network-monitor/network-monitor-types'

export const initialState: NetworkMonitorState = {
  enabled: false,
  rules: [{ domain: 'telemetry.example.com', includeSubdomains: true }],
  revision: 'initial-revision',
  status: 'ready',
  processProxy: 'ready'
}

export const activity: NetworkMonitorActivity[] = [
  {
    id: -2,
    timestamp: Date.UTC(2026, 10, 26, 4, 12, 33),
    domain: 'api.agent.example.com',
    port: 443,
    protocol: 'https',
    source: 'agent',
    decision: 'allowed',
    bytesSent: 1536,
    bytesReceived: 57344,
    connectionState: 'open'
  },
  {
    id: -1,
    timestamp: Date.UTC(2026, 10, 26, 4, 12, 31),
    domain: 'packages.example.com',
    port: 443,
    protocol: 'https',
    source: 'terminal',
    decision: 'allowed',
    bytesSent: 512,
    bytesReceived: 2048,
    connectionState: 'closed'
  },
  {
    id: 2,
    timestamp: Date.UTC(2026, 10, 26, 4, 12, 30),
    domain: 'telemetry.example.com',
    port: 443,
    protocol: 'https',
    source: 'desktop',
    decision: 'blocked',
    matchedRule: { domain: 'telemetry.example.com', includeSubdomains: true }
  },
  {
    id: 1,
    timestamp: Date.UTC(2026, 10, 26, 4, 12, 28),
    domain: 'api.example.com',
    port: 443,
    protocol: 'https',
    source: 'app-http',
    decision: 'allowed'
  }
]
