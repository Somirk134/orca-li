import type { RuntimeConstructionDependencies } from './runtime-construction-dependencies'
import { callRuntimeEnvironment } from '../../ipc/runtime-environments/requests/runtime-environment-transport-routing'
import { getRuntimeEnvironmentRegistryRoot } from '../../ipc/runtime-environments/catalog/runtime-environment-registry-root'

export function desktopWorkspaceSleepPlatform(): RuntimeConstructionDependencies['workspaceSleepPlatform'] {
  return {
    callEnvironment: (environmentId, method, params, timeoutMs) =>
      callRuntimeEnvironment(
        getRuntimeEnvironmentRegistryRoot(),
        environmentId,
        method,
        params,
        timeoutMs
      )
  }
}
