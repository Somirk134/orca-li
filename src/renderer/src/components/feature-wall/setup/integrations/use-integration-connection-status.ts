type CliStatus = {
  installed?: boolean
  authenticated?: boolean
}

type ProviderStatusFacts = {
  preflightStatus: { gh?: CliStatus } | null
  preflightStatusChecked: boolean
  preflightStatusContextKey: string | null
  preflightStatusError: string | null
  preflightStatusLoading: boolean
  expectedPreflightContextKey: string
}

export function deriveIntegrationConnectionStatus(facts: ProviderStatusFacts): {
  hasConnectedTaskSource: boolean
  checking: boolean
} {
  const preflightCurrent = facts.preflightStatusContextKey === facts.expectedPreflightContextKey
  const checking =
    facts.preflightStatusLoading || !facts.preflightStatusChecked || !preflightCurrent
  return {
    hasConnectedTaskSource:
      !checking &&
      facts.preflightStatusError === null &&
      facts.preflightStatus?.gh?.installed === true &&
      facts.preflightStatus.gh.authenticated === true,
    checking
  }
}
