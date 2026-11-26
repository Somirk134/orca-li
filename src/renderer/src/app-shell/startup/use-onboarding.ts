import { useCallback, useEffect, useMemo, useState } from 'react'
import { onOnboardingReopened } from '../../components/onboarding/show-onboarding-event'
import { shouldShowOnboarding } from '../../components/onboarding/should-show-onboarding'
import type { OnboardingState } from '../../../../shared/onboarding/onboarding-state-types'

export type OnboardingGate = ReturnType<typeof useOnboarding>

export function useOnboarding() {
  const [onboarding, setOnboarding] = useState<OnboardingState | null>(null)
  const applyStartupOnboardingState = useCallback((state: OnboardingState): void => {
    setOnboarding(state)
  }, [])

  useEffect(() => onOnboardingReopened(setOnboarding), [])

  const shouldRender = onboarding !== null && shouldShowOnboarding(onboarding)
  return useMemo(
    () => ({ applyStartupOnboardingState, onboarding, setOnboarding, shouldRender }),
    [applyStartupOnboardingState, onboarding, shouldRender]
  )
}
