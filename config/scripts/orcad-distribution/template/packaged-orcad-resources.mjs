import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { t as listTar } from 'tar'
import {
  ORCAD_TEMPLATE_TARGETS,
  isNodeRuntimeTarget,
  pinnedNodeRuntimeAsset
} from '../../../../src/shared/node-runtime/node-runtime-pin.ts'
import {
  ORCAD_NODE_RUNTIME_MARKER_FILENAME,
  ORCAD_SERVER_TARGET_FILENAME,
  ORCAD_TEMPLATE_MANIFEST_FILENAME,
  orcadTemplateCommonFilenames,
  orcadTemplateTargetFilenames
} from '../../../../src/shared/remote-runtime/orcad-distribution/orcad-artifacts.ts'
import { orcadAgentBrowserNativeName } from '../../../../src/shared/remote-runtime/orcad-distribution/orcad-agent-browser-name.ts'
import {
  ORCAD_RESOURCE_RELEASE_FILENAME,
  OrcadResourceReleaseSchema
} from '../../../../src/main/orcad/artifact-slots/orcad-resource-release.ts'
import { OrcadTemplateManifestSchema } from '../../../../src/main/orcad/artifact-slots/orcad-template-manifest.ts'
import { fetchPinnedFile } from '../prebuilds/pinned-node-downloads.mjs'

/** @param {string} archive */
async function readArchiveInventory(archive) {
  const files = new Map()
  const texts = new Map()
  const seen = new Set()
  let invalid = false
  await listTar({
    file: archive,
    sync: false,
    onReadEntry(entry) {
      const components = entry.path.replace(/\/$/u, '').split('/')
      if (
        components[0] !== 'orcad-template' ||
        components.some((part) => !part || part === '.' || part === '..' || /[\\:]/u.test(part))
      ) {
        invalid = true
      }
      if (entry.type === 'Directory') {
        return
      }
      if (entry.type !== 'File' || seen.has(entry.path)) {
        invalid = true
      }
      seen.add(entry.path)
      const hash = createHash('sha256')
      const retainText =
        entry.path === `orcad-template/${ORCAD_TEMPLATE_MANIFEST_FILENAME}` ||
        entry.path.endsWith(`/${ORCAD_NODE_RUNTIME_MARKER_FILENAME}`) ||
        entry.path.endsWith(`/${ORCAD_SERVER_TARGET_FILENAME}`)
      const text = []
      if (retainText && entry.size > 1024 * 1024) {
        invalid = true
      }
      entry.on('data', (bytes) => {
        hash.update(bytes)
        if (retainText && entry.size <= 1024 * 1024) {
          text.push(bytes)
        }
      })
      entry.on('end', () => {
        files.set(entry.path, hash.digest('hex'))
        if (retainText) {
          texts.set(entry.path, Buffer.concat(text).toString('utf8'))
        }
      })
    }
  })
  if (invalid) {
    throw new Error('Remote resource archive has duplicate entries, links, or oversized metadata')
  }
  return { files, texts }
}

function templateFileHashes(manifest, target) {
  const hashes = new Map()
  for (const filename of orcadTemplateCommonFilenames()) {
    hashes.set(`orcad-template/${filename}`, manifest.commonSha256[filename])
  }
  const targetManifest = manifest.targets[target]
  if (!targetManifest) {
    throw new Error(`Qualified template omits ${target}`)
  }
  const [platform, arch] = target.split('-')
  const browserName = orcadAgentBrowserNativeName(
    platform,
    arch,
    target.endsWith('-musl') ? 'musl' : 'glibc'
  )
  if (targetManifest.browserName !== browserName) {
    throw new Error(
      `${target} remote resources require a pinned ${browserName}; rebuild the qualified template with ORCAD_OMIT_AGENT_BROWSER=0`
    )
  }
  for (const filename of orcadTemplateTargetFilenames(target)) {
    hashes.set(`orcad-template/targets/${target}/${filename}`, targetManifest.files[filename])
  }
  hashes.set(`orcad-template/targets/${target}/${browserName}`, targetManifest.browserSha256)
  return hashes
}

