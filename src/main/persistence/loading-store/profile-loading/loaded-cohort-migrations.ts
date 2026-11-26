import type { PersistedState } from '../../../../shared/orca-profiles/persisted-state-types'
import { carriedChatUiLaunchSettings } from '../../../../shared/native-chat/settings/native-chat-providers'
import { savedChatUiWithTerminalDefaultView } from '../../applying-settings/terminal-settings-migrations'

import type { StoreRuntimeState } from '../store-runtime-state'

type LoadedCohortMigrationOperationsRuntime = Pick<StoreRuntimeState, 'loadNeedsSave'>

export class LoadedCohortMigrationOperations {
  constructor(private readonly runtime: LoadedCohortMigrationOperationsRuntime) {}

  /** Freezes each rollout's new-or-existing cohort on first load, before a save makes a fresh install look existing. */
  migrateCohortSeeds(state: PersistedState, fileExistedOnLoad: boolean): PersistedState {
    const existingProfile = fileExistedOnLoad && !isUninitializedProfile(state)
    for (const key of [
      'tabSwitchKeybindingSeed',
      'searchKeybindingSeed',
      'nonMacSearchKeybindingSeed'
    ] as const) {
      const existing = state.settings?.[key]
      if (existing === 'legacy' || existing === 'done') {
        continue
      }
      // Freeze each rollout's cohort before saving makes a fresh install appear existing.
      this.runtime.loadNeedsSave = true
      state = {
        ...state,
        settings: {
          ...state.settings,
          [key]: existing === 'pending' || existingProfile ? 'legacy' : 'done'
        }
      }
    }
    if (state.settings?.claudeCodeThemeSyncOffer === undefined) {
      this.runtime.loadNeedsSave = true
      // Why every profile: settings.json is global, so even a fresh profile must not restyle Claude Code unasked.
      state = {
        ...state,
        settings: {
          ...state.settings,
          claudeCodeThemeSync: false,
          claudeCodeThemeSyncOffer: 'pending'
        }
      }
    }
    return state
  }

  migrateChatUiLaunchChoices(state: PersistedState, savedProfile: unknown): PersistedState {
    if (state.nativeChatLaunchChoicesMigrated === true) {
      return state
    }
    this.runtime.loadNeedsSave = true
    const migrated = { ...state, nativeChatLaunchChoicesMigrated: true }
    if (!isRecord(savedProfile) || savedProfile.chatUiLaunchTipAudience !== undefined) {
      return migrated
    }
    const saved = isRecord(savedProfile.settings) ? savedProfile.settings : undefined
    const chatUiOn =
      saved?.experimentalNativeChat === true && !savedChatUiWithTerminalDefaultView(saved)
    return {
      ...migrated,
      settings: {
        ...migrated.settings,
        ...carriedChatUiLaunchSettings(saved?.nativeChatProviders, chatUiOn)
      }
    }
  }

  /** Resume on restart defaults on for new profiles; profiles saved before without a choice keep it off. */
  keepResumeOnRestartOffForExistingProfiles(
    state: PersistedState,
    savedProfile: unknown
  ): PersistedState {
    if (!isRecord(savedProfile)) {
      return state
    }
    const saved = isRecord(savedProfile.settings) ? savedProfile.settings : undefined
    if (typeof saved?.nativeChatResumeWorkOnRestart === 'boolean') {
      return state
    }
    this.runtime.loadNeedsSave = true
    return { ...state, settings: { ...state.settings, nativeChatResumeWorkOnRestart: false } }
  }

  /** New cards are the default for new profiles; profiles saved before without a choice keep Classic. */
  seedWorktreeCardStyle(state: PersistedState, savedProfile: unknown): PersistedState {
    if (!isRecord(savedProfile) || isUninitializedProfile(savedProfile)) {
      return state
    }
    const saved = isRecord(savedProfile.settings) ? savedProfile.settings : undefined
    if (typeof saved?.experimentalNewWorktreeCardStyle === 'boolean') {
      return state
    }
    this.runtime.loadNeedsSave = true
    return { ...state, settings: { ...state.settings, experimentalNewWorktreeCardStyle: false } }
  }

  /** App rail defaults on for new profiles; profiles saved before without a choice keep it off. */
  keepAppRailOffForExistingProfiles(state: PersistedState, savedProfile: unknown): PersistedState {
    if (!isRecord(savedProfile) || isUninitializedProfile(savedProfile)) {
      return state
    }
    const saved = isRecord(savedProfile.settings) ? savedProfile.settings : undefined
    if (typeof saved?.experimentalAppRail === 'boolean') {
      return state
    }
    this.runtime.loadNeedsSave = true
    return { ...state, settings: { ...state.settings, experimentalAppRail: false } }
  }
}

/** Older secondary profiles could contain only the retired tracking settings. */
function isUninitializedProfile(profile: unknown): boolean {
  const settings = isRecord(profile) ? profile.settings : undefined
  return (
    isRecord(profile) &&
    Object.keys(profile).length === 1 &&
    isRecord(settings) &&
    (Object.keys(settings).length === 0 ||
      (Object.keys(settings).length === 1 && isRecord(settings.telemetry)))
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
