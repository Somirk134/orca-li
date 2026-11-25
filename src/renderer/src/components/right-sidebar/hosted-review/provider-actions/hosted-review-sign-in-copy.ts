import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type {
  LocalizedHostedReviewCopy,
  SupportedHostedReviewCopyProvider
} from '@/i18n/hosted-review-localized-copy'

export function authRequiredDetail(
  _provider: SupportedHostedReviewCopyProvider,
  copy: LocalizedHostedReviewCopy,
  t: Translate = translate
): string {
  return t(
    'sourceControl.createReviewFailure.authRequiredCommand',
    '{{providerName}} is not authenticated. Next step: run {{command}} in this environment.',
    { providerName: copy.providerName, command: 'gh auth login' }
  )
}

export function hostedReviewSignInHint(
  _provider: HostedReviewProvider | undefined,
  t: Translate = translate
): string {
  return t(
    'sourceControl.createReviewFailure.signInHintCommand',
    'Run {{command}} in this environment',
    { command: 'gh auth login' }
  )
}
