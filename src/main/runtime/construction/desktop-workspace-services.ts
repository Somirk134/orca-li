import type { Store } from '../../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../orca-runtime'
import type { RuntimeConstructionDependencies } from './runtime-construction-dependencies'
import { callRuntimeEnvironment } from '../../ipc/runtime-environments/requests/runtime-environment-transport-routing'
import { getRuntimeEnvironmentRegistryRoot } from '../../ipc/runtime-environments/catalog/runtime-environment-registry-root'
import { ArtifactCloudService } from '../../artifacts/artifact-cloud-service'
import { SkillCloudService } from '../../skills/cloud/skill-cloud-package-service'
import { isArtifactSharingEnabled } from '../../../shared/artifacts/artifact-sharing-gate'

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

export function configureDesktopCloudServices(
  runtime: OrcaRuntimeService,
  getSettings: () => ReturnType<Store['getSettings']> | undefined,
  userDataPath: string
): void {
  runtime.setArtifactService(
    new ArtifactCloudService(userDataPath, () => isArtifactSharingEnabled(getSettings()))
  )
  runtime.setSkillCloudService(new SkillCloudService(userDataPath))
}
