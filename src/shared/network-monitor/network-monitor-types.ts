export type NetworkMonitorRule = {
  domain: string
  includeSubdomains: boolean
}

export type NetworkMonitorSource = 'app-http' | 'desktop' | 'browser' | 'terminal' | 'agent'
export type NetworkMonitorProtocol = 'http' | 'https' | 'ws' | 'wss'
export type NetworkMonitorDecision = 'allowed' | 'blocked' | 'unavailable'

export type NetworkMonitorState = {
  enabled: boolean
  rules: NetworkMonitorRule[]
  revision: string
  status: 'ready' | 'unavailable'
  processProxy?: 'ready' | 'not-started' | 'unsupported' | 'unavailable'
}

export type NetworkMonitorActivity = {
  id: number
  timestamp: number
  domain: string
  port: number
  protocol: NetworkMonitorProtocol
  source: NetworkMonitorSource
  decision: NetworkMonitorDecision
  matchedRule?: NetworkMonitorRule
  sessionId?: string
  bytesSent?: number
  bytesReceived?: number
  connectionState?: 'open' | 'closed'
}

export type NetworkMonitorActivityPage = {
  entries: NetworkMonitorActivity[]
  epoch: string
}

export type NetworkMonitorConfigInput = {
  enabled: boolean
  rules: NetworkMonitorRule[]
  expectedRevision: string
}

export type NetworkMonitorEvaluation = {
  decision: NetworkMonitorDecision
  matchedRule?: NetworkMonitorRule
  activityId?: number
}

export type NetworkMonitorApi = {
  getState(): Promise<NetworkMonitorState>
  configure(input: NetworkMonitorConfigInput): Promise<NetworkMonitorState>
  listActivity(input?: { limit?: number }): Promise<NetworkMonitorActivityPage>
  clearActivity(): Promise<{ epoch: string }>
}

export type NetworkMonitorService = NetworkMonitorApi & {
  ready: Promise<void>
  reload(): Promise<NetworkMonitorState>
  evaluate(
    url: string,
    source: NetworkMonitorSource,
    context?: { sessionId?: string }
  ): NetworkMonitorEvaluation | null
  recordTransfer(
    activityId: number,
    transfer: { bytesSent: number; bytesReceived: number; connectionState: 'open' | 'closed' }
  ): void
  shouldIntercept(): boolean
  subscribe(listener: () => void): () => void
}
