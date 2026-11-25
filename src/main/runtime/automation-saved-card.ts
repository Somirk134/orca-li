import type { Automation } from '../../shared/automations/automation-definition'
import { automationFacts } from '../../shared/automations/history/automation-history-facts'
import { appendOrcaChatCard } from './orca-chat-card'

/** Show what a chat's agent saved in that chat only. Never fails the save. */
export function recordAutomationSavedCard(
  callerSessionId: string | undefined,
  change: 'created' | 'updated',
  automation: Automation
): void {
  const body = {
    kind: 'automation-saved' as const,
    change,
    automation: automationFacts(automation)
  }
  if (callerSessionId) {
    appendOrcaChatCard(callerSessionId, body, 'showing a saved automation in its chat')
  }
}
