import type { Automation } from '../automation-definition'

export type AutomationOnce = { by?: number }

export type WaitEnding =
  | { kind: 'event'; at: number; actor?: string }
  | { kind: 'deadline'; at: number }
  | { kind: 'expired'; at: number }

export type AutomationEventSource = 'slack' | 'github' | 'linear' | 'webhook' | 'gmail' | 'calendar'

export type AutomationHistoryTrigger = {
  id: string
  source: AutomationEventSource
  event: string
  in?: string[]
  subject?: string
  names?: Record<string, string>
}

/** Passive snapshots keep retired jobs readable without making them executable. */
export type AutomationFacts = Pick<
  Automation,
  'id' | 'name' | 'enabled' | 'nextRunAt' | 'updatedAt' | 'dtstart' | 'rrule' | 'workspaceId'
> & {
  on?: AutomationHistoryTrigger[]
  bot?: { botId: string }
  once?: AutomationOnce
}

export function automationFacts(automation: Automation): AutomationFacts {
  const { id, name, enabled, nextRunAt, updatedAt, dtstart, rrule, workspaceId } = automation
  return { id, name, enabled, nextRunAt, updatedAt, dtstart, rrule, workspaceId }
}

export type AutomationTriggeredBy = {
  source: string
  event?: string
  actor?: string
  actorId?: string
  place?: string
}

export type AutomationRunEvent = {
  triggerId: string
  source: AutomationEventSource
  event: string
  key: string
  subject?: string
  occurredAt: number
  actor?: string
  actorId?: string
  fromOwner?: true
  place?: string
  url?: string
  text?: string
  webhook?: { hookId: string; callId: string; file: string | null; sample?: true; firstCall?: true }
  google?: { account: string; ref: string }
  conversation?: { source: 'slack' | 'github' | 'linear'; externalId: string }
  threadOwner?: {
    conversation: { source: 'slack' | 'github' | 'linear'; externalId: string }
    actsFor: string | null
  }
}
