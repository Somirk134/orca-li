import {
  isTerminalInputPaused,
  TerminalInputPausedError
} from '../../../terminal/input/terminal-input-admission'
import { assertLegacyAiVaultResumeCommandAllowed } from '../../../../ai-vault/structured-sessions/structured-session-ownership'
import { defineMethod } from '../../core'
import { isUntypedTerminalInput } from '../../../../../shared/terminal/input/terminal-untyped-input'
import { assertTerminalAgentSendable } from '../../terminal/terminal-agent-send-guard'
import { TerminalSend } from '../../../../../shared/rpc-contract/terminal/terminal-unary-params'
import type { RuntimeTerminalSend } from '../../../../../shared/terminal/runtime/runtime-terminal-send-contract'
import {
  assertTerminalSendExactPtyBinding,
  assertTerminalSendTextWithinLimit,
  getTerminalSendGuardRefusedReason,
  terminalInputSourceForClient,
  isTerminalSendGuardNotWritable
} from './terminal-input-delivery'
import { updateViewportForClient } from './terminal-viewport-update'
import {
  ensureUnsupportedTerminalPromptReceipt,
  observeReplayedTerminalPrompt
} from './terminal-prompt-receipt'
import { observeQuestionAnswerSend } from './terminal-send-question-answered'

// Every refused send reports the same zero-byte result, with the guard's reason when it has one.
function refusedSend(
  handle: string,
  refusedReason?: NonNullable<ReturnType<typeof getTerminalSendGuardRefusedReason>>
) {
  return {
    send: { handle, accepted: false, bytesWritten: 0, ...(refusedReason ? { refusedReason } : {}) }
  }
}