async function verifyResourceArchive(archive, target, pin, qualifiedTemplate) {
  const { files, texts } = await readArchiveInventory(archive)
  const manifestName = `orcad-template/${ORCAD_TEMPLATE_MANIFEST_FILENAME}`
  if (files.get(manifestName) !== pin.templateManifestSha256) {
    throw new Error(`${target} remote resource manifest differs from the packaged pin`)
  }
  const manifest = OrcadTemplateManifestSchema.parse(JSON.parse(texts.get(manifestName)))
  const targetManifest = manifest.targets[target]
  if (
    Object.keys(manifest.targets).length !== 1 ||
    !targetManifest ||
    targetManifest.packagedBrowser ||
    targetManifest.packagedRipgrep
  ) {
    throw new Error(`${target} remote resource archive is not a self-contained target`)
  }
  const expected = templateFileHashes(manifest, target)
  if (qualifiedTemplate) {
    const qualified = templateFileHashes(qualifiedTemplate, target)
    if (
      qualified.size !== expected.size ||
      [...qualified].some(([filename, digest]) => !digest || expected.get(filename) !== digest)
    ) {
      throw new Error(`${target} remote resources differ from this app's qualified template`)
    }
  }
  expected.set(manifestName, pin.templateManifestSha256)
  if (
    files.size !== expected.size ||
    [...expected].some(([filename, digest]) => !digest || files.get(filename) !== digest)
  ) {
    throw new Error(`${target} remote resource files differ from the qualified template`)
  }
  const targetRoot = `orcad-template/targets/${target}`
  if (
    texts.get(`${targetRoot}/${ORCAD_SERVER_TARGET_FILENAME}`)?.trim() !== target ||
    texts.get(`${targetRoot}/${ORCAD_NODE_RUNTIME_MARKER_FILENAME}`)?.trim() !==
      pinnedNodeRuntimeAsset(target).executableSha256
  ) {
    throw new Error(`${target} remote resources use an unexpected target or Node runtime`)
  }
}

/** Fresh transfers prove publication; local producer outputs cannot satisfy this check. */
export async function verifyPublishedOrcadResources(releasePath, cacheDir) {
  const release = OrcadResourceReleaseSchema.parse(JSON.parse(await readFile(releasePath, 'utf8')))
  return verifyRelease(release, cacheDir)
}

async function verifyRelease(release, cacheDir, qualifiedTemplate) {
  const staging = join(cacheDir, `.verify-${process.pid}-${randomUUID()}`)
  try {
    for (const [target, pin] of Object.entries(release.targets)) {
      if (!isNodeRuntimeTarget(target)) {
        throw new Error(`Unsupported remote resource target: ${target}`)
      }
      const archive = await fetchPinnedFile({
        url: pin.url,
        destination: join(staging, `${target}.tar.gz`),
        sha256: pin.archiveSha256
      })
      await verifyResourceArchive(archive, target, pin, qualifiedTemplate)
    }
    return { verified: Object.keys(release.targets) }
  } finally {
    await rm(staging, { force: true, recursive: true })
  }
}

/** Call before dropping bundled template resources; any failure must abort packaging. */
export async function preparePackagedOrcadResources({
  releasePath,
  appVersion,
  verificationDir,
  templateDir,
  requiredTargets = ORCAD_TEMPLATE_TARGETS
}) {
  const absolutePath = resolve(releasePath)
  const bytes = await readFile(absolutePath)
  const release = OrcadResourceReleaseSchema.parse(JSON.parse(bytes.toString('utf8')))
  if (release.appVersion !== appVersion) {
    throw new Error(
      `Remote resource version ${release.appVersion} does not match app ${appVersion}`
    )
  }
  const missing = requiredTargets.filter((target) => !release.targets[target])
  if (missing.length) {
    throw new Error(`Remote resource release omits required targets: ${missing.join(', ')}`)
  }
  const qualifiedTemplate = OrcadTemplateManifestSchema.parse(
    JSON.parse(await readFile(join(templateDir, ORCAD_TEMPLATE_MANIFEST_FILENAME), 'utf8'))
  )
  for (const target of Object.keys(release.targets)) {
    templateFileHashes(qualifiedTemplate, target)
  }
  const { verified } = await verifyRelease(release, verificationDir, qualifiedTemplate)
  const digest = createHash('sha256').update(bytes).digest('hex')
  const snapshotDir = join(verificationDir, 'descriptors')
  const snapshot = join(snapshotDir, `${digest}.json`)
  const temporary = `${snapshot}.${randomUUID()}.tmp`
  await mkdir(snapshotDir, { recursive: true })
  try {
    await writeFile(temporary, bytes)
    await rename(temporary, snapshot)
  } finally {
    await rm(temporary, { force: true })
  }
  return {
    extraResource: { from: snapshot, to: ORCAD_RESOURCE_RELEASE_FILENAME },
    targets: verified
  }
}
