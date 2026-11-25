import type { TextInputInstance } from 'react-native'
import type { NativeChatSendFollowUp } from '../../../../../src/shared/native-chat/input/composer/native-chat-follow-up-behavior'
import type { NativeChatSkillDiscoverySnapshot } from '../../../../../src/shared/native-chat/input/composer/native-chat-picker-items'
import type { NativeChatContextUsageSummary } from '../../../../../src/shared/native-chat/native-chat-context-usage-summary'
import type { ComposerRoomMention } from './menus/MobileNativeChatComposerMenu'
import type { MobileNativeChatSessionOptionPickersProps } from '../input/session-options/MobileNativeChatSessionOptionPickers'
import type { PendingNativeChatImage } from './attachments/mobile-native-chat-image-attachment'
import type { MobilePastedImages } from './attachments/mobile-native-chat-composer-paste'
import type { MobileNativeChatSendIntent } from './delivery/mobile-native-chat-send'
import type { MobileNativeChatStructuredComposer } from './commands/mobile-native-chat-structured-composer'
import type { MobileNativeChatSteerHead } from './menus/use-mobile-native-chat-composer-tray'

export type MobileNativeChatComposerProps = {
  roomReplies?: React.ReactNode
  draftScopeKey?: string | null
  editSession?: {
    cancel: () => void
    refuseCommand: (text: string) => boolean
    locked: boolean
    interactionModeSupported?: boolean
  }
  onPickSkill?: (skill: { name: string; path: string }) => void
  inputRef?: React.RefObject<TextInputInstance | null>
  // Terminal-backed chats keep curated commands and image-only attachment actions.
  structured?: MobileNativeChatStructuredComposer | null
  value: string
  onChangeText: (text: string) => void
  onSend: (text: string, intent?: MobileNativeChatSendIntent) => Promise<boolean>
  /** While the agent works on a host that queues: what a tap on Send does and whether holding it offers the other way; null otherwise. */
  sendFollowUp?: NativeChatSendFollowUp | null
  /** Cmd/Ctrl+Enter on an empty composer: steers the head queued card, or with no turn running sends it. */
  steerHead?: MobileNativeChatSteerHead
  /** Changes whenever the route focuses a different chat composer surface. */
  sendSurfaceId: string
  /** Reads the retained route's focus generation without forcing a screen render. */
  getSendCompletionGeneration: () => number
  getComposerEditGeneration: () => number
  agent?: string | null
  sessionOptions?: MobileNativeChatSessionOptionPickersProps | null
  /** A structured chat's context-window readout; null hides the ring. */
  contextUsage?: NativeChatContextUsageSummary | null
  onAttachImage?: () => void
  /** Images pasted into the field attach like a Photos pick. */
  onPasteImages?: (paste: MobilePastedImages) => void
  attachments?: PendingNativeChatImage[]
  onRemoveAttachment?: (id: string) => void
  isAttaching?: boolean
  disabled?: boolean
  /** During a host outage typing and queued sends remain available. */
  offline?: boolean
  /** Disables Send while typing and attachments can still edit the draft. */
  sendDisabled?: boolean
  placeholder?: string
  filePaths?: string[]
  /** Set in a room: `@` lists these members instead of files. */
  roomMentions?: readonly ComposerRoomMention[]
  onNeedFiles?: (query: string) => void
  /** How a picked file is written when the chat runs in a workspace sub-folder; absent keeps the
   *  workspace-relative default. */
  fileReference?: (path: string) => string | undefined
  /** The host's disk-scanned skills, loaded once a skill trigger opens. */
  skillDiscovery?: NativeChatSkillDiscoverySnapshot
  onNeedSkills?: () => void
  /** Set while the agent can be stopped; Stop takes Send's slot when Send can't deliver. */
  stop?: { onStop?: () => void; held: boolean } | null
}
