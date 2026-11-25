import type { PreflightStatus } from '../../../../../preload/api/preflight/preflight-api'

export type GhStatus = 'checking' | 'connected' | 'not-installed' | 'not-authenticated'
export type PreflightRefreshProvider = 'gh'
export type PreflightIntegrationStatuses = { ghStatus: GhStatus }

export function getPreflightIntegrationStatuses(
  preflightStatus: PreflightStatus | null,
  refreshingProviders: ReadonlySet<PreflightRefreshProvider>
): PreflightIntegrationStatuses {
  if (!preflightStatus || refreshingProviders.has('gh')) {
    return { ghStatus: 'checking' }
  }
  return {
    ghStatus: !preflightStatus.gh.installed
      ? 'not-installed'
      : preflightStatus.gh.authenticated
        ? 'connected'
        : 'not-authenticated'
  }
}
