const { lstatSync, readFileSync } = require('node:fs')
const { join, resolve } = require('node:path')
const {
  ORCAD_TEMPLATE_TARGETS,
  isNodeRuntimeTarget
} = require('../../../../src/shared/node-runtime/node-runtime-pin.ts')
const {
  ORCAD_RESOURCE_RELEASE_FILENAME,
  OrcadResourceReleaseSchema
} = require('../../../../src/main/orcad/artifact-slots/orcad-resource-release.ts')

/** beforePack verifies publication; later signing steps must retain those exact descriptor bytes. */
function verifyPackagedOrcadResources(
  resourcesDir,
  {
    releasePath = process.env.ORCA_ORCAD_RESOURCE_RELEASE,
    appVersion = require('../../../../package.json').version,
    requiredTargets = ORCAD_TEMPLATE_TARGETS
  } = {}
) {
  if (!releasePath) {
    throw new Error('Remote resource packaging requires an explicit verified release descriptor')
  }
  const packagedPath = join(resourcesDir, ORCAD_RESOURCE_RELEASE_FILENAME)
  if (!lstatSync(packagedPath).isFile()) {
    throw new Error(`Packaged remote resource descriptor must be a regular file: ${packagedPath}`)
  }
  const bytes = readFileSync(packagedPath)
  if (!bytes.equals(readFileSync(resolve(releasePath)))) {
    throw new Error('Packaged remote resource descriptor differs from the verified release')
  }
  const release = OrcadResourceReleaseSchema.parse(JSON.parse(bytes.toString('utf8')))
  if (release.appVersion !== appVersion) {
    throw new Error(
      `Remote resource version ${release.appVersion} does not match app ${appVersion}`
    )
  }
  const targets = Object.keys(release.targets)
  if (
    targets.some((target) => !isNodeRuntimeTarget(target)) ||
    requiredTargets.some((target) => !release.targets[target])
  ) {
    throw new Error('Packaged remote resource release has unsupported or missing targets')
  }
  return { appVersion: release.appVersion, targets }
}

module.exports = { verifyPackagedOrcadResources }
