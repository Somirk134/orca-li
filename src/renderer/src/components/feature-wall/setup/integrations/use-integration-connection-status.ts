import { useAppStore } from '@/store/index'
import { getLocalPreflightContext } from '@/runtime/hosts/preflight/local-preflight-context'
import { getProviderRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { localPreflightContextKey } from '../../../../runtime/hosts/preflight/local-preflight-context-key'

export type IntegrationStepState = 'active' | 'done' | 'upcoming'

// GitHub issues satisfy the task step without a dedicated tracker.
export function deriveIntegrationStepStates(input: {
  reviewConnected: boolean
  trackerConnected: boolean
  codeHostTaskConnected: boolean
}): { review: IntegrationStepState; task: IntegrationStepState; complete: boolean } {
  const review: IntegrationStepState = input.reviewConnected ? 'done' : 'active'
  const taskResolved =
    input.trackerConnected || (input.reviewConnected && input.codeHostTaskConnected)
  const task: IntegrationStepState = taskResolved
    ? 'done'
    : input.reviewConnected
      ? 'active'
      : 'upcoming'
  return { review, task, complete: input.reviewConnected && taskResolved }
}

export function deriveIntegrationFlowState(input: {
  reviewConnected: boolean
  trackerProviderName: 'Linear' | null
  codeHostTaskProviderName: 'GitHub' | null
  trackerChecking: boolean
}): {
  review: IntegrationStepState
  task: IntegrationStepState
  complete: boolean
  taskResolved: boolean
} {
  const trackerConnected = input.trackerProviderName !== null
  // Wait for tracker checks before using the code-host fallback to avoid flashing the wrong completion reason.
  const codeHostTaskReady = input.codeHostTaskProviderName !== null && !input.trackerChecking
  const stepStates = deriveIntegrationStepStates({
    reviewConnected: input.reviewConnected,
    trackerConnected,
    codeHostTaskConnected: codeHostTaskReady
  })
  return {
    ...stepStates,
    taskResolved: stepStates.task === 'done'
  }
}

type CliStatus = {
  installed?: boolean
  authenticated?: boolean
}

type ProviderStatusFacts = {
  preflightStatus: {
    gh?: CliStatus
  } | null
  preflightStatusChecked: boolean
  preflightStatusContextKey: string | null
  preflightStatusError: string | null
  preflightStatusLoading: boolean
  expectedPreflightContextKey: string
  linearStatus: { connected?: boolean }
  linearStatusChecked: boolean
  linearStatusContextKey: string | null
  providerRuntimeContextKey: string
}

export type IntegrationConnectionStatus = {
  reviewConnected: boolean
  reviewProviderName: 'GitHub' | null
  // GitHub issues can double as tasks; token/env review providers do not.
  codeHostTaskProviderName: 'GitHub' | null
  // Any usable task source, including code-host issues, satisfies this legacy-named field.
  trackerConnected: boolean
  // Dedicated trackers only; code hosts use reviewProviderName.
  trackerProviderName: 'Linear' | null
  // Include all usable sources, trackers first, for complete connection summaries.
  taskSourceNames: ('Linear' | 'GitHub')[]
  // True while the code-host check is unresolved, stale or loading.
  reviewChecking: boolean
  trackerChecking: boolean
  // Treat unresolved checks as unknown to avoid flashing disconnected summaries.
  checking: boolean
}

export function deriveIntegrationConnectionStatus(
  facts: ProviderStatusFacts
): IntegrationConnectionStatus {
  const preflightCurrent = facts.preflightStatusContextKey === facts.expectedPreflightContextKey
  const reviewChecking =
    facts.preflightStatusLoading || !facts.preflightStatusChecked || !preflightCurrent
  const reviewReadyForConnection = !reviewChecking && facts.preflightStatusError === null
  const githubConnected =
    reviewReadyForConnection &&
    facts.preflightStatus?.gh?.installed === true &&
    facts.preflightStatus.gh.authenticated === true
  const linearStatusCurrent = facts.linearStatusContextKey === facts.providerRuntimeContextKey
  const linearChecking = !linearStatusCurrent || !facts.linearStatusChecked
  const linearConnected =
    !linearChecking && linearStatusCurrent && facts.linearStatus.connected === true

  const reviewProviderName = githubConnected ? 'GitHub' : null
  const codeHostTaskProviderName = githubConnected ? 'GitHub' : null
  const trackerProviderName = linearConnected ? 'Linear' : null
  const taskSourceNames: IntegrationConnectionStatus['taskSourceNames'] = [
    ...(linearConnected ? (['Linear'] as const) : []),
    ...(githubConnected ? (['GitHub'] as const) : [])
  ]
  const hasUsableTaskSource = taskSourceNames.length > 0
  // Parent readiness needs one task source; the code-host acknowledgement waits for trackers to choose accurate copy.
  const trackerChecking = trackerProviderName === null && linearChecking

  return {
    reviewConnected: githubConnected,
    reviewProviderName,
    codeHostTaskProviderName,
    trackerConnected: hasUsableTaskSource,
    trackerProviderName,
    taskSourceNames,
    reviewChecking,
    trackerChecking,
    checking: !hasUsableTaskSource && (reviewChecking || trackerChecking)
  }
}

export function useIntegrationConnectionStatus(): IntegrationConnectionStatus {
  const preflightStatus = useAppStore((s) => s.preflightStatus)
  const preflightStatusChecked = useAppStore((s) => s.preflightStatusChecked)
  const preflightStatusContextKey = useAppStore((s) => s.preflightStatusContextKey)
  const preflightStatusError = useAppStore((s) => s.preflightStatusError)
  const preflightStatusLoading = useAppStore((s) => s.preflightStatusLoading)
  const linearStatus = useAppStore((s) => s.linearStatus)
  const linearStatusChecked = useAppStore((s) => s.linearStatusChecked)
  const linearStatusContextKey = useAppStore((s) => s.linearStatusContextKey)
  const settings = useAppStore((s) => s.settings)
  const expectedPreflightContextKey = useAppStore((s) =>
    localPreflightContextKey(getLocalPreflightContext(s))
  )

  const providerRuntimeContextKey = getProviderRuntimeContextKey(settings)

  return deriveIntegrationConnectionStatus({
    preflightStatus,
    preflightStatusChecked,
    preflightStatusContextKey,
    preflightStatusError,
    preflightStatusLoading,
    expectedPreflightContextKey,
    linearStatus,
    linearStatusChecked,
    linearStatusContextKey,
    providerRuntimeContextKey
  })
}
