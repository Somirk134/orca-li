import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { ThemeLook, ThemeLookBase } from './onboarding-theme-looks'
import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import { Trans } from 'react-i18next'

import { i18n } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { ThemeSlotControl, useThemeLooks } from './ThemeLookGallery'
import { ThemeLookCarousel } from './ThemeLookCarousel'
import { ThemeModeControl } from './ThemeModeControl'
import { themeLookSettingsUpdate } from './onboarding-theme-look-settings'

import { useSystemPrefersDark } from '@/hooks/theme/use-system-prefers-dark'

type ThemeStepProps = {
  theme: GlobalSettings['theme']
  onThemeChange: (theme: GlobalSettings['theme']) => void
  settings: GlobalSettings | null
  updateSettings: (updates: Partial<GlobalSettings>) => Promise<void>
  /** Settings as the step found them; each pick replaces only its own mode's slot from here. */
  lookBaseline: GlobalSettings | null
}

export function applyOnboardingThemeSelection(
  id: GlobalSettings['theme'],
  onThemeChange: (theme: GlobalSettings['theme']) => void,
  updateSettings: (updates: Partial<GlobalSettings>) => Promise<void>
): void {
  onThemeChange(id)
  // Persist immediately so later onboarding setting writes cannot reapply the old theme.
  void updateSettings({ theme: id })
}

export function ThemeStep({
  theme,
  onThemeChange,
  settings,
  updateSettings,
  lookBaseline
}: ThemeStepProps) {
  const t = useTranslate()
  const systemPrefersDark = useSystemPrefersDark()
  const osBase: ThemeLookBase = systemPrefersDark ? 'dark' : 'light'
  const [systemSlot, setSystemSlot] = useState<ThemeLookBase | null>(null)
  const { looks, selected } = useThemeLooks(settings, lookBaseline)
  // Why a slot picker under System: both looks persist, and only the OS chooses which one shows.
  const base: ThemeLookBase = theme === 'system' ? (systemSlot ?? osBase) : theme

  const pickLook = (look: ThemeLook): void => {
    if (settings && lookBaseline) {
      void updateSettings(themeLookSettingsUpdate(look, settings, lookBaseline))
    }
  }

  return (
    <div className="space-y-5">
      <section className="space-y-2.5">
        <ThemeSectionHeading
          title={t('components.onboarding.theme.looks.colorMode', 'Color mode')}
        />
        <ThemeModeControl
          value={theme}
          onChange={(id) => {
            setSystemSlot(null)
            applyOnboardingThemeSelection(id, onThemeChange, updateSettings)
          }}
        />
      </section>

      <ThemeLookCarousel
        looks={looks[base]}
        selectedId={selected[base]}
        onPick={pickLook}
        ariaLabel={
          base === 'dark'
            ? t('components.onboarding.theme.looks.darkLooks', 'Dark looks')
            : t('components.onboarding.theme.looks.lightLooks', 'Light looks')
        }
        header={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <ThemeSectionHeading title={t('components.onboarding.theme.looks.themes', 'Theme')} />
            {theme === 'system' && (
              <div className="w-60 shrink-0">
                <ThemeSlotControl value={base} osBase={osBase} onChange={setSystemSlot} />
              </div>
            )}
          </div>
        }
      />

      <div className="space-y-1.5 px-1 text-[12px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <Settings2 className="size-3.5" />
          <span>
            <Trans
              i18n={i18n}
              defaults={t(
                'auto.components.onboarding.ThemeStep.moreTerminalOptions',
                'More terminal options, including font, cursor, and palette, in <settings>Settings → Terminal</settings>'
              )}
              components={{ settings: <span className="font-medium text-foreground" /> }}
            />
          </span>
        </div>
      </div>
    </div>
  )
}

function ThemeSectionHeading({ title }: { title: string }): React.JSX.Element {
  return <h3 className="text-sm font-medium text-foreground">{title}</h3>
}
