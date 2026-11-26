import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { c as createTar } from 'tar'
import { afterEach, describe, expect, it } from 'vitest'
import { pinnedNodeRuntimeAsset } from '../../../shared/node-runtime/node-runtime-pin'
import {
  ORCAD_NODE_RUNTIME_MARKER_FILENAME,
  ORCAD_SERVER_TARGET_FILENAME,
  ORCAD_TEMPLATE_MANIFEST_FILENAME,
  orcadTemplateCommonFilenames,
  orcadTemplateTargetFilenames
} from '../../../shared/remote-runtime/orcad-distribution/orcad-artifacts'
import { materializeOrcadResourceTemplate } from './orcad-resource-download'

const TARGET = 'linux-x64-glibc'
const VERSION = '1.2.3'
const roots: string[] = []

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

function sha256(bytes: string | Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

async function createRelease(): Promise<{
  releasePath: string
  appVersion: string
  target: typeof TARGET
  cacheRoot: string
  archive: Buffer
}> {
  const root = await mkdtemp(join(tmpdir(), 'orca-remote-resources-'))
  roots.push(root)
  const template = join(root, 'orcad-template')
  const commonSha256: Record<string, string> = {}
  const files: Record<string, string> = {}
  for (const filename of orcadTemplateCommonFilenames()) {
    const path = join(template, filename)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, filename)
    commonSha256[filename] = sha256(filename)
  }
  for (const filename of orcadTemplateTargetFilenames(TARGET)) {
    const path = join(template, 'targets', TARGET, filename)
    const contents =
      filename === ORCAD_SERVER_TARGET_FILENAME
        ? `${TARGET}\n`
        : filename === ORCAD_NODE_RUNTIME_MARKER_FILENAME
          ? `${pinnedNodeRuntimeAsset(TARGET).executableSha256}\n`
          : filename
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, contents)
    files[filename] = sha256(contents)
  }
  const manifest = JSON.stringify({
    schemaVersion: 3,
    commonSha256,
    targets: { [TARGET]: { files } }
  })
  await writeFile(join(template, ORCAD_TEMPLATE_MANIFEST_FILENAME), manifest)
  const archivePath = join(root, 'resources.tar.gz')
  await createTar({ file: archivePath, cwd: root, gzip: true }, ['orcad-template'])
  const archive = await readFile(archivePath)
  const releasePath = join(root, 'orcad-resources.json')
  await writeFile(
    releasePath,
    JSON.stringify({
      schemaVersion: 1,
      appVersion: VERSION,
      targets: {
        [TARGET]: {
          url: 'https://resources.example.invalid/pinned/resources.tar.gz',
          archiveSha256: sha256(archive),
          templateManifestSha256: sha256(manifest)
        }
      }
    })
  )
  return {
    releasePath,
    appVersion: VERSION,
    target: TARGET,
    cacheRoot: join(root, 'cache'),
    archive
  }
}

describe('verified first-use remote resources', () => {
  it('shares one atomic fill when a connecting caller cancels', async () => {
    const fixture = await createRelease()
    let finishDownload!: (response: Response) => void
    let downloadStarted!: () => void
    const started = new Promise<void>((resolve) => {
      downloadStarted = resolve
    })
    const response = new Promise<Response>((resolve) => {
      finishDownload = resolve
    })
    let requests = 0
    const fetcher = async (): Promise<Response> => {
      requests += 1
      downloadStarted()
      return response
    }
    const canceled = new AbortController()
    const first = materializeOrcadResourceTemplate({
      ...fixture,
      options: { fetcher, signal: canceled.signal }
    })
    const rejection = expect(first).rejects.toThrow('disconnected')
    const second = materializeOrcadResourceTemplate({ ...fixture, options: { fetcher } })
    await started
    canceled.abort(new Error('disconnected'))
    await rejection
    finishDownload(new Response(new Uint8Array(fixture.archive)))
    const installed = await second
    expect(await readFile(join(installed, 'orcad.js'), 'utf8')).toBe('orcad.js')
    expect(requests).toBe(1)
  })

  it('rejects changed archive bytes and recovers on the next connection', async () => {
    const fixture = await createRelease()
    await expect(
      materializeOrcadResourceTemplate({
        ...fixture,
        options: { fetcher: async () => new Response('corrupted'), retryDelaysMs: [] }
      })
    ).rejects.toThrow('checksum mismatch')
    const installed = await materializeOrcadResourceTemplate({
      ...fixture,
      options: {
        fetcher: async () => new Response(new Uint8Array(fixture.archive)),
        retryDelaysMs: []
      }
    })
    expect(await readFile(join(installed, 'orcad.js'), 'utf8')).toBe('orcad.js')
  })

  it('repairs changed cached files offline beside the directory held by earlier readers', async () => {
    const fixture = await createRelease()
    const first = await materializeOrcadResourceTemplate({
      ...fixture,
      options: { fetcher: async () => new Response(new Uint8Array(fixture.archive)) }
    })
    await writeFile(join(first, 'orcad.js'), 'changed')
    let requests = 0
    const repaired = await materializeOrcadResourceTemplate({
      ...fixture,
      options: {
        fetcher: async () => {
          requests += 1
          throw new Error('offline')
        }
      }
    })
    expect(await readFile(join(repaired, 'orcad.js'), 'utf8')).toBe('orcad.js')
    expect(await readFile(join(first, 'orcad.js'), 'utf8')).toBe('changed')
    expect(requests).toBe(0)
  })

  it('refuses another app version before requesting executable resources', async () => {
    const fixture = await createRelease()
    let requests = 0
    await expect(
      materializeOrcadResourceTemplate({
        ...fixture,
        appVersion: '2.0.0',
        options: {
          fetcher: async () => {
            requests += 1
            return new Response(new Uint8Array(fixture.archive))
          }
        }
      })
    ).rejects.toThrow('belong to Orca 1.2.3')
    expect(requests).toBe(0)
  })
})
