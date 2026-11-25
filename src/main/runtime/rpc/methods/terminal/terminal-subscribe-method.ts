import { remoteTerminalViewer } from './terminal-remote-viewer'
import { defineStreamingMethod } from '../../core'
import { TerminalSubscribe } from '../../../../../shared/rpc-contract/terminal/terminal-stream-params'
import { isTerminalReadPayloadIncomplete } from './terminal-stream-replay'
import { runTerminalBinarySubscription } from './terminal-subscribe-binary'
import { runTerminalJsonSubscription } from './terminal-subscribe-json-and-lease'
import type { TerminalSubscriptionArgs } from './terminal-subscribe-types'
import { registerTerminalSubscription } from './terminal-subscription-registration'

export const TERMINAL_SUBSCRIBE_METHODS = [
  defineStreamingMethod({
    name: 'terminal.subscribe',
    permission: 'workspace',
    params: TerminalSubscribe,
    handler: async (
      params,
      {
        runtime,
        connectionId,
        requestId,
        sendBinary,
        registerBinaryStreamHandler,
        signal,
        pairedDeviceId,
        clientId: viewerDeviceId,
        clientCapabilities
      },
      emit
    ) => {
      const useBinaryStream = params.capabilities?.terminalBinaryStream === 1 && Boolean(sendBinary)
      if (signal?.aborted) {
        return
      }
      let leaf = runtime.resolveLeafForHandle(params.terminal)
      let rendererMountRequestedBeforePty = false
      const clientId = params.client?.id
      // Register before PTY wait so unsubscribe, replacement and socket close cancel it; client-scoped keys allow sibling watchers.
      const registration = registerTerminalSubscription({
        runtime,
        subscriptionId: clientId ? `${params.terminal}:${clientId}` : params.terminal,
        connectionId,
        requestId,
        requestSignal: signal,
        emit
      })
      try {
        if (!leaf?.ptyId && params.client) {
          rendererMountRequestedBeforePty = runtime.requestRendererTerminalTabMount(params.terminal)
          const ptyId = await runtime
            .waitForLeafPtyId(params.terminal, 10_000, registration.signal)
            .catch(() => null)
          if (registration.released) {
            return
          }
          leaf = { ptyId }
        }
        if (!leaf?.ptyId) {
          const read = await runtime.readTerminal(params.terminal)
          if (registration.released) {
            return
          }
          emit({
            type: 'subscribed',
            streamId: null,
            lines: read.tail,
            truncated: isTerminalReadPayloadIncomplete(read)
          })
          return
        }

        const ptyId = leaf.ptyId
        registration.releaseOnPtyExit(ptyId)
        if (registration.released) {
          return
        }
        const args: TerminalSubscriptionArgs = {
          params,
          runtime,
          registration,
          sendBinary,
          registerBinaryStreamHandler,
          emit,
          ptyId,
          clientId,
          viewer: remoteTerminalViewer(viewerDeviceId, clientCapabilities),
          pairedDeviceId,
          isMobile: false,
          supportsDesktopViewportClaims: params.capabilities?.desktopViewportClaims === 1,
          supportsWriteUnavailable: params.capabilities?.writeUnavailable === 1,
          rendererMountRequestedBeforePty,
          missingHeadlessStateBeforeMobileFit: false,
          serializerGenerationBeforeMobileFit: 0
        }
        if (!useBinaryStream) {
          await runTerminalJsonSubscription(args)
          return
        }
        await runTerminalBinarySubscription(args)
      } catch (error) {
        // Release already sent end; a later error would contradict it.
        if (registration.released) {
          return
        }
        registration.releaseSilently()
        throw error
      } finally {
        registration.release()
      }
    }
  })
]
