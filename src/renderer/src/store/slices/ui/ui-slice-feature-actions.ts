import type { UISlice, UISliceSet } from './ui-slice-contract'
import type { FeatureInteractionState } from '../../../../../shared/feature-education/interactions/feature-interactions'
import { mergeFeatureInteractionState } from './ui-slice-hydration-values'

export function createUiFeatureActions(set: UISliceSet): Partial<UISlice> {
  return {
    featureInteractions: {},
    workspaceBoardUsedBeforeLaunch: null,
    recordFeatureInteraction: (id) => {
      let persistPromise = Promise.resolve()
      set((state) => {
        if (!state.persistedUIReady) {
          return state
        }
        const next: FeatureInteractionState = {
          ...state.featureInteractions,
          [id]: {
            firstInteractedAt: state.featureInteractions[id]?.firstInteractedAt ?? Date.now()
          }
        }
        if (typeof window !== 'undefined') {
          const recordInteraction = window.api.ui.recordFeatureInteraction
          const persist = recordInteraction
            ? recordInteraction(id).then((ui) => {
                set((current) => ({
                  featureInteractions: mergeFeatureInteractionState(
                    current.featureInteractions,
                    ui.featureInteractions
                  )
                }))
              })
            : window.api.ui.set({ featureInteractions: next })
          persistPromise = persist.catch(console.error)
        }
        return { featureInteractions: next }
      })
      return persistPromise
    }
  }
}
