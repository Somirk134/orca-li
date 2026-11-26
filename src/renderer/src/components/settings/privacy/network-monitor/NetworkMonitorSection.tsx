import { useMemo } from 'react'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import type { SettingsHostScope } from '../../host-scope/settings-host-scope'
import { SettingsGroup } from '../../section-layout/SettingsGroup'
import { PRIVACY_SETTING_ANCHORS } from '../privacy-search'
import { createHostNetworkMonitorApi } from './network-monitor-api'
import { NetworkMonitorForm } from './NetworkMonitorForm'

export function NetworkMonitorSection({
  hostScope
}: {
  hostScope: SettingsHostScope
}): React.JSX.Element {
  const t = useTranslate()
  const webClient = isWebClientLocation()
  const environments = useAppStore((state) => state.runtimeEnvironments)
  const requestedEnvironmentId =
    hostScope.target.kind === 'environment' ? hostScope.target.environmentId : undefined
  const environment = webClient
    ? environments[0]
    : requestedEnvironmentId
      ? environments.find((host) => host.id === requestedEnvironmentId)
      : undefined
  const environmentId = environment?.id
  const pairingRevision = environment?.pairingRevision ?? environment?.createdAt
  const local = !webClient && hostScope.target.kind === 'local' && hostScope.available
  const available = hostScope.available && (local || environmentId !== undefined)
  const api = useMemo(
    () =>
      !available
        ? null
        : local
          ? window.api.networkMonitor
          : environmentId && pairingRevision !== undefined
            ? createHostNetworkMonitorApi({ environmentId, pairingRevision })
            : null,
    [available, local, environmentId, pairingRevision]
  )
  return (
    <SettingsGroup
      id={PRIVACY_SETTING_ANCHORS.networkMonitor}
      title={t('settings.networkMonitor.title', 'Network monitoring')}
      description={
        local
          ? t('settings.networkMonitor.localOwner', 'These rules apply on this device.')
          : t('settings.networkMonitor.remoteOwner', 'These rules apply on {{host}}.', {
              host:
                environment?.name ?? t('settings.networkMonitor.selectedHost', 'the selected host')
            })
      }
    >
      {api ? (
        <NetworkMonitorForm
          key={JSON.stringify([local, environmentId, pairingRevision])}
          api={api}
        />
      ) : (
        <p className="py-3 text-sm text-muted-foreground" role="status">
          {t(
            'settings.networkMonitor.hostUnavailable',
            'Connect to the selected host to manage its network rules.'
          )}
        </p>
      )}
    </SettingsGroup>
  )
}
