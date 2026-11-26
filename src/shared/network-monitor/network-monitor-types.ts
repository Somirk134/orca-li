export type NetworkMonitorRule = {
  domain: string
  includeSubdomains: boolean
}

export type NetworkMonitorSource = 'app-http' | 'desktop' | 'browser'
export type NetworkMonitorProtocol = 'http' | 'https' | 'ws' | 'wss'
export type NetworkMonitorDecision = 'allowed' | 'blocked' | 'unavailable'

export type NetworkMonitorState = {
  enabled: boolean
  rules: NetworkMonitorRule[]
  revision: string
  status: 'ready' | 'unavailable'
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
}

export type NetworkMonitorApi = {
  getState(): Promise<NetworkMonitorState>
  configure(input: NetworkMonitorConfigInput): Promise<NetworkMonitorState>
  listActivity(input?: { limit?: number }): Promise<NetworkMonitorActivityPage>
  clearActivity(): Promise<{ epoch: string }>
}

export type NetworkMonitorService = NetworkMonitorApi & {
  ready: Promise<void>
  evaluate(url: string, source: NetworkMonitorSource): NetworkMonitorEvaluation | null
  shouldIntercept(): boolean
  subscribe(listener: () => void): () => void
}
