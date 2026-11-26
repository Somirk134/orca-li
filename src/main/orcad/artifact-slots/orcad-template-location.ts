import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import type { NodeRuntimeTarget } from '../../../shared/node-runtime/node-runtime-pin'
import { ORCAD_TEMPLATE_TARGETS_DIR } from '../../../shared/remote-runtime/orcad-distribution/orcad-artifacts'
import type { PinnedRuntimeMaterializeOptions } from '../../node-runtime/pinned-runtime-materializer'
import { OrcadArtifactsUnavailableError } from '../diagnostics/orcad-host-unavailable'
import { materializeOrcadResourceTemplate } from './orcad-resource-download'
import { ORCAD_RESOURCE_RELEASE_FILENAME } from './orcad-resource-release'

export function getOrcadTemplateCandidates(): string[] {
  const appPath = getAppEnvironment().getAppPath()
  return [
    ...new Set([
      ...(process.env.ORCA_ORCAD_TEMPLATE_PATH ? [process.env.ORCA_ORCAD_TEMPLATE_PATH] : []),
      ...(process.resourcesPath ? [join(process.resourcesPath, 'orcad-template')] : []),
      join(appPath, 'out', 'orcad-template'),
      join(appPath, 'resources', 'orcad-template')
    ])
  ]
}

export function hasOrcadTemplate(): boolean {
  return [...getOrcadTemplateCandidates(), ...getOrcadResourceReleaseCandidates()].some(
    (candidate) => existsSync(candidate)
  )
}

function getOrcadResourceReleaseCandidates(): string[] {
  const appPath = getAppEnvironment().getAppPath()
  return [
    ...(process.env.ORCA_ORCAD_RESOURCES_MANIFEST_PATH
      ? [process.env.ORCA_ORCAD_RESOURCES_MANIFEST_PATH]
      : []),
    ...(process.resourcesPath
      ? [join(process.resourcesPath, ORCAD_RESOURCE_RELEASE_FILENAME)]
      : []),
    join(appPath, 'out', ORCAD_RESOURCE_RELEASE_FILENAME),
    join(appPath, 'resources', ORCAD_RESOURCE_RELEASE_FILENAME)
  ]
}

export async function resolveOrcadTemplateDir(
  target: NodeRuntimeTarget,
  cacheRoot: string,
  options: PinnedRuntimeMaterializeOptions
): Promise<string> {
  const found = getOrcadTemplateCandidates().find((candidate) =>
    existsSync(join(candidate, ORCAD_TEMPLATE_TARGETS_DIR, target))
  )
  if (found) {
    return found
  }
  const releasePath = getOrcadResourceReleaseCandidates().find((candidate) => existsSync(candidate))
  if (releasePath) {
    return materializeOrcadResourceTemplate({
      releasePath,
      appVersion: getAppEnvironment().getVersion(),
      target,
      cacheRoot,
      options
    })
  }
  throw new OrcadArtifactsUnavailableError('The packaged orcad deployment template is missing')
}
