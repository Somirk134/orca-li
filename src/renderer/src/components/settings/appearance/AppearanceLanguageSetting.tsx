import type { UiLanguage } from '../../../../../shared/i18n/ui-language'
import { normalizeUiLanguage } from '../../../../../shared/i18n/ui-language'
import { UI_LANGUAGE_CHOICES, getUiLanguageChoiceLabel } from '@/i18n/supported-languages'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsSearchableSelect } from '../form-controls/SettingsSearchableSelect'
import { getLanguageEntries } from './appearance-search'

export function AppearanceLanguageSetting({
  uiLanguage,
  forceVisible
}: {
  uiLanguage: UiLanguage
  forceVisible: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const updateSettings = useAppStore((s) => s.updateSettings)
  const entry = getLanguageEntries()[0]
  const title = t('settings.appearance.language.title', 'Language')
  return (
    <SearchableSetting
      title={title}
      description={entry?.description}
      keywords={entry?.keywords ?? []}
      forceVisible={forceVisible}
      id="appearance-language"
    >
      <SettingsRow
        label={title}
        control={
          <SettingsSearchableSelect
            ariaLabel={title}
            value={uiLanguage}
            allowReselect
            onValueChange={(value) =>
              void updateSettings({ uiLanguage: normalizeUiLanguage(value) })
            }
            searchPlaceholder={t(
              'auto.components.settings.SettingsSearchableSelect.searchLanguages',
              'Search languages…'
            )}
            groups={[
              {
                key: 'built-in',
                options: UI_LANGUAGE_CHOICES.map((choice) => ({
                  value: choice.value,
                  label: getUiLanguageChoiceLabel(choice, t),
                  keywords: [choice.value],
                  lang: choice.value === 'system' ? undefined : choice.value
                }))
              }
            ]}
          />
        }
      />
    </SearchableSetting>
  )
}
