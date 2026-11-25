import path from 'node:path'

// Shared usage status copy uses an injected translator.
const USAGE_STATUS_COPY_ROOT = path.join('src', 'shared', 'agent-usage', 'status-copy')

// Catalog source roots and runtime catalog contracts.
export const LOCALIZATION_SURFACES = {
  desktop: {
    localesDir: path.join('src', 'renderer', 'src', 'i18n', 'locales'),
    sourceRoots: [
      path.join('src', 'renderer', 'src'),
      path.join('src', 'main'),
      path.join('src', 'shared', 'mcp-servers'),
      path.join('src', 'shared', 'agent-session', 'journal', 'agent-journal-typed-by.ts'),
      path.join('src', 'shared', 'agent-session', 'chat-deletion', 'orca-chat-delete.ts'),
      path.join(
        'src',
        'shared',
        'agent-session',
        'lifecycle',
        'accounts',
        'agent-session-usage-account-label.ts'
      ),
      USAGE_STATUS_COPY_ROOT
    ],
    runtimeRequiredPath: path.join('src', 'renderer', 'src', 'i18n', 'en-runtime-required.json'),
    // Desktop runtimes load built-in catalogs as-is; plural forms CLDR adds beyond `_other` are committed.
    fillsPluralForms: true,
    syncCatalogCommand: 'pnpm run sync:localization-catalog',
    syncRuntimeCatalogCommand: 'pnpm run sync:localization-runtime-catalog'
  }
}

export function readLocalizationSurface(argv) {
  const index = argv.indexOf('--surface')
  const name = index === -1 ? 'desktop' : argv[index + 1]
  const surface = Object.hasOwn(LOCALIZATION_SURFACES, name) ? LOCALIZATION_SURFACES[name] : null
  if (!surface) {
    throw new Error(`Unknown localization surface: ${String(name)}`)
  }
  return surface
}
