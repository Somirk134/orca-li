export type StarNagPromptSource =
  | 'threshold'
  | 'force_show'
  | 'agent_value_moment'
  | 'onboarding_completed'

export type StarNagPromptMode = 'gh' | 'web'

export type StarNagPromptSession = {
  source: StarNagPromptSource
  openedRepo?: boolean
  starAttemptPromise?: Promise<boolean>
}
