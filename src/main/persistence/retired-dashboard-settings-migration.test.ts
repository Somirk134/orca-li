import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  closeTestStores,
  createStore,
  readPersistedState,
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
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-dashboard-settings-migration-'))
})

afterEach(async () => {
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
})

it.each([false, true])(
  'retires separate-window preferences and preserves dashboard settings with saved bounds %s',
  async (savedBounds) => {
    const currentStore = createStore()
    await currentStore.flushAsync()
    await closeTestStores()
    const current = readPersistedState()
    const legacy = {
      ...current,
      settings: {
        ...current.settings,
        uiLanguage: 'zh',
        terminalFontSize: 17,
        experimentalAgentDashboardPopout: true,
        experimentalAgentDashboardMode: 'popout',
        experimentalAgentDashboardShowIdle: true
      },
      ui: {
        ...current.ui,
        windowBounds: { x: 30, y: 40, width: 1200, height: 800 },
        ...(savedBounds
          ? { dashboardPopoutBounds: { x: 100, y: 100, width: 900, height: 600 } }
          : {})
      }
    }
    const expectedSettings = {
      uiLanguage: 'zh',
      terminalFontSize: 17,
      experimentalAgentDashboardPopout: true,
      experimentalAgentDashboardShowIdle: true
    }
    writeDataFile(legacy)
    const store = createStore()
    expect(store.getSettings()).toMatchObject(expectedSettings)
    expect(store.getSettings()).not.toHaveProperty('experimentalAgentDashboardMode')
    expect(store.getUI().windowBounds).toEqual({ x: 30, y: 40, width: 1200, height: 800 })
    expect(store.getUI()).not.toHaveProperty('dashboardPopoutBounds')
    await store.flushAsync()
    await closeTestStores()

    expect(readPersistedStateJson()).not.toMatch(
      /experimentalAgentDashboardMode|dashboardPopoutBounds/
    )
    expect(createStore().getSettings()).toMatchObject(expectedSettings)

    const inactive = normalizeProfileProjectState(JSON.parse(JSON.stringify(legacy)))
    expect(inactive.settings).toMatchObject(expectedSettings)
    expect(inactive.ui.windowBounds).toEqual({ x: 30, y: 40, width: 1200, height: 800 })
    expect(JSON.stringify(inactive)).not.toMatch(
      /experimentalAgentDashboardMode|dashboardPopoutBounds/
    )
  }
)
