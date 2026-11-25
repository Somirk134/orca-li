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
import { retireAppPluginSettings } from '../../shared/settings/retired-app-plugin-settings'

vi.mock('electron', () => ({
  app: { getPath: () => testState.dir },
  safeStorage: { isEncryptionAvailable: () => false }
}))

beforeEach(() => {
  testState.dir = mkdtempSync(join(tmpdir(), 'orca-plugin-settings-migration-'))
})

afterEach(async () => {
  await closeTestStores()
  rmSync(testState.dir, { recursive: true, force: true })
})

it('retires application plugins without losing terminal palettes or ordinary profile choices across writes and restart', async () => {
  const legacy = {
    settings: {
      uiLanguage: 'plugin:acme.language/zh',
      uiLanguageBeforePlugin: 'zh',
      terminalFontSize: 17,
      theme: 'dark',
      pluginAppTheme: 'plugin:acme.theme/app',
      themeBeforePlugin: 'system',
      pluginAppThemeLight: 'match-terminal',
      pluginAppThemeDark: 'plugin:acme.theme/app',
      editorThemeLight: 'dark',
      editorThemeDark: 'plugin:acme.theme/app',
      terminalThemeDark: 'plugin:acme.theme/terminal-dark',
      terminalThemeLight: 'plugin:acme.theme/terminal-light',
      terminalColorOverridesSplit: true,
      terminalColorOverrides: { cursor: '#abcdef' },
      terminalColorOverridesLight: { foreground: '#123456' },
      terminalPluginPalettes: [
        {
          id: 'plugin:acme.theme/terminal-dark',
          colors: {
            background: '#101010',
            foreground: '#eeeeee',
            cursor: '#ffffff',
            black: '#000000'
          }
        },
        {
          id: 'plugin:acme.theme/terminal-light',
          colors: { background: '#fafafa', foreground: '#111111', black: '#101010' }
        }
      ],
      pluginSystemEnabled: true,
      pluginConsents: { 'acme.theme': 'retired-consent' }
    },
    ui: { rightSidebarTab: 'plugin:acme.theme/panel', pluginsAlphaNoticeDismissed: true }
  }
  const expected = {
    uiLanguage: 'zh',
    terminalFontSize: 17,
    theme: 'system',
    appThemeLight: 'match-terminal',
    appThemeDark: null,
    editorThemeLight: 'dark',
    editorThemeDark: null,
    terminalThemeDark: 'Ghostty Default Style Dark',
    terminalThemeLight: 'Builtin Tango Light',
    terminalColorOverrides: {
      background: '#101010',
      foreground: '#eeeeee',
      cursor: '#abcdef',
      black: '#000000'
    },
    terminalColorOverridesLight: { background: '#fafafa', foreground: '#123456', black: '#101010' }
  }
  writeDataFile(legacy)
  const store = createStore()
  expect(store.getSettings()).toMatchObject(expected)
  expect(store.getUI().rightSidebarTab).toBe('explorer')
  store.updateSettings({ terminalFontSize: 19 })
  expect(store.getSettings()).toMatchObject({ ...expected, terminalFontSize: 19 })
  await store.flushAsync()
  await closeTestStores()
  expect(createStore().getSettings()).toMatchObject({ ...expected, terminalFontSize: 19 })
  expect(JSON.parse(readPersistedStateJson()).settings).not.toHaveProperty('terminalPluginPalettes')
  expect(readPersistedStateJson()).not.toContain('retired-consent')
  expect(JSON.parse(readPersistedStateJson()).ui).not.toHaveProperty('pluginsAlphaNoticeDismissed')

  const inactive = normalizeProfileProjectState(JSON.parse(JSON.stringify(legacy)))
  expect(inactive.settings).toMatchObject(expected)
  expect(retireAppPluginSettings(inactive.settings)).toEqual(inactive.settings)
  expect(retireAppPluginSettings({ terminalFontSize: 23 })).toEqual({ terminalFontSize: 23 })
})
