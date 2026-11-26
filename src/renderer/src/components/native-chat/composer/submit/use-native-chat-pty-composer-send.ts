import type { ChatTranslationProvenance } from '../../../../../../shared/chat-translation/chat-translation-types'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { prepareReviewedPtySend } from '@/runtime/native-chat/translation/pty-translation-transport'
import type { Dispatch, SetStateAction } from 'react'
import type { AgentType } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import type { NativeChatLaunchDraft } from '@/components/native-chat/drafts/native-chat-launch-prompt'
import type { NativeChatSendHandle } from '../../session/terminal/send/native-chat-runtime-send'
import type { NativeChatResolvedTarget } from './native-chat-composer-target'
import type { NativeChatPickerState } from '../pickers/use-native-chat-picker-state'
import type { NativeChatSendLifecycle } from '../../session/terminal/send/use-native-chat-send-lifecycle'
import type { NativeChatPtySessionOptionsSurface } from '../../../../../../shared/native-chat/input/session-options/native-chat-pty-session-options'
import type { NativeChatOptimisticSendOutcome } from '../../session/terminal/delivery/native-chat-optimistic-send-outcome'
import type { NativeChatLocalCommandAnswer } from '../../session/options/terminal/use-native-chat-local-command-answer'
import { readNativeChatComposerDraft } from '../../drafts/native-chat-composer-draft-store'
import { serializeNativeChatAgentReferences } from '../pickers/native-chat-agent-reference-send'
import {
  admitNativeChatPastedText,
  resolveNativeChatPastedText
} from '../../paste/native-chat-composer-pasted-text-references'
import { useCallback } from 'react'

import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '../../../../store/index'

import {
  sendNativeChatMessage,
  sendNativeChatTypedCommand,
  submitNativeChatPrompt
} from '../../session/terminal/send/native-chat-runtime-send'
import { sendNativeChatMessageWithImageAttachments } from '../../session/terminal/send/native-chat-runtime-image-send'
import { resolveNativeChatLaunchDraftSend } from '../../drafts/native-chat-launch-draft-send'

import { isSlashCommandDraft } from '../../../../../../shared/native-chat/input/commands/native-chat-slash-commands'

import { answerNativeChatCommandInComposer } from '../../session/options/terminal/use-native-chat-local-command-answer'

export type NativeChatReviewedPtySend = (
  translation: ChatTranslationProvenance,
  isCurrent: () => boolean
) => Promise<boolean>

type ReviewedSend = {
  translation: ChatTranslationProvenance
  write: (data: string) => Promise<boolean>
  onHandle: (handle: NativeChatSendHandle) => void
}

