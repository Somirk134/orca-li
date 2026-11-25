import type { Automation } from '../../shared/automations/automation-definition'
import type { AutomationRun } from '../../shared/automations/history/automation-run'
import type { Store } from '../persistence/loading-store/store'
import type { AutomationRunWriter } from './run-history/run-writer'
import type { AutomationRunTargetResult } from './ownership/run-target-resolution'
import { missedBeyondGrace, recordMissedRun } from './dispatch/dispatch-refusal'
import type { AutomationRunFailure } from '../../shared/automations/history/automation-run-failure-copy'

export type AutomationTriggerRunContext = {
  store: Pick<Store, 'listAutomations' | 'listAutomationRuns' | 'getLatestAutomationOccurrence'>
  runs: AutomationRunWriter
  /** The wait the wake gate imposed before this scheduler pass. */
  wakeGateDelayMs: number
  /** The automation's dispatch lane; the operation must not dispatch itself. */
  inLane<T>(automationId: string, operation: () => Promise<T>): Promise<T>
  describeRefusal(target: AutomationRunTargetResult): Promise<AutomationRunFailure | null>
  resolveTarget(automation: Automation): AutomationRunTargetResult
  dispatch(
    automation: Automation,
    run: AutomationRun,
    target: AutomationRunTargetResult
  ): Promise<AutomationRun>
  /** Detached so due runs start together; `afterCreate` runs first, ahead of a blocked lane. */
  launch(
    automation: Automation,
    run: AutomationRun,
    target: AutomationRunTargetResult,
    afterCreate?: () => Promise<unknown>
  ): void
}

export async function runScheduledOccurrence(
  ctx: AutomationTriggerRunContext,
  automation: Automation,
  now: number
): Promise<void> {
  const scheduledFor = ctx.store.getLatestAutomationOccurrence(automation, now)
  if (scheduledFor === null) {
    await ctx.runs.advanceNextRun(automation.id, now)
    return
  }
  if (missedBeyondGrace({ automation, scheduledFor, now, wakeGateDelayMs: ctx.wakeGateDelayMs })) {
    await recordMissedRun({ runs: ctx.runs, automation, scheduledFor })
    await ctx.runs.advanceNextRun(automation.id, now)
    return
  }

  // Fold recurring refusals before creating rows so they do not evict real run history.
  const target = ctx.resolveTarget(automation)
  const refusal = await ctx.describeRefusal(target)
  // Once WSL owns the schedule, avoid churning skips on the retained local copy.
  if (refusal?.errorCode === 'wslMoveOwnedByHost') {
    await ctx.runs.advanceNextRun(automation.id, now)
    return
  }
  if (refusal && (await ctx.runs.repeatSkip(automation.id, refusal.error, scheduledFor))) {
    await ctx.runs.advanceNextRun(automation.id, now)
    return
  }

  const run = await ctx.runs.createRun(automation, scheduledFor)
  ctx.launch(automation, run, target, () => ctx.runs.advanceNextRun(automation.id, now))
}
