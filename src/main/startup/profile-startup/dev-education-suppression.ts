import {
  ONBOARDING_FINAL_STEP,
  ONBOARDING_FLOW_VERSION
} from '../../../shared/onboarding/onboarding-defaults'
import { FEATURE_INTERACTION_IDS } from '../../../shared/feature-education/interactions/feature-interaction-catalog'
import type { FeatureInteractionState } from '../../../shared/feature-education/interactions/feature-interactions'
import type { PersistedUIState } from '../../../shared/orca-profiles/persisted-ui-state-types'
import type { Store } from '../../persistence/loading-store/store'

export const DEV_SHOW_FIRST_RUN_EDUCATION_ENV = 'ORCA_DEV_SHOW_FIRST_RUN_EDUCATION'

type DevEducationStore = Pick<Store, 'getOnboarding' | 'updateOnboarding' | 'getUI' | 'updateUI'>

export function shouldSuppressDevEducation(args: {
  isDev: boolean
  env?: NodeJS.ProcessEnv
}): boolean {
  const env = args.env ?? process.env
  return (
    args.isDev &&
    env.ORCA_E2E_USER_DATA_DIR === undefined &&
    env[DEV_SHOW_FIRST_RUN_EDUCATION_ENV] !== '1'
  )
}

export function suppressDevEducationForStore(store: DevEducationStore, now = Date.now()): void {
  const onboarding = store.getOnboarding()
  if (onboarding.closedAt === null) {
    // Default dev profiles skip first-run surfaces; the env override keeps onboarding testable.
    store.updateOnboarding({
      flowVersion: ONBOARDING_FLOW_VERSION,
      closedAt: now,
      outcome: 'completed',
      lastCompletedStep: ONBOARDING_FINAL_STEP
    })
  }

  const ui = store.getUI()
  const nextFeatureInteractions = fillFeatureInteractions(ui.featureInteractions, now)

  const updates: Partial<PersistedUIState> = {}
  if (
    Object.keys(nextFeatureInteractions).length !== Object.keys(ui.featureInteractions ?? {}).length
  ) {
    updates.featureInteractions = nextFeatureInteractions
  }

  if (Object.keys(updates).length > 0) {
    store.updateUI(updates)
  }
}

function fillFeatureInteractions(
  current: FeatureInteractionState | undefined,
  now: number
): FeatureInteractionState {
  const next: FeatureInteractionState = { ...current }
  for (const id of FEATURE_INTERACTION_IDS) {
    next[id] ??= {
      firstInteractedAt: now
    }
  }
  return next
}
