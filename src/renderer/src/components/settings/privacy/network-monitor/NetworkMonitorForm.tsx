import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import type {
  NetworkMonitorActivityPage,
  NetworkMonitorApi,
  NetworkMonitorRule,
  NetworkMonitorState
} from '../../../../../../shared/network-monitor/network-monitor-types'
import { SettingsSwitchRow } from '../../form-controls/SettingsFormControls'
import { SettingsGroupSubsection } from '../../section-layout/SettingsGroup'
import { NetworkMonitorActivityTable } from './NetworkMonitorActivityTable'
import { NetworkMonitorRules } from './NetworkMonitorRules'
import { NetworkMonitorResetDialog } from './NetworkMonitorResetDialog'
import { isNetworkMonitorConflict, networkMonitorErrorText } from './network-monitor-error-text'

async function runNetworkMonitorRequest(
  request: () => Promise<void>,
  isMounted: () => boolean,
  onFailure: (error: unknown) => void,
  onComplete: () => void
): Promise<boolean> {
  try {
    await request()
    return isMounted()
  } catch (error) {
    if (isMounted()) {
      onFailure(error)
    }
    return false
  } finally {
    if (isMounted()) {
      onComplete()
    }
  }
}

export function NetworkMonitorForm({ api }: { api: NetworkMonitorApi }): React.JSX.Element {
  const t = useTranslate()
  const processProxyLabels = {
    ready: t(
      'settings.networkMonitor.proxyReady',
      'The persistent process proxy is ready on this host.'
    ),
    'not-started': t(
      'settings.networkMonitor.proxyNotStarted',
      'The process proxy starts with a new supported terminal or agent.'
    ),
    unsupported: t(
      'settings.networkMonitor.proxyUnsupported',
      'This running terminal host predates process monitoring. Restart the terminal host when its sessions can be closed.'
    ),
    unavailable: t(
      'settings.networkMonitor.proxyUnavailable',
      'The process proxy is unavailable. Reload settings after restoring the terminal host connection.'
    )
  }
  const [config, setConfig] = useState<NetworkMonitorState | null>(null)
  const [activity, setActivity] = useState<NetworkMonitorActivityPage | null>(null)
  const [busy, setBusy] = useState(true)
  const [failure, setFailure] = useState<unknown>(null)
  const [conflict, setConflict] = useState(false)
  const [resetRevision, setResetRevision] = useState<string | null>(null)
  const mounted = useRef(false)
  const operation = useRef(false)
  useEffect(() => {
    mounted.current = true
    operation.current = true
    void api
      .getState()
      .then((state) => {
        if (mounted.current) {
          setConfig(state)
        }
      })
      .catch((error) => {
        if (mounted.current) {
          setFailure(error)
        }
      })
      .finally(() => {
        if (mounted.current) {
          operation.current = false
          setBusy(false)
        }
      })
    return () => {
      mounted.current = false
    }
  }, [api])
  const run = (request: () => Promise<void>): Promise<boolean> => {
    if (operation.current) {
      return Promise.resolve(false)
    }
    operation.current = true
    setBusy(true)
    setFailure(null)
    return runNetworkMonitorRequest(
      request,
      () => mounted.current,
      (error) => {
        setFailure(error)
        if (isNetworkMonitorConflict(error)) {
          setConflict(true)
        }
      },
      () => {
        operation.current = false
        setBusy(false)
      }
    )
  }
  const reload = (): void => {
    void run(async () => {
      const next = await api.getState()
      if (mounted.current) {
        setConfig(next)
        setConflict(false)
      }
    })
  }
  const configure = async (enabled: boolean, rules: NetworkMonitorRule[]): Promise<boolean> => {
    if (!config || conflict || config.status !== 'ready') {
      return false
    }
    const expectedRevision = config.revision
    return run(async () => {
      const next = await api.configure({ enabled, rules, expectedRevision })
      if (mounted.current) {
        setConfig(next)
      }
    })
  }
  const addRule = (rule: NetworkMonitorRule): Promise<boolean> =>
    config ? configure(config.enabled, [...config.rules, rule]) : Promise.resolve(false)
  const disabled = busy || !config || conflict || config.status !== 'ready'
  return (
    <>
      <SettingsSwitchRow
        label={t('settings.networkMonitor.enable', 'Enable network monitoring and rules')}
        description={t('settings.networkMonitor.defaultOff', 'Monitoring is off by default.')}
        checked={config?.enabled === true}
        disabled={disabled}
        onChange={() => {
          if (config) {
            void configure(!config.enabled, config.rules)
          }
        }}
      />
      <div className="space-y-2 pb-3 text-xs text-muted-foreground">
        <p>
          {t(
            'settings.networkMonitor.coverage',
            'Covers new HTTP(S) and WebSocket requests from the app HTTP client, desktop and embedded browser.'
          )}
        </p>
        <p>
          {t(
            'settings.networkMonitor.limits',
            'New agents and terminals that honor proxy environment variables use a persistent host proxy. Matching proxy connections close when a blocking rule is added. Reopen terminals created before this feature.'
          )}
        </p>
        <p>
          {t(
            'settings.networkMonitor.processLimits',
            'Programs that ignore proxy variables, native sockets and Windows-launched WSL shells can bypass this proxy. SSH and WSL hosts need their own current host service.'
          )}
        </p>
        {config?.processProxy ? (
          <p data-process-proxy-status={config.processProxy}>
            {processProxyLabels[config.processProxy]}
          </p>
        ) : config ? (
          <p>
            {t(
              'settings.networkMonitor.proxyUnreported',
              'This host has not reported process proxy support. Update its host service before relying on agent or terminal coverage.'
            )}
          </p>
        ) : null}
        <p>
          {t(
            'settings.networkMonitor.logPrivacy',
            'Activity records domains, ports, protocols, sources, decisions and proxy byte counts. Request paths, query strings, headers and payloads are excluded. HTTPS payloads remain encrypted.'
          )}
        </p>
      </div>
      {config?.status === 'unavailable' ? (
        <p role="status" className="pb-3 text-xs text-destructive">
          {t(
            'settings.networkMonitor.unavailable',
            'Network settings are unavailable on this host. Reload settings or reset the configuration.'
          )}
        </p>
      ) : null}
      {failure ? (
        <p role="alert" className="pb-3 text-xs text-destructive">
          {networkMonitorErrorText(failure, t)}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2 pb-3">
        {busy ? <LoadingSpinner className="size-4" /> : null}
        {config?.status === 'unavailable' ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || conflict}
            onClick={() => setResetRevision(config.revision)}
          >
            {t('settings.networkMonitor.reset', 'Reset network settings')}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={reload}>
          {t('settings.networkMonitor.reload', 'Reload settings')}
        </Button>
      </div>
      <NetworkMonitorRules
        rules={config?.rules ?? []}
        disabled={disabled}
        onAdd={addRule}
        onRemove={(index) => {
          if (config) {
            void configure(
              config.enabled,
              config.rules.filter((_, item) => index !== item)
            )
          }
        }}
      />
      <SettingsGroupSubsection
        title={t('settings.networkMonitor.activity', 'Recent network activity')}
        description={t(
          'settings.networkMonitor.activityDescription',
          'The app and terminal host each keep up to 1,000 records in memory until they exit. Refresh to load the latest 200 across both.'
        )}
      >
        <div className="flex flex-wrap gap-2 pb-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              void run(async () => {
                const next = await api.listActivity({ limit: 200 })
                if (mounted.current) {
                  setActivity(next)
                }
              })
            }}
          >
            {t('settings.networkMonitor.refresh', 'Refresh activity')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy || !activity?.entries.length}
            onClick={() => {
              void run(async () => {
                const next = await api.clearActivity()
                if (mounted.current) {
                  setActivity({ ...next, entries: [] })
                }
              })
            }}
          >
            {t('settings.networkMonitor.clear', 'Clear activity')}
          </Button>
        </div>
        {activity?.entries.length ? (
          <NetworkMonitorActivityTable
            entries={activity.entries}
            rules={config?.rules ?? []}
            disabled={disabled}
            onBlock={(domain) => void addRule({ domain, includeSubdomains: false })}
          />
        ) : (
          <p className="pb-3 text-xs text-muted-foreground">
            {activity
              ? t('settings.networkMonitor.noActivity', 'No recent requests are recorded.')
              : t(
                  'settings.networkMonitor.loadActivity',
                  'Refresh activity to load recent requests.'
                )}
          </p>
        )}
      </SettingsGroupSubsection>
      <NetworkMonitorResetDialog
        open={resetRevision !== null}
        onClose={() => setResetRevision(null)}
        onConfirm={() => {
          if (resetRevision === null) {
            return
          }
          const expectedRevision = resetRevision
          setResetRevision(null)
          void run(async () => {
            const next = await api.configure({ enabled: false, rules: [], expectedRevision })
            if (mounted.current) {
              setConfig(next)
              setConflict(false)
            }
          })
        }}
      />
    </>
  )
}
