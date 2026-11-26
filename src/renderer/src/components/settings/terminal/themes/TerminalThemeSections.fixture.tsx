import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { useAppStore } from '../../../../store'
import { TERMINAL_THEME_CATALOG } from '../../../../../../shared/terminal-themes/terminal-theme-catalog'
import { Toaster } from '../../../ui/sonner'
import { SettingsGroup } from '../../section-layout/SettingsGroup'
import { TerminalThemeCatalogSection } from './TerminalThemeSections'

function TerminalThemesFixture(): React.JSX.Element {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  if (!settings) {
    throw new Error('The theme fixture requires settings.')
  }
  return (
    <>
      <SettingsGroup>
        <TerminalThemeCatalogSection
          settings={settings}
          systemPrefersDark={settings.theme !== 'light'}
          updateSettings={updateSettings}
          previewFontFamily={null}
          preferredTarget="dark"
        />
      </SettingsGroup>
      <Toaster />
    </>
  )
}

function setup(): void {
  useAppStore.setState({
    updateSettings: async (updates) => {
      const settings = useAppStore.getState().settings
      if (!settings) {
        throw new Error('The theme fixture requires settings.')
      }
      useAppStore.setState({ settings: { ...settings, ...updates } })
    }
  })
}

export const defaults = defineFixture({
  width: 840,
  setup,
  render: () => <TerminalThemesFixture />
})

export const pickerOpen = defineFixture({
  ...defaults,
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('button[role="combobox"]')?.click()
  }
})

export const savedWarpTheme = defineFixture({
  ...defaults,
  setup: () => {
    setup()
    const settings = useAppStore.getState().settings
    if (!settings) {
      throw new Error('The theme fixture requires settings.')
    }
    useAppStore.setState({
      settings: {
        ...settings,
        terminalThemeDark: 'custom:warp:fixture-nord',
        terminalCustomThemes: [
          {
            id: 'warp:fixture-nord',
            name: 'Nord (Warp)',
            source: 'warp',
            mode: 'dark',
            terminal: TERMINAL_THEME_CATALOG.Nord,
            importedAt: '2026-01-01T00:00:00.000Z'
          }
        ]
      }
    })
  },
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('button[role="combobox"]')?.click()
  }
})
