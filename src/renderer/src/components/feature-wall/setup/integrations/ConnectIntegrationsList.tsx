import { GitHubIntegrationCard } from '@/components/integrations/source-control/cli-source-control-integration-cards'
import {
  IntegrationCardGroup,
  IntegrationCardPresentationProvider
} from '@/components/integrations/presentation/integration-card-presentation'
import { useIntegrationProviderStatusRefresh } from '@/runtime/hosts/observations/use-integration-provider-status-refresh'

export function ConnectIntegrationsList(): React.JSX.Element {
  useIntegrationProviderStatusRefresh()
  return (
    <IntegrationCardPresentationProvider value="setup-guide">
      <IntegrationCardGroup>
        <GitHubIntegrationCard />
      </IntegrationCardGroup>
    </IntegrationCardPresentationProvider>
  )
}
