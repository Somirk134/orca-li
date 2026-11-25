import { useCallback, useContext, useEffect, useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { ComposerAutocomplete } from '../../../../shared/native-chat/input/composer/native-chat-composer-autocomplete'
import { useNativeChatMentionFiles } from './composer/pickers/use-native-chat-mention-files'
import {
  NativeChatCrewContext,
  useNativeChatCrewState
} from '../orchestration-crew/use-native-chat-crew'
import {
  crewAgentMentions,
  rankNativeChatCrewMentions,
  NO_CREW_AGENT_MENTIONS
} from '../orchestration-crew/native-chat-crew-mentions'
import type { NativeChatMentionToken } from './composer/editor/native-chat-composer-input'

const NO_VALUES: readonly string[] = []

export function useNativeChatComposerMentions(
  picker: {
    autocomplete: ComposerAutocomplete
    completeMention: (path: string, token?: NativeChatMentionToken, from?: number) => void
  },
  files: { terminalTabId: string; structuredWorktreeId: string | undefined }
) {
  const t = useTranslate()
  const { completeMention } = picker
  const query = picker.autocomplete.mode === 'mention' ? (picker.autocomplete.query ?? null) : null
  const workspaceFiles = useNativeChatMentionFiles({ ...files, query })
  const crew = useContext(NativeChatCrewContext)
  const menuOpen = query !== null
  const crewRows = useNativeChatCrewState(menuOpen ? crew : null).rows
  const wantCrewRows = menuOpen ? crew?.wantRows : undefined
  useEffect(() => wantCrewRows?.(), [wantCrewRows])
  const crewHost = crew
    ? crew.target.kind === 'local'
      ? 'local'
      : crew.target.environmentId
    : null
  const crewAgents = useMemo(
    () =>
      crewRows && crewHost ? crewAgentMentions(crewRows, crewHost, t) : NO_CREW_AGENT_MENTIONS,
    [crewRows, crewHost, t]
  )
  const agents = useMemo(
    () => (query !== null ? rankNativeChatCrewMentions(crewAgents.mentions, query) : NO_VALUES),
    [crewAgents, query]
  )
  const mentionFiles = useMemo(
    () =>
      agents.length > 0
        ? { ...workspaceFiles, files: [...agents, ...workspaceFiles.files] }
        : workspaceFiles,
    [agents, workspaceFiles]
  )
  const chooseMention = useCallback(
    (value: string) => completeMention(value, crewAgents.references.get(value)),
    [completeMention, crewAgents]
  )
  return { mentionFiles, chooseMention, agents: crewAgents.mentions }
}