export const TERMINAL_SEND_METHODS = [
  defineMethod({
    name: 'terminal.send',
    permission: 'workspace',
    params: TerminalSend,
    handler: async (
      params,
      {
        runtime,
        caller,
        signal,
        orchestrationMutation,
        recordMutationReceipt,
        markMutationEffectPossible,
        replayedMutationReceipt
      }
    ) => {
      const inputSource = terminalInputSourceForClient(params.client, caller)
      await assertTerminalSendTextWithinLimit(params.text)
      await assertTerminalSendTextWithinLimit(params.resolvedLaunchDraft?.text)
      if (params.text) {
        await assertLegacyAiVaultResumeCommandAllowed(params.text, () =>
          runtime.ensureStructuredAgentSessionHost()
        )
      }
      if (params.resolvedLaunchDraft?.text) {
        await assertLegacyAiVaultResumeCommandAllowed(params.resolvedLaunchDraft.text, () =>
          runtime.ensureStructuredAgentSessionHost()
        )
      }
      const replayObservation = await observeReplayedTerminalPrompt(
        runtime,
        params.terminal,
        replayedMutationReceipt,
        params.waitSubmitMs,
        signal
      )
      if (replayObservation) {
        return replayObservation
      }
      // Reject stale handles before evaluating driver/lock state on the wrong PTY (#7718).
      const leaf = runtime.resolveLiveLeafForHandle(params.terminal)
      if (leaf?.ptyId && isTerminalInputPaused(runtime, leaf.ptyId, inputSource)) {
        return refusedSend(params.terminal)
      }
      if (
        leaf?.ptyId &&
        inputSource === 'desktop' &&
        params.client?.type === 'desktop' &&
        params.claimViewport === true &&
        params.viewport &&
        // Only deliberate input may claim viewport ownership; focus/query sends otherwise trigger resize wars (#26469).
        !(
          typeof params.text === 'string' &&
          isUntypedTerminalInput(params.text) &&
          params.enter !== true &&
          params.interrupt !== true
        )
      ) {
        const claim = await updateViewportForClient(
          runtime,
          leaf.ptyId,
          `send:${params.client.id}`,
          params.client,
          params.viewport,
          'desktop',
          'refresh',
          true
        )
        // Without a stream, sends cannot safely claim ownership; refuse stale geometry.
        if (!claim.updated || isTerminalInputPaused(runtime, leaf.ptyId, inputSource)) {
          return refusedSend(params.terminal)
        }
      }
      const hasText = typeof params.text === 'string' && params.text.length > 0
      const hasSuffix = params.enter === true || params.interrupt === true
      if (params.requireAgentStatus === 'sendable' && hasText && hasSuffix) {
        // Guarded sends are two-phase; combined payload/submit could partially deliver across a guard flip.
        return refusedSend(params.terminal)
      }
      // Recheck permission and agent presence immediately before PTY acceptance.
      const assertSendPreconditions =
        params.requireAgentStatus === 'sendable'
          ? async (ptyId?: string): Promise<void> => {
              await assertTerminalAgentSendable({
                runtime,
                handle: params.terminal,
                assertWritable: () => {
                  assertTerminalSendExactPtyBinding(runtime, params.terminal, ptyId)
                }
              })
            }
          : undefined
      if (params.requireAgentStatus === 'sendable') {
        try {
          await assertSendPreconditions?.(leaf?.ptyId ?? undefined)
        } catch (error) {
          if (isTerminalSendGuardNotWritable(error)) {
            return refusedSend(params.terminal)
          }
          const refusedReason = getTerminalSendGuardRefusedReason(error)
          if (!refusedReason) {
            throw error
          }
          return refusedSend(params.terminal, refusedReason)
        }
      }
      const { requireStartupDialog } = params
      // Checked right before the bytes go out: the card's keys are aimed from the screen it was read off.
      const assertStartupDialogCurrent =
        requireStartupDialog !== undefined
          ? (ptyId?: string): void => {
              if (!ptyId || !runtime.claimStartupDialogChoice(ptyId, requireStartupDialog)) {
                throw new Error('terminal_guard_not_writable')
              }
            }
          : undefined
      const beforeWrite =
        assertSendPreconditions ||
        assertStartupDialogCurrent ||
        (orchestrationMutation && params.agentPrompt === true)
          ? async (ptyId?: string): Promise<void> => {
              await assertSendPreconditions?.(ptyId)
              assertStartupDialogCurrent?.(ptyId)
              if (orchestrationMutation && params.agentPrompt === true) {
                markMutationEffectPossible?.()
              }
            }
          : undefined
      const useSettledAgentPrompt =
        params.agentPrompt === true &&
        hasText &&
        params.enter === true &&
        params.interrupt !== true &&
        params.client?.type === 'desktop' &&
        (await runtime.isTerminalRunningSettledPromptAgent(params.terminal))
      const answered = observeQuestionAnswerSend(params, runtime)
      let result
      let acceptedPromptCheckpoint: { send: RuntimeTerminalSend } | undefined
      try {
        result = useSettledAgentPrompt
          ? await runtime.sendTerminalAgentPrompt(params.terminal, params.text!, {
              inputKind: 'driving',
              inputSource,
              beforeWrite,
              observationSignal: signal,
              ...(orchestrationMutation
                ? {
                    acceptQueued: true,
                    observationTimeoutMs: params.waitSubmitMs ?? 0,
                    requestId: orchestrationMutation.requestId,
                    onInputAccepted: (send) => {
                      acceptedPromptCheckpoint = { send }
                      recordMutationReceipt?.(acceptedPromptCheckpoint)
                    }
                  }
                : {})
            })
          : await runtime.sendTerminal(
              params.terminal,
              {
                text: params.text,
                enter: params.enter === true,
                interrupt: params.interrupt === true
              },
              {
                beforeWrite,
                inputSource,
                signal,
                inputKind: 'driving',
                ...(params.requireWriteSettlement ? { requireWriteSettlement: true as const } : {}),
                ...(params.enter === true ? { waitForLaunchComposer: true as const } : {})
              }
            )
      } catch (error) {
        if (acceptedPromptCheckpoint) {
          return acceptedPromptCheckpoint
        }
        const refusedReason = getTerminalSendGuardRefusedReason(error)
        if (refusedReason) {
          return refusedSend(params.terminal, refusedReason)
        }
        if (error instanceof TerminalInputPausedError || isTerminalSendGuardNotWritable(error)) {
          return refusedSend(params.terminal)
        }
        throw error
      }
      if (
        result.accepted === true &&
        params.enter === true &&
        params.client?.type === 'desktop' &&
        params.resolvedLaunchDraft
      ) {
        runtime.notifyNativeChatLaunchDraftResolved(params.terminal, params.resolvedLaunchDraft)
      }
      if (orchestrationMutation && params.agentPrompt === true && !result.prompt) {
        result = ensureUnsupportedTerminalPromptReceipt(
          runtime,
          params.terminal,
          orchestrationMutation.requestId,
          result
        )
      }
      return { send: answered(result) }
    }
  })
]
