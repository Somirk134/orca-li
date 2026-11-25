import { getAppEnvironment } from '../../../../shared/app-lifecycle/app-environment'
import { ORCAD_DECLARE_CLIENT_METHOD } from '../../../../shared/remote-runtime/orcad-lifecycle/orcad-peer-desktops-contract'
import type { RuntimeRpcResponse } from '../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { pairedDesktopInstanceId } from './paired-desktop-instance-id'

const DECLARE_TIMEOUT_MS = 10_000

type ControlRequest = (
  method: string,
  params: unknown,
  timeoutMs: number
) => Promise<RuntimeRpcResponse<unknown>>

export async function declarePairedDesktopClient(request: ControlRequest): Promise<void> {
  try {
    const clientInstanceId = await pairedDesktopInstanceId(getAppEnvironment().getPath('userData'))
    await request(ORCAD_DECLARE_CLIENT_METHOD, { clientInstanceId }, DECLARE_TIMEOUT_MS)
  } catch {
    // The next ready control connection declares this installation again.
  }
}
