import { useEffect } from 'react'
import { useAppStore } from '@/store/index'
import type { FeatureInteractionId } from '../../../shared/feature-education/interactions/feature-interaction-catalog'

export function useFeatureInteraction(id: FeatureInteractionId, enabled: boolean): void {
  const persistedUIReady = useAppStore((state) => state.persistedUIReady)
  const interacted = useAppStore((state) => Boolean(state.featureInteractions[id]))
  const recordFeatureInteraction = useAppStore((state) => state.recordFeatureInteraction)
  useEffect(() => {
    if (enabled && persistedUIReady && !interacted) {
      void recordFeatureInteraction(id)
    }
  }, [enabled, id, interacted, persistedUIReady, recordFeatureInteraction])
}
