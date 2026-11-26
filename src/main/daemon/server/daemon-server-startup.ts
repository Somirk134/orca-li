import type { Socket } from 'node:net'
import type { DaemonAutomaticWorkGuard } from '../admission/daemon-automatic-work-guard'
import type { HostTerminalPolicy } from '../admission/host-terminal-policy'
import type { DaemonFileLog } from '../observability/daemon-file-log'
import type { DaemonServerLifecycle } from './daemon-server-lifecycle'
import type { DaemonServerOptions } from './daemon-server-options'

export function daemonServerLifecycleDefaults(options: DaemonServerOptions) {
  return {
    initialAdoptionTimeoutMs: options.initialAdoptionTestConfig?.timeoutMs ?? 2 * 60 * 1000,
    clock: options.initialAdoptionTestConfig?.clock ?? {
      setTimeout: (callback: () => void, delayMs: number) => setTimeout(callback, delayMs).unref(),
      clearTimeout: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      now: () => Date.now()
    },
    onIdleShutdown: options.onIdleShutdown ?? (() => {}),
    onRpcShutdown: options.onRpcShutdown ?? (() => {}),
    onShutdownRequested: options.onShutdownRequested ?? (() => {})
  }
}

export async function startDaemonServer(
  terminalPolicy: HostTerminalPolicy,
  lifecycle: DaemonServerLifecycle,
  automaticWork: DaemonAutomaticWorkGuard,
  log: DaemonFileLog,
  acceptConnection: (socket: Socket) => void
): Promise<void> {
  await terminalPolicy.start((event, details) => log.log(event, details))
  if (!lifecycle.isAcceptingWork()) {
    return
  }
  try {
    await lifecycle.start(acceptConnection)
  } catch (error) {
    terminalPolicy.dispose()
    throw error
  }
  // Only the endpoint winner may inspect or rewrite the automatic-work marker.
  automaticWork.start()
}
