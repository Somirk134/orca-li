import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { waitForPromiseWithSignal } from '../../../shared/concurrency/abort-signal-reason'
import type { NodeRuntimeTarget } from '../../../shared/node-runtime/node-runtime-pin'
import {
  ORCAD_TEMPLATE_MANIFEST_FILENAME,
  ORCAD_TEMPLATE_TARGETS_DIR,
  orcadTemplateCommonFilenames,
  orcadTemplateTargetFilenames
} from '../../../shared/remote-runtime/orcad-distribution/orcad-artifacts'
import { findOrcadCachePath } from '../../node-runtime/orcad-cache-path'
import {
  fileSha256,
  materializeVerifiedRuntimeArchive,
  type PinnedRuntimeMaterializeOptions
} from '../../node-runtime/pinned-runtime-materializer'
import { extractRuntimeArchive } from '../../node-runtime/runtime-archive-download'
import {
  OrcadArtifactsUnavailableError,
  OrcadHostUnsupportedError
} from '../diagnostics/orcad-host-unavailable'
import { OrcadResourceReleaseSchema, type OrcadResourceRelease } from './orcad-resource-release'
import { OrcadTemplateManifestSchema } from './orcad-template-manifest'

const downloads = new Map<string, Promise<string>>()

export async function materializeOrcadResourceTemplate(args: {
  releasePath: string
  appVersion: string
  target: NodeRuntimeTarget
  cacheRoot: string
  options?: PinnedRuntimeMaterializeOptions
}): Promise<string> {
  const { options = {} } = args
  options.signal?.throwIfAborted()
  const release = OrcadResourceReleaseSchema.parse(
    JSON.parse(await readFile(args.releasePath, 'utf8'))
  )
  if (release.appVersion !== args.appVersion) {
    throw new OrcadArtifactsUnavailableError(
      `Remote resources belong to Orca ${release.appVersion}, not ${args.appVersion}`
    )
  }
  const pin = release.targets[args.target]
  if (!pin) {
    throw new OrcadHostUnsupportedError(
      `This remote resource release does not support ${args.target}`
    )
  }
  const key = `${args.cacheRoot}\0${args.target}\0${pin.archiveSha256}\0${pin.templateManifestSha256}`
  let pending = downloads.get(key)
  if (!pending) {
    // One canceled connection must not abort another host's shared resource download.
    pending = downloadTemplate(args.target, pin, args.cacheRoot, {
      ...options,
      signal: AbortSignal.timeout(300_000)
    }).finally(() => downloads.delete(key))
    downloads.set(key, pending)
  }
  return waitForPromiseWithSignal(pending, options.signal)
}

async function downloadTemplate(
  target: NodeRuntimeTarget,
  pin: OrcadResourceRelease['targets'][string],
  cacheRoot: string,
  options: PinnedRuntimeMaterializeOptions
): Promise<string> {
  const root = join(cacheRoot, 'resource-templates', target, pin.archiveSha256)
  const cached = await findOrcadCachePath(
    (attempt) => join(root, attempt ? `template-repair-${attempt}` : 'template'),
    (path) => verifiedTemplate(path, target, pin.templateManifestSha256)
  )
  if (cached.verified) {
    return cached.path
  }
  const archive = await materializeVerifiedRuntimeArchive(
    {
      label: `${target} SSH/WSL resources`,
      url: pin.url,
      archiveSha256: pin.archiveSha256
    },
    join(root, 'archives'),
    options
  )
  const staging = join(root, `.extract-${process.pid}-${randomUUID()}`)
  await mkdir(staging, { recursive: true })
  try {
    const extracted = await extractRuntimeArchive(
      { label: `${target} SSH/WSL resources`, member: 'orcad-template' },
      archive,
      staging,
      options.signal
    )
    if (extracted.code !== 0) {
      throw new Error(`Remote resource extraction failed: ${extracted.stderr || extracted.stdout}`)
    }
    const template = join(staging, 'orcad-template')
    if (!(await verifiedTemplate(template, target, pin.templateManifestSha256))) {
      throw new Error(`Downloaded ${target} remote resources do not match the packaged manifest`)
    }
    try {
      await rename(template, cached.path)
    } catch (error) {
      if (!(await verifiedTemplate(cached.path, target, pin.templateManifestSha256))) {
        throw new Error('Remote resource cache could not be published', { cause: error })
      }
    }
    return cached.path
  } finally {
    await rm(staging, { force: true, recursive: true })
  }
}

async function verifiedTemplate(
  templateDir: string,
  target: NodeRuntimeTarget,
  expectedManifestSha256: string
): Promise<boolean> {
  const manifestPath = join(templateDir, ORCAD_TEMPLATE_MANIFEST_FILENAME)
  if ((await fileSha256(manifestPath)) !== expectedManifestSha256) {
    return false
  }
  const manifest = OrcadTemplateManifestSchema.parse(
    JSON.parse(await readFile(manifestPath, 'utf8'))
  )
  const targetManifest = manifest.targets[target]
  if (!targetManifest || targetManifest.packagedBrowser || targetManifest.packagedRipgrep) {
    return false
  }
  const targetDir = join(templateDir, ORCAD_TEMPLATE_TARGETS_DIR, target)
  const files = [
    ...orcadTemplateCommonFilenames().map((filename) => ({
      path: join(templateDir, filename),
      sha256: manifest.commonSha256[filename]
    })),
    ...orcadTemplateTargetFilenames(target).map((filename) => ({
      path: join(targetDir, filename),
      sha256: targetManifest.files[filename]
    })),
    ...(targetManifest.browserName
      ? [
          {
            path: join(targetDir, targetManifest.browserName),
            sha256: targetManifest.browserSha256
          }
        ]
      : [])
  ]
  for (const file of files) {
    if (!file.sha256 || (await fileSha256(file.path)) !== file.sha256) {
      return false
    }
  }
  return true
}
