import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { useAppStore } from '../../../../store'
import { TERMINAL_THEME_CATALOG } from '../../../../../../shared/terminal-themes/terminal-theme-catalog'
import { SettingsGroup } from '../../section-layout/SettingsGroup'
import { TerminalAppearanceSection } from './TerminalAppearanceSection'

function TerminalAppearanceFixture(): React.JSX.Element {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  if (!settings) {
    throw new Error('The appearance fixture requires settings.')
  }
  return (
    <SettingsGroup>
      <TerminalAppearanceSection
        settings={settings}
        updateSettings={updateSettings}
        systemPrefersDark={settings.theme !== 'light'}
        terminalFontSuggestions={['Geist Mono', 'Menlo']}
      />
    </SettingsGroup>
  )
}

function setup(): void {
  useAppStore.setState({
    updateSettings: async (updates) => {
      const settings = useAppStore.getState().settings
      if (!settings) {
        throw new Error('The appearance fixture requires settings.')
      }
      useAppStore.setState({ settings: { ...settings, ...updates } })
    }
  })
}

export const defaults = defineFixture({
  width: 840,
  setup,
  render: () => <TerminalAppearanceFixture />
})

export const savedGhosttyTheme = defineFixture({
  ...defaults,
  setup: () => {
    setup()
    const settings = useAppStore.getState().settings
    if (!settings) {
      throw new Error('The appearance fixture requires settings.')
    }
    useAppStore.setState({
      settings: {
        ...settings,
        terminalThemeDark: 'custom:ghostty:fixture-nord',
        terminalCustomThemes: [
          {
            id: 'ghostty:fixture-nord',
            name: 'Nord (Ghostty)',
            source: 'ghostty',
            mode: 'dark',
            terminal: TERMINAL_THEME_CATALOG.Nord,
            importedAt: '2026-01-01T00:00:00.000Z'
          }
        ]
      }
    })
  }
})
