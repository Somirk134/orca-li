import type * as Rpc from '../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { KnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import {
  prepareManagedRuntimeRequest,
  type ManagedRuntimeCallPreparation
} from '../managed-orcad/runtime-environment-managed-tunnel'
import { runtimeEnvironmentRevisionFailure } from './runtime-environment-revision-guard'
import { resolveEnvironment } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'

type Expected = { pairingRevision: number | undefined; runtimeId: string | undefined }

/** Prepare the server while preserving the caller's pairing and runtime identity fence. */
export async function prepareFencedRuntimeRequest(
  userDataPath: string,
  environmentId: string,
  method: string,
  preparation: ManagedRuntimeCallPreparation | undefined,
  expected: Expected,
  signal?: AbortSignal
): Promise<
  | { failure: Rpc.RuntimeRpcResponse<never> }
  | { failure: null; environment: KnownRuntimeEnvironment; expected: Expected }
> {
  // Reject stale callers before preparation can start a managed server.
  const stale = runtimeEnvironmentRevisionFailure(
    await resolveEnvironment(userDataPath, environmentId),
    expected.pairingRevision,
    method,
    expected.runtimeId
  )
  if (stale) {
    return { failure: stale }
  }
  const prepared = await prepareManagedRuntimeRequest(
    userDataPath,
    environmentId,
    preparation,
    method,
    signal
  )
  const { environment } = prepared
  const failure = runtimeEnvironmentRevisionFailure(
    environment,
    expected.pairingRevision,
    method,
    expected.runtimeId
  )
  if (failure) {
    return { failure }
  }
  return {
    failure: null,
    environment,
    expected
  }
}
