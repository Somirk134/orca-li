import type { Automation } from '../../../shared/automations/automation-definition'

/** Retire each removed app plugin's ownership once, preserving tasks the person later resumes. */
export function retireAppPluginAutomations(
  automations: readonly Automation[],
  endedAt = Date.now()
): { automations: Automation[]; changed: boolean } {
  let changed = false
  const retired = automations.map((automation) => {
    if (automation.createdBy?.kind !== 'plugin' || automation.createdBy.endedAt !== undefined) {
      return automation
    }
    changed = true
    return {
      ...automation,
      enabled: false,
      createdBy: { ...automation.createdBy, endedAt },
      updatedAt: endedAt
    }
  })
  return { automations: retired, changed }
}
