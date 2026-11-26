import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'

export const PRIVACY_SETTING_ANCHORS = {
  overview: 'privacy-overview',
  diagnostics: 'privacy-diagnostics',
  networkMonitor: 'privacy-network-monitor'
} as const

export const getPrivacyPaneSearchEntries = createLocalizedCatalog(() => [
  {
    targetSectionId: PRIVACY_SETTING_ANCHORS.networkMonitor,
    title: translate('settings.networkMonitor.title', 'Network monitoring'),
    description: translate(
      'settings.networkMonitor.searchDescription',
      'Monitor covered network requests and block domains on the selected host.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.networkMonitor.keywordNetwork', 'network'),
      ...translateSearchKeyword('settings.networkMonitor.keywordTraffic', 'traffic'),
      ...translateSearchKeyword('settings.networkMonitor.keywordDomain', 'domain'),
      ...translateSearchKeyword('settings.networkMonitor.keywordBlock', 'block'),
      ...translateSearchKeyword('settings.networkMonitor.keywordRequest', 'request')
    ]
  },
  {
    targetSectionId: PRIVACY_SETTING_ANCHORS.diagnostics,
    title: translate('auto.components.settings.privacy.search.6d258d2ed6', 'Diagnostics'),
    description: translate(
      'auto.components.settings.privacy.search.8b08f32366',
      'App diagnostics and support sharing controls.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.privacy.search.c0494ff48a',
        'diagnostics'
      ),
      ...translateSearchKeyword('auto.components.settings.privacy.search.1686c07fee', 'support')
    ]
  }
])
