import type { AutomationScheduleRefusalHints } from '../../shared/automations/scheduling/automation-schedule-refusal'

const ONE_TIME_RUN = 'create a disabled automation and run it with `orca automations run <id>`'

export const TRIGGER_REPEATS_NOTE = `A trigger always repeats; for a single run, ${ONE_TIME_RUN} instead of a schedule.`

export const TRIGGER_REFUSAL_HINTS: AutomationScheduleRefusalHints = {
  extraForms: 'hourly, daily, weekdays, weekly',
  oneTimeRun: `For a single run, ${ONE_TIME_RUN}.`
}
