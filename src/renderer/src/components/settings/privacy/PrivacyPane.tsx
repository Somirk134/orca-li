import { PrivacyDiagnosticsSection } from './PrivacyDiagnosticsSection'
import { PRIVACY_SETTING_ANCHORS } from './privacy-search'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import type { SettingsHostScope } from '../host-scope/settings-host-scope'
import { NetworkMonitorSection } from './network-monitor/NetworkMonitorSection'

export function PrivacyPane({ hostScope }: { hostScope: SettingsHostScope }): React.JSX.Element {
  return (
    <>
      <NetworkMonitorSection hostScope={hostScope} />
      <SettingsGroup id={PRIVACY_SETTING_ANCHORS.overview}>
        <PrivacyDiagnosticsSection />
      </SettingsGroup>
    </>
  )
}
