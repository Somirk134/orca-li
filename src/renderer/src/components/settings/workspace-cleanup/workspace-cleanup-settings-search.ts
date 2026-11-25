import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import type { SettingsSearchEntry } from '../search/settings-search'
import { translateSearchKeyword } from '../search/settings-search-keywords'

function cleanupKeywords(): string[] {
  return [
    ...translateSearchKeyword('components.settings.workspaceCleanup.search.cleanup', 'cleanup'),
    ...translateSearchKeyword('components.settings.workspaceCleanup.search.cleanUp', 'clean up'),
    ...translateSearchKeyword('components.settings.workspaceCleanup.search.delete', 'delete')
  ]
}

/** One entry per searchable row; each row's SearchableSetting uses the same title. */
export const getWorkspaceCleanupSettingsSearchParts = createLocalizedCatalog(
  () =>
    ({
      review: {
        title: translate('components.settings.workspaceCleanup.manual.review', 'Review workspaces'),
        description: translate(
          'components.settings.workspaceCleanup.manual.description',
          'See every workspace and choose which to delete.'
        ),
        keywords: [
          ...cleanupKeywords(),
          ...translateSearchKeyword('components.settings.workspaceCleanup.search.manual', 'manual')
        ]
      }
    }) satisfies Record<string, SettingsSearchEntry>
)

export function getWorkspaceCleanupSettingsSearchEntries(): SettingsSearchEntry[] {
  return Object.values(getWorkspaceCleanupSettingsSearchParts())
}
