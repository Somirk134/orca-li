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
import { normalizeProfileProjectState } from '../orca-profiles/project-transfer/profile-project-state-file'

vi.mock('electron', () => ({
  app: { getPath: () => testState.dir },
  safeStorage: { isEncryptionAvailable: () => false }
}))

beforeEach(() => {
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-device-settings-migration-'))
})

afterEach(async () => {
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
})

it('retires removed feature settings on active and inactive profiles while preserving ordinary preferences', async () => {
  const legacy = {
    settings: {
      uiLanguage: 'zh',
      terminalFontSize: 17,
      experimentalEphemeralVms: true,
      mobileEmulatorEnabled: true,
      mobileEmulatorDefaultDeviceUdid: 'retired-device',
      mobileEmulatorOpeningMode: 'specific',
      mobileEmulatorRecentDevices: [{ udid: 'retired-device', name: 'iPhone' }],
      androidSdkPath: '/retired-sdk'
    },
    ui: {
      mobileEmulatorTabIntroDismissed: true,
      mobileEmulatorAgentSetupDismissed: true,
      browserImportHintHidden: true
    }
  }
  writeDataFile(legacy)
  const store = createStore()
  expect(store.getSettings()).toMatchObject({ uiLanguage: 'zh', terminalFontSize: 17 })
  await store.flushAsync()
  await closeTestStores()

  const savedJson = readPersistedStateJson()
  expect(savedJson).not.toMatch(
    /experimentalEphemeralVms|mobileEmulator|androidSdkPath|retired-device|retired-sdk/
  )
  expect(JSON.parse(savedJson).ui.browserImportHintHidden).toBe(true)
  expect(createStore().getSettings()).toMatchObject({ uiLanguage: 'zh', terminalFontSize: 17 })

  const inactive = normalizeProfileProjectState(JSON.parse(JSON.stringify(legacy)))
  expect(inactive.settings).toMatchObject({ uiLanguage: 'zh', terminalFontSize: 17 })
  expect(inactive.ui.browserImportHintHidden).toBe(true)
  expect(JSON.stringify(inactive)).not.toMatch(
    /experimentalEphemeralVms|mobileEmulator|androidSdkPath|retired-device|retired-sdk/
  )
})
