import type { PersistedState } from '../../../shared/orca-profiles/persisted-state-types'
import type { WorkspaceLineage } from '../../../shared/worktree/lineage-types'
import { normalizeFeatureInteractions } from '../../../shared/feature-education/interactions/feature-interactions'
import { normalizeContextualTourIds } from '../../../shared/feature-education/contextual-tours/contextual-tours'
import { normalizeFeatureTipIds } from '../../../shared/feature-education/feature-tips'
import {
  type WorkspaceKey,
  isWorkspaceKey
} from '../../../shared/workspace/identity/workspace-scope'

export function mergeFeatureInteractions(
  current: PersistedState['ui']['featureInteractions'],
  incoming: PersistedState['ui']['featureInteractions']
): PersistedState['ui']['featureInteractions'] {
  const currentNormalized = normalizeFeatureInteractions(current)
  const incomingNormalized = normalizeFeatureInteractions(incoming)
  const merged = { ...currentNormalized }
  for (const [id, incomingRecord] of Object.entries(incomingNormalized)) {
    const currentRecord = currentNormalized[id as keyof typeof currentNormalized]
    merged[id as keyof typeof merged] = currentRecord
      ? {
          firstInteractedAt: Math.min(
            currentRecord.firstInteractedAt,
            incomingRecord.firstInteractedAt
          )
        }
      : incomingRecord
  }
  return merged
}

export function mergeContextualTourSeenIds(
  current: PersistedState['ui']['contextualToursSeenIds'],
  incoming: PersistedState['ui']['contextualToursSeenIds']
): PersistedState['ui']['contextualToursSeenIds'] {
  const merged = new Set(normalizeContextualTourIds(current))
  for (const id of normalizeContextualTourIds(incoming)) {
    merged.add(id)
  }
  return [...merged]
}

export function mergeFeatureTipSeenIds(
  current: PersistedState['ui']['featureTipsSeenIds'],
  incoming: PersistedState['ui']['featureTipsSeenIds']
): PersistedState['ui']['featureTipsSeenIds'] {
  return [...new Set([...normalizeFeatureTipIds(current), ...normalizeFeatureTipIds(incoming)])]
}

export function stripRetiredInteractionStateFromUI(
  value: Partial<PersistedState['ui']> | undefined
): Partial<PersistedState['ui']> {
  if (!value || typeof value !== 'object') {
    return {}
  }
  const legacyUI: Partial<PersistedState['ui']> & {
    featureInteractionTelemetryBuckets?: unknown
    mobileEmulatorTabIntroDismissed?: unknown
    mobileEmulatorAgentSetupDismissed?: unknown
    activityBarBotOrder?: unknown
    hideBotCreatedWorkspaces?: unknown
    botSidebarView?: unknown
    botChatFolds?: unknown
    sidebarBotsHeight?: unknown
    pluginsAlphaNoticeDismissed?: unknown
  } = value
  const {
    activityBarBotOrder: _retiredactivityBarBotOrder,
    hideBotCreatedWorkspaces: _retiredhideBotCreatedWorkspaces,
    botSidebarView: _retiredbotSidebarView,
    botChatFolds: _retiredbotChatFolds,
    sidebarBotsHeight: _retiredsidebarBotsHeight,
    pluginsAlphaNoticeDismissed: _retiredPluginNotice,
    featureInteractionTelemetryBuckets: _reserved,
    mobileEmulatorTabIntroDismissed: _retiredEmulatorIntro,
    mobileEmulatorAgentSetupDismissed: _retiredEmulatorSetup,
    ...ui
  } = legacyUI
  void _retiredactivityBarBotOrder
  void _retiredhideBotCreatedWorkspaces
  void _retiredbotSidebarView
  void _retiredbotChatFolds
  void _retiredsidebarBotsHeight
  void _retiredPluginNotice
  void _reserved
  void _retiredEmulatorIntro
  void _retiredEmulatorSetup
  if (
    typeof ui.rightSidebarTab === 'string' &&
    (ui.rightSidebarTab.startsWith('plugin:') || ui.rightSidebarTab.startsWith('bot-'))
  ) {
    ui.rightSidebarTab = 'explorer'
  }
  return ui.featureInteractions === undefined
    ? ui
    : { ...ui, featureInteractions: normalizeFeatureInteractions(ui.featureInteractions) }
}

export function normalizeWorkspaceLineageByChildKey(
  value: unknown
): Record<WorkspaceKey, WorkspaceLineage> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }
  const normalized: Record<WorkspaceKey, WorkspaceLineage> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (!isWorkspaceKey(key) || !entry || typeof entry !== 'object') {
      continue
    }
    const lineage = entry as Partial<WorkspaceLineage>
    const childWorkspaceKey =
      typeof lineage.childWorkspaceKey === 'string' && isWorkspaceKey(lineage.childWorkspaceKey)
        ? lineage.childWorkspaceKey
        : key
    const parentWorkspaceKey = lineage.parentWorkspaceKey
    if (
      !isWorkspaceKey(childWorkspaceKey) ||
      typeof parentWorkspaceKey !== 'string' ||
      !isWorkspaceKey(parentWorkspaceKey) ||
      childWorkspaceKey !== key ||
      childWorkspaceKey === parentWorkspaceKey
    ) {
      continue
    }
    normalized[childWorkspaceKey] = {
      childWorkspaceKey,
      childInstanceId: lineage.childInstanceId ?? null,
      parentWorkspaceKey,
      parentInstanceId: lineage.parentInstanceId ?? null,
      origin: lineage.origin ?? 'cli',
      capture: lineage.capture ?? { source: 'manual-action', confidence: 'inferred' },
      ...(lineage.taskId ? { taskId: lineage.taskId } : {}),
      ...(lineage.orchestrationRunId ? { orchestrationRunId: lineage.orchestrationRunId } : {}),
      ...(lineage.coordinatorHandle ? { coordinatorHandle: lineage.coordinatorHandle } : {}),
      ...(lineage.createdByTerminalHandle
        ? { createdByTerminalHandle: lineage.createdByTerminalHandle }
        : {}),
      createdAt: Number.isFinite(lineage.createdAt) ? Number(lineage.createdAt) : Date.now()
    }
  }
  return normalized
}