export function useNativeChatPtyComposerSend(args: {
  paneKey: string
  agent: AgentType
  draft: string
  draftScopeKey: string
  imageAttachments: readonly { path: string }[]
  disabled: boolean
  isDispatchingSessionOption: boolean
  launchDraft?: NativeChatLaunchDraft | null
  launchDraftResolved: boolean
  readTerminalDraft?: () => string | null
  resolveTarget: () => NativeChatResolvedTarget | null
  classifySend: NativeChatPickerState['classifySend']
  onOptimisticSend?: (
    text: string,
    imagePaths?: string[],
    recovery?: boolean,
    translation?: ChatTranslationProvenance
  ) => string | undefined
  optimisticSendOutcome?: NativeChatOptimisticSendOutcome
  onSlashCommand?: (command: string, output?: string) => void
  onCommandSent?: (command: string, delivery: NativeChatSendHandle) => void
  answerCommandLocally?: NativeChatLocalCommandAnswer
  onSubmitted?: () => void
  sessionOptionsSurface: NativeChatPtySessionOptionsSurface | null
  terminalTabId: string
  trackPendingSend: NativeChatSendLifecycle['trackPendingSend']
  setDraft: (value: string) => void
  setCaret: Dispatch<SetStateAction<number>>
  clearSkillOrigin: () => void
  clearImageAttachments: () => void
  setNotice: (notice: string | null) => void
}) {
  const t = useTranslate()
  const readCurrent = useLatestHandler(() => args)
  const sendPty = useCallback(
    (retry?: { text: string; imagePaths?: string[] }, reviewed?: ReviewedSend) => {
      let text = retry?.text ?? reviewed?.translation.submittedText ?? args.draft
      const imagePaths =
        retry?.imagePaths ??
        (retry ? [] : args.imageAttachments.map((attachment) => attachment.path))
      if ((text.trim() === '' && imagePaths.length === 0) || args.disabled) {
        return false
      }
      // Why: keep option-command and prompt writes from interleaving on the PTY input line.
      if (args.isDispatchingSessionOption) {
        return false
      }
      const target = args.resolveTarget()
      if (!target) {
        return false
      }
      const classification = retry || reviewed ? 'chat' : args.classifySend(text)
      if (classification === 'command' && answerNativeChatCommandInComposer(args)) {
        return false
      }
      if (!admitNativeChatPastedText(args.draftScopeKey, text, args.setNotice)) {
        return false
      }
      const submitted = readNativeChatComposerDraft(args.draftScopeKey)
      text = reviewed
        ? text
        : retry
          ? resolveNativeChatPastedText(args.draftScopeKey, text)
          : serializeNativeChatAgentReferences(text, submitted.document, submitted.pastedTextFiles)
      const { sendOptions: launchSendOptions } = resolveNativeChatLaunchDraftSend({
        launchDraft: args.launchDraft,
        launchDraftResolved: args.launchDraftResolved,
        agent: args.agent,
        readInputLine: () => args.readTerminalDraft?.()
      })
      if (launchSendOptions.clearInput === null) {
        args.setNotice(t('components.native-chat.messageNotSent', 'Message not sent'))
        return false
      }
      let pendingId: string | undefined
      const sendOptions =
        (reviewed || args.agent === 'claude') && classification === 'chat'
          ? {
              ...launchSendOptions,
              ...(reviewed ? { write: reviewed.write, stopOnUnconfirmed: true } : {}),
              onWriteRejected: () => {
                if (pendingId) {
                  args.optimisticSendOutcome?.reject(pendingId)
                }
              },
              onWriteUnconfirmed: () => {
                if (pendingId) {
                  args.optimisticSendOutcome?.holdUnconfirmed(pendingId)
                }
              }
            }
          : launchSendOptions
      let pendingHandle: NativeChatSendHandle | null = null
      // Why: slash-like text must not silently drop its attached images.
      if (classification !== 'chat' && imagePaths.length === 0) {
        pendingHandle =
          args.agent === 'codex' && isSlashCommandDraft(text)
            ? sendNativeChatTypedCommand(target.ptyId, text, launchSendOptions)
            : sendNativeChatMessage(target.ptyId, text, sendOptions)
      } else if (imagePaths.length > 0) {
        pendingHandle = sendNativeChatMessageWithImageAttachments(
          args.agent,
          target.ptyId,
          text,
          imagePaths,
          sendOptions
        )
      } else if (text.trim().length > 0) {
        pendingHandle = sendNativeChatMessage(target.ptyId, text, sendOptions)
      } else {
        submitNativeChatPrompt(target.ptyId)
      }
      if (classification !== 'chat') {
        if (pendingHandle) {
          args.trackPendingSend(pendingHandle)
        }
        if (classification === 'command') {
          args.onSlashCommand?.(text.trim())
          args.sessionOptionsSurface?.recordOutgoingCommand(text.trim())
          if (pendingHandle) {
            args.onCommandSent?.(text.trim(), pendingHandle)
          }
        }
      } else {
        pendingId = args.onOptimisticSend?.(
          text,
          imagePaths,
          retry !== undefined,
          reviewed?.translation
        )
        if (pendingHandle) {
          args.trackPendingSend(pendingHandle, pendingId)
          if ((retry || reviewed) && pendingId) {
            const id = pendingId
            void pendingHandle.outcome?.then((outcome) => {
              if (outcome === 'not-submitted') {
                args.optimisticSendOutcome?.reject(id)
              } else if (outcome === 'uncertain') {
                args.optimisticSendOutcome?.holdUnconfirmed(id)
              }
            })
          }
        }
      }

      if (reviewed && pendingHandle) {
        reviewed.onHandle(pendingHandle)
      }
      args.onSubmitted?.()
      if (!retry) {
        args.setDraft('')
        args.setCaret(0)
        args.clearSkillOrigin()
        args.clearImageAttachments()
        args.setNotice(null)
        useAppStore.getState().clearNativeChatLaunchDraft(args.terminalTabId)
      }
      return true
    },
    [args, t]
  )
  const sendReviewedPty: NativeChatReviewedPtySend = (translation, isCurrent) => {
    const target = args.resolveTarget()
    const savedDraft = readNativeChatComposerDraft(args.draftScopeKey)
    const imagePaths = args.imageAttachments.map((attachment) => attachment.path)
    if (!target || args.disabled || args.isDispatchingSessionOption || !isCurrent()) {
      return Promise.resolve(false)
    }
    return prepareReviewedPtySend(target.ptyId, {
      paneKey: args.paneKey,
      agent: args.agent,
      translation,
      imagePaths
    })
      .then(async (prepared) => {
        const current = readCurrent()
        if (
          !isCurrent() ||
          current.disabled ||
          current.isDispatchingSessionOption ||
          current.agent !== args.agent ||
          current.paneKey !== args.paneKey ||
          current.draft !== args.draft ||
          current.draftScopeKey !== args.draftScopeKey ||
          readNativeChatComposerDraft(args.draftScopeKey) !== savedDraft ||
          current.resolveTarget()?.ptyId !== target.ptyId ||
          JSON.stringify(current.imageAttachments.map((attachment) => attachment.path)) !==
            JSON.stringify(imagePaths)
        ) {
          await prepared.settle('not-submitted')
          return false
        }
        const accepted = sendPty(undefined, {
          translation,
          write: prepared.write,
          onHandle: (handle) => {
            void handle.outcome?.then((outcome) => prepared.settle(outcome)).catch(() => {})
          }
        })
        if (!accepted) {
          await prepared.settle('not-submitted')
        }
        return accepted
      })
      .catch(() => {
        readCurrent().setNotice(
          t(
            'components.native-chat.translation.ptyOwnerUnavailable',
            'The execution owner or provider session could not be verified. Your draft has been kept.'
          )
        )
        return false
      })
  }
  return { sendPty, sendReviewedPty }
}
