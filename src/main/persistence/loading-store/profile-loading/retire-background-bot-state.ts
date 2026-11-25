import type { PersistedState } from '../../../../shared/orca-profiles/persisted-state-types'

const RETIRED_BOT_KEYS = ['bots', 'botsNewerAgents', 'botOrder', 'botsPermissionDefaultMigrated']
const RETIRED_AUTOMATION_KEYS = ['bot', 'on', 'once']

function isRetiredAutomation(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    RETIRED_AUTOMATION_KEYS.some((key) => Object.hasOwn(value, key))
  )
}

/** Archive complete definitions before normalizers can reinterpret their execution target. */
export function retireBackgroundBotState<T extends Partial<PersistedState>>(
  state: T
): { state: T; changed: boolean } {
  const retiredEntries = Object.entries(state).filter(([key]) => RETIRED_BOT_KEYS.includes(key))
  const automations = Array.isArray(state.automations) ? state.automations : []
  const retiredAutomations = automations.filter(isRetiredAutomation)
  if (retiredEntries.length === 0 && retiredAutomations.length === 0) {
    return { state, changed: false }
  }
  const archive = state.retiredBackgroundBotState
  if (
    archive !== undefined &&
    (typeof archive !== 'object' || archive === null || Array.isArray(archive))
  ) {
    throw new Error('Invalid retired background Bot archive')
  }
  if (archive?.profileStates !== undefined && !Array.isArray(archive.profileStates)) {
    throw new Error('Invalid retired background Bot profile archive')
  }
  if (archive?.automations !== undefined && !Array.isArray(archive.automations)) {
    throw new Error('Invalid retired background Bot automation archive')
  }
  const next = { ...state }
  for (const key of RETIRED_BOT_KEYS) {
    Reflect.deleteProperty(next, key)
  }
  const archivedAutomations = Array.isArray(archive?.automations) ? archive.automations : []
  next.retiredBackgroundBotState = {
    ...archive,
    ...(retiredEntries.length > 0
      ? {
          profileStates: [
            ...(Array.isArray(archive?.profileStates) ? archive.profileStates : []),
            Object.fromEntries(retiredEntries)
          ]
        }
      : {}),
    ...(retiredAutomations.length > 0
      ? { automations: [...archivedAutomations, ...retiredAutomations] }
      : {})
  }
  if (retiredAutomations.length > 0) {
    next.automations = automations.filter((automation) => !isRetiredAutomation(automation))
  }
  return { state: next, changed: true }
}
