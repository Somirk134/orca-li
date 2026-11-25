// Passive fields from older journals remain readable and are never interpreted as live deliveries.
export type AgentJournalLegacyMessageFields = {
  origin?: string
  automationRun?: unknown
  tookOver?: unknown
  asker?: unknown
  connectorConversation?: { source: string; externalId: string }
  leaveEligible?: true
  connectorDelivery?: unknown
  carriedCards?: unknown[]
  carriedAskers?: unknown[]
  connectorClaim?: unknown
  memorySource?: string
  triggeredBy?: unknown
}
