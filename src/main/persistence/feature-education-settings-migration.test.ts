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

it('retires saved tracking state while preserving normal settings and feature-tip choices across restart', async () => {
  writeDataFile({
    settings: {
      uiLanguage: 'zh',
      terminalFontSize: 17,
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
      featureInteractions: {
        'workspace-board': { firstInteractedAt: 100, interactionCount: 12 }
      }
    }
  })
  const store = createStore()
  const expectedEducation = {
    chatUiLaunchTipCohort: 'treatment-center',
    browserExtensionsBanner: {
      banner: 'colored_bring',
      assignedAt: 1000,
      hadExtensions: true
    }
  }
  expect(store.getSettings()).toMatchObject({
    uiLanguage: 'zh',
    terminalFontSize: 17,
    featureEducation: expectedEducation
  })
  expect(store.getSettings()).not.toHaveProperty('telemetry')
  store.updateSettings({ featureEducation: { chatUiLaunchTipButtonEmphasis: 'swapped' } })
  await store.flushAsync()
  await closeTestStores()

  const saved = JSON.parse(readPersistedStateJson())
  expect(saved).not.toHaveProperty('featureInteractionTelemetryBuckets')
  expect(saved.settings).not.toHaveProperty('telemetry')
  expect(saved.ui.featureInteractions['workspace-board']).toEqual({ firstInteractedAt: 100 })
  expect(readPersistedStateJson()).not.toContain('retired-install-id')
  expect(createStore().getSettings()).toMatchObject({
    uiLanguage: 'zh',
    terminalFontSize: 17,
    featureEducation: { ...expectedEducation, chatUiLaunchTipButtonEmphasis: 'swapped' }
  })
})
