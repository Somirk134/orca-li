import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { SettingsSearchEntry } from '../search/settings-search'

export function getChatTranslationSearchEntry(t: Translate = translate): SettingsSearchEntry {
  return {
    targetSectionId: 'chat-translation',
    title: t('components.settings.chatTranslation.title', 'Bilingual chat'),
    description: t(
      'components.settings.chatTranslation.description',
      'Review English before sending and translate messages between Chinese and English on demand.'
    )
  }
}
