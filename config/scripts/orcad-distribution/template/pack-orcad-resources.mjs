#!/usr/bin/env node
import { createHash, randomUUID } from 'node:crypto'
import { copyFile, lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { c as createTar } from 'tar'
import { isNodeRuntimeTarget } from '../../../../src/shared/node-runtime/node-runtime-pin.ts'
import {
  ORCAD_TEMPLATE_MANIFEST_FILENAME,
  ORCAD_TEMPLATE_TARGETS_DIR,
  orcadTemplateCommonFilenames,
  orcadTemplatePackagedRipgrep,
  orcadTemplateTargetFilenames
} from '../../../../src/shared/remote-runtime/orcad-distribution/orcad-artifacts.ts'
import { orcadAgentBrowserNativeName } from '../../../../src/shared/remote-runtime/orcad-distribution/orcad-agent-browser-name.ts'
import {
  ORCAD_RESOURCE_RELEASE_FILENAME,
  OrcadResourceReleaseSchema
} from '../../../../src/main/orcad/artifact-slots/orcad-resource-release.ts'
import { OrcadTemplateManifestSchema } from '../../../../src/main/orcad/artifact-slots/orcad-template-manifest.ts'
import { assertNotDarkBuild } from '../../../dark-build-switches.cjs'
import { verifyPublishedOrcadResources } from './packaged-orcad-resources.mjs'
import { isDirectInvocation } from '../../tool-invocation/script-entry-detection.mjs'

const root = resolve(import.meta.dirname, '../../../..')

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

async function copyVerified(source, destination, expected) {
  if (!(await lstat(source)).isFile()) {
    throw new Error(`Remote resource must be a regular file: ${source}`)
  }
  await mkdir(dirname(destination), { recursive: true })
  await copyFile(source, destination)
  if (sha256(await readFile(destination)) !== expected) {
    throw new Error(`Remote resource changed or differs from its manifest: ${source}`)
  }
}

async function packTarget({ templateDir, manifest, target, outDir, baseUrl }) {
  const staging = join(outDir, `.staging-${process.pid}-${randomUUID()}`)
  const destination = join(staging, 'orcad-template')
  const targetManifest = manifest.targets[target]
  const targetRoot = join(destination, ORCAD_TEMPLATE_TARGETS_DIR, target)
  await mkdir(targetRoot, { recursive: true })
  try {
    for (const filename of orcadTemplateCommonFilenames()) {
      await copyVerified(
        join(templateDir, filename),
        join(destination, filename),
        manifest.commonSha256[filename]
      )
    }
    const packagedRipgrep = orcadTemplatePackagedRipgrep(
      manifest.schemaVersion,
      target,
      targetManifest.packagedRipgrep
    )
    const files = {}
    for (const filename of orcadTemplateTargetFilenames(target)) {
      const source =
        filename === packagedRipgrep
          ? join(dirname(templateDir), filename)
          : join(templateDir, ORCAD_TEMPLATE_TARGETS_DIR, target, filename)
      await copyVerified(source, join(targetRoot, filename), targetManifest.files[filename])
      files[filename] = targetManifest.files[filename]
    }
    const browser = {}
    if (targetManifest.browserName) {
      const source = join(
        targetManifest.packagedBrowser
          ? dirname(templateDir)
          : join(templateDir, ORCAD_TEMPLATE_TARGETS_DIR, target),
        targetManifest.browserName
      )
      await copyVerified(
        source,
        join(targetRoot, targetManifest.browserName),
        targetManifest.browserSha256
      )
      browser.browserName = targetManifest.browserName
      browser.browserSha256 = targetManifest.browserSha256
    }
    const templateManifest = `${JSON.stringify({
      schemaVersion: 3,
      commonSha256: manifest.commonSha256,
      targets: { [target]: { files, ...browser } }
    })}\n`
    await writeFile(join(destination, ORCAD_TEMPLATE_MANIFEST_FILENAME), templateManifest)
    const temporaryArchive = join(staging, 'resources.tar.gz')
    await createTar(
      {
        file: temporaryArchive,
        cwd: staging,
        gzip: { level: 9 },
        portable: true,
        mtime: new Date(Number(process.env.SOURCE_DATE_EPOCH ?? 0) * 1000)
      },
      ['orcad-template']
    )
    const archiveSha256 = sha256(await readFile(temporaryArchive))
    const filename = `orca-remote-${target}-${archiveSha256}.tar.gz`
    await rename(temporaryArchive, join(outDir, filename))
    return {
      url: new URL(filename, baseUrl).href,
      archiveSha256,
      templateManifestSha256: sha256(templateManifest)
    }
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

/** The release descriptor must ship with the app only after these archives are published. */
export async function packOrcadResources({ templateDir, outDir, baseUrl, targets }) {
  assertNotDarkBuild([templateDir])
  const url = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error(
      '--base-url must be an HTTPS directory URL without credentials, query or fragment'
    )
  }
  const manifest = OrcadTemplateManifestSchema.parse(
    JSON.parse(await readFile(join(templateDir, ORCAD_TEMPLATE_MANIFEST_FILENAME), 'utf8'))
  )
  const selectedTargets = targets ?? Object.keys(manifest.targets)
  if (!selectedTargets.length) {
    throw new Error('Remote resources require at least one target')
  }
  await mkdir(outDir, { recursive: true })
  const resources = {}
  for (const target of selectedTargets) {
    if (!isNodeRuntimeTarget(target) || !manifest.targets[target]) {
      throw new Error(`No qualified template for ${target}`)
    }
    const [platform, arch] = target.split('-')
    const browserName = orcadAgentBrowserNativeName(
      platform,
      arch,
      target.endsWith('-musl') ? 'musl' : 'glibc'
    )
    if (manifest.targets[target].browserName !== browserName) {
      throw new Error(
        `${target} remote resources require a pinned browser driver; rebuild the qualified template with ORCAD_OMIT_AGENT_BROWSER=0`
      )
    }
    resources[target] = await packTarget({ templateDir, manifest, target, outDir, baseUrl: url })
  }
  const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const release = OrcadResourceReleaseSchema.parse({
    schemaVersion: 1,
    appVersion: version,
    targets: resources
  })
  const releasePath = join(outDir, ORCAD_RESOURCE_RELEASE_FILENAME)
  await writeFile(releasePath, `${JSON.stringify(release, null, 2)}\n`)
  return { releasePath, targets: Object.keys(release.targets) }
}

if (isDirectInvocation(import.meta.url, process.argv[1])) {
  const { values } = parseArgs({
    options: {
      template: { type: 'string' },
      'out-dir': { type: 'string' },
      'base-url': { type: 'string' },
      targets: { type: 'string' },
      'verify-published': { type: 'string' }
    }
  })
  const outDir = resolve(values['out-dir'] ?? join(root, 'out', 'remote-resources'))
  if (values['verify-published']) {
    console.log(
      JSON.stringify(
        await verifyPublishedOrcadResources(
          resolve(values['verify-published']),
          join(outDir, '.published-verification')
        )
      )
    )
  } else {
    if (!values.template || !values['base-url']) {
      throw new Error(
        'Usage: pack-orcad-resources.mjs --template <dir> --base-url <https-directory> [--out-dir <dir>] [--targets <comma-separated>]'
      )
    }
    console.log(
      JSON.stringify(
        await packOrcadResources({
          templateDir: resolve(values.template),
          outDir,
          baseUrl: values['base-url'],
          targets: values.targets?.split(',')
        })
      )
    )
  }
}
