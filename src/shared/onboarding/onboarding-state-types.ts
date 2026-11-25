export type DiscoveryStatusEmitted = 'found' | 'absent' | 'imported'

export type OnboardingOutcome = 'completed' | 'dismissed'

export type OnboardingChecklistState = {
  addedRepo: boolean
  choseAgent: boolean
  ranFirstAgent: boolean
  ranSecondAgentOnSameTask: boolean
  triedCmdJ: boolean
  shapedSidebar: boolean
  reviewedDiff: boolean
  openedPr: boolean
  addedFolder: boolean
  openedFile: boolean
  ranAgentOnFile: boolean
  dismissed: boolean
}

export type OnboardingState = {
  // Version changed step meanings so migrations cannot replay over new progress.
  flowVersion: number
  closedAt: number | null
  outcome: OnboardingOutcome | null
  // -1 means not started; 1..5 is highest completed step. Keep number for Math.max/min clamping.
  lastCompletedStep: number
  checklist: OnboardingChecklistState
}
