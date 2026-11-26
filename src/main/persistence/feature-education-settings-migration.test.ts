import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  closeTestStores,
  createStore,
  readPersistedStateJson,
  testState,
  writeDataFile
} from './persistence-test-harness'

vi.mock('electron', () => ({
  app: { getPath: () => testState.dir },
  safeStorage: { isEncryptionAvailable: () => false }
}))

beforeEach(() => {
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-settings-migration-'))
})

afterEach(async () => {
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
})

it('retires saved tracking state and education state while preserving normal settings across restart', async () => {
  writeDataFile({
    settings: {
      uiLanguage: 'zh',
      terminalFontSize: 17,
      featureEducation: { chatUiLaunchTipButtonEmphasis: 'swapped' },
      telemetry: {
        optedIn: true,
        installId: 'retired-install-id',
        chatMessageSentDays: { desktop: 21000 },
        chatUiLaunchTipCohort: 'treatment-center',
        browserExtensionsBanner: {
          banner: 'colored_bring',
          assignedAt: 1000,
          hadExtensions: true,
          reported: true
        }
      }
    },
    featureInteractionTelemetryBuckets: { browser: '16+' },
    ui: {
      featureTipsSeenIds: ['chat-ui-here'],
      contextualToursSeenIds: ['browser'],
      contextualToursAutoEligible: true,
      worktreeCardsIntroNoticeSeen: true,
      worktreeCardsUpdateNoticeSeen: true,
      statusBarCompactChangeNoticeDismissed: false,
      usagePercentageDisplayChangeNoticeDismissed: false,
      projectOrderManualDefaultNoticeDismissed: false,
      featureInteractions: {
        'workspace-board': { firstInteractedAt: 100, interactionCount: 12 }
      }
    }
  })
  const store = createStore()
  expect(store.getSettings()).toMatchObject({
    uiLanguage: 'zh',
    terminalFontSize: 17
  })
  expect(store.getSettings()).not.toHaveProperty('telemetry')
  expect(store.getSettings()).not.toHaveProperty('featureEducation')
  store.updateSettings({ terminalFontSize: 18 })
  await store.flushAsync()
  await closeTestStores()

  const saved = JSON.parse(readPersistedStateJson())
  expect(saved).not.toHaveProperty('featureInteractionTelemetryBuckets')
  expect(saved.settings).not.toHaveProperty('telemetry')
  expect(saved.settings).not.toHaveProperty('featureEducation')
  for (const key of [
    'featureTipsSeenIds',
    'contextualToursSeenIds',
    'contextualToursAutoEligible',
    'worktreeCardsIntroNoticeSeen',
    'worktreeCardsUpdateNoticeSeen',
    'statusBarCompactChangeNoticeDismissed',
    'usagePercentageDisplayChangeNoticeDismissed',
    'projectOrderManualDefaultNoticeDismissed'
  ]) {
    expect(saved.ui).not.toHaveProperty(key)
  }
  expect(saved.ui.featureInteractions['workspace-board']).toEqual({ firstInteractedAt: 100 })
  expect(readPersistedStateJson()).not.toContain('retired-install-id')
  expect(createStore().getSettings()).toMatchObject({
    uiLanguage: 'zh',
    terminalFontSize: 18
  })
})

it('carries legacy Chat choices once and preserves a later terminal choice across restart', async () => {
  writeDataFile({
    settings: {
      experimentalNativeChat: true,
      nativeChatProviders: { claude: false }
    }
  })
  const store = createStore()
  expect(store.getSettings()).toMatchObject({
    agentDefaultSurface: 'chat',
    nativeChatProviders: { claude: false }
  })
  store.updateSettings({ agentDefaultSurface: 'terminal', nativeChatProviders: {} })
  await store.flushAsync()
  await closeTestStores()
  const saved = JSON.parse(readPersistedStateJson())
  expect(saved.nativeChatLaunchChoicesMigrated).toBe(true)
  expect(saved).not.toHaveProperty('chatUiLaunchTipAudience')
  expect(createStore().getSettings()).toMatchObject({
    agentDefaultSurface: 'terminal',
    nativeChatProviders: {}
  })
})

it('retires a saved teaching audience without reapplying earlier Chat choices', async () => {
  writeDataFile({
    chatUiLaunchTipAudience: { version: 1, membership: 'eligible', basis: 'chat-ui-off' },
    settings: { agentDefaultSurface: 'chat', nativeChatProviders: { claude: false } }
  })
  const store = createStore()
  expect(store.getSettings()).toMatchObject({
    agentDefaultSurface: 'chat',
    nativeChatProviders: { claude: false }
  })
  await store.flushAsync()
  await closeTestStores()
  const saved = JSON.parse(readPersistedStateJson())
  expect(saved.nativeChatLaunchChoicesMigrated).toBe(true)
  expect(saved).not.toHaveProperty('chatUiLaunchTipAudience')
  expect(createStore().getSettings()).toMatchObject({
    agentDefaultSurface: 'chat',
    nativeChatProviders: { claude: false }
  })
})
