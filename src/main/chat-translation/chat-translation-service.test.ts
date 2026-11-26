import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { createServer, type Server, type RequestListener } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { z } from 'zod'
import {
  _resetSecretStoreForTests,
  getSecretStore,
  setSecretStore
} from '../../shared/secure-storage/secret-store'
import { createFakeWindowsSecurity } from '../../shared/secure-storage/windows-security-addon.test-fixture'
import {
  resetWindowsSecurityLoadForTests,
  setWindowsSecurityForTests
} from '../../shared/secure-storage/windows-security-addon'
import { createChatTranslationService, getChatTranslationService } from './chat-translation-service'
import { chatTranslationEndpoint } from './chat-translation-config'

let directory: string
const servers: Server[] = []

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'orca-chat-translation-'))
  const key = randomBytes(32)
  setSecretStore({
    isEncryptionAvailable: () => true,
    describeProtectionGap: () => null,
    encryptString: (text) => {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key, iv)
      const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
      return Buffer.concat([iv, cipher.getAuthTag(), encrypted])
    },
    decryptString: (sealed) => {
      const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12))
      decipher.setAuthTag(sealed.subarray(12, 28))
      return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString(
        'utf8'
      )
    }
  })
  setWindowsSecurityForTests(createFakeWindowsSecurity())
})

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections()
          server.close(() => resolve())
        })
    )
  )
  await rm(directory, { recursive: true, force: true })
  _resetSecretStoreForTests()
  resetWindowsSecurityLoadForTests()
})

async function listen(handler: RequestListener): Promise<string> {
  const server = createServer(handler)
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Missing test listener')
  }
  return `http://127.0.0.1:${address.port}/v1/chat/completions`
}

it('allows encrypted or loopback transport and rejects embedded credentials', () => {
  for (const endpoint of [
    'http://example.com/v1/chat/completions',
    'https://user:secret@example.com/v1/chat/completions',
    'file:///tmp/completions',
    'https://example.com/v1/chat/completions#secret'
  ]) {
    expect(() => chatTranslationEndpoint(endpoint)).toThrow()
  }
  expect(chatTranslationEndpoint('http://localhost:1234/v1/chat/completions')).toBe(
    'http://localhost:1234/v1/chat/completions'
  )
  expect(chatTranslationEndpoint('http://[::1]:1234/v1/chat/completions')).toBe(
    'http://[::1]:1234/v1/chat/completions'
  )
})

it('persists a sealed, origin-bound key and preserves it when secure storage is unavailable', async () => {
  const authorization: (string | undefined)[] = []
  const endpoint = await listen((request, response) => {
    authorization.push(request.headers.authorization)
    request.resume()
    response.end(JSON.stringify({ choices: [{ message: { content: 'translated' } }] }))
  })
  const configPath = join(directory, 'provider.json')
  const service = createChatTranslationService({ configPath })
  await service.configure({ endpoint, model: 'local-model', apiKey: 'sensitive-fixture-key' })
  const saved = await readFile(configPath, 'utf8')
  expect(saved).not.toContain('sensitive-fixture-key')
  if (process.platform !== 'win32') {
    expect((await stat(configPath)).mode & 0o777).toBe(0o600)
  }
  const reopened = createChatTranslationService({ configPath })
  await reopened.translate({ text: 'hello', targetLanguage: 'zh' })
  expect(authorization).toEqual(['Bearer sensitive-fixture-key'])
  await expect(reopened.configure({ endpoint: '', model: '' })).rejects.toThrow(
    'Enter or clear the API key'
  )
  await expect(
    reopened.configure({
      endpoint: 'https://different.example/v1/chat/completions',
      model: 'other'
    })
  ).rejects.toThrow('Enter or clear the API key')
  expect(await readFile(configPath, 'utf8')).toBe(saved)
  setSecretStore({ ...getSecretStore(), describeProtectionGap: () => 'unprotected' })
  await expect(
    reopened.translate({ text: 'different input', targetLanguage: 'zh' })
  ).rejects.toThrow('Secure storage is unavailable')
  expect(authorization).toEqual(['Bearer sensitive-fixture-key'])
  await expect(
    reopened.configure({ endpoint, model: 'replacement-model', apiKey: 'replacement-key' })
  ).rejects.toThrow('Secure storage is unavailable')
  expect(await readFile(configPath, 'utf8')).toBe(saved)
  expect(await reopened.configure({ endpoint: '', model: '', apiKey: '' })).toEqual({
    endpoint: '',
    model: '',
    hasApiKey: false
  })
})

it('shares concurrent work, caches valid results and rejects damaged protected content', async () => {
  let requests = 0
  let corrupt = false
  const arrived = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const endpoint = await listen((request, response) => {
    requests++
    let body = ''
    request.setEncoding('utf8')
    request.on('data', (chunk: string) => {
      body += chunk
    })
    request.on('end', () => {
      arrived.resolve()
      void release.promise.then(() => {
        const input = z
          .object({
            messages: z.tuple([
              z.object({ content: z.string() }),
              z.object({ content: z.string() })
            ])
          })
          .parse(JSON.parse(body))
        const text = input.messages[1].content
        const content = corrupt ? 'missing protected text' : text.replace('Translate ', '翻译 ')
        response.end(JSON.stringify({ choices: [{ message: { content } }] }))
      })
    })
  })
  const service = createChatTranslationService({ configPath: join(directory, 'provider.json') })
  await service.configure({ endpoint, model: 'local-model' })
  const input = { text: 'Translate `const x = 1` now.', targetLanguage: 'zh' as const }
  const first = service.translate(input)
  const second = service.translate(input)
  await arrived.promise
  await service.getConfig()
  expect(requests).toBe(1)
  release.resolve()
  expect(await Promise.all([first, second])).toEqual([
    { text: '翻译 `const x = 1` now.' },
    { text: '翻译 `const x = 1` now.' }
  ])
  expect(await service.translate(input)).toEqual({ text: '翻译 `const x = 1` now.' })
  expect(requests).toBe(1)
  corrupt = true
  const damaged = { ...input, text: 'Translate `const y = 2` now.' }
  await expect(service.translate(damaged)).rejects.toThrow('changed protected code')
  await expect(service.translate(damaged)).rejects.toThrow('changed protected code')
  expect(requests).toBe(3)
  expect(await readFile(join(directory, 'provider.json'), 'utf8')).not.toContain('Translate')
})

it('never follows a redirect carrying a key', async () => {
  let redirectedRequests = 0
  const target = await listen((request, response) => {
    redirectedRequests++
    request.resume()
    response.end('{}')
  })
  const endpoint = await listen((request, response) => {
    request.resume()
    response.writeHead(307, { location: target })
    response.end()
  })
  const service = createChatTranslationService({ configPath: join(directory, 'provider.json') })
  await service.configure({ endpoint, model: 'local-model', apiKey: 'redirect-fixture-key' })
  await expect(service.translate({ text: 'hello', targetLanguage: 'zh' })).rejects.toThrow(
    'request failed'
  )
  expect(redirectedRequests).toBe(0)
})

it('bounds responses and invalidates in-flight results when configuration changes', async () => {
  const arrived = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let oversized = false
  let requests = 0
  const endpoint = await listen((request, response) => {
    requests++
    request.resume()
    arrived.resolve()
    void release.promise.then(() => {
      response.end(
        JSON.stringify({
          choices: [{ message: { content: oversized ? 'x'.repeat(512 * 1024) : 'translated' } }]
        })
      )
    })
  })
  const service = createChatTranslationService({ configPath: join(directory, 'provider.json') })
  await service.configure({ endpoint, model: 'old-model' })
  const input = { text: 'hello', targetLanguage: 'zh' as const }
  const pending = expect(service.translate(input)).rejects.toThrow('request failed')
  await arrived.promise
  await service.configure({ endpoint, model: 'new-model' })
  release.resolve()
  await pending
  expect(await service.translate(input)).toEqual({ text: 'translated' })
  expect(requests).toBe(2)
  oversized = true
  await expect(service.translate({ ...input, text: 'new input' })).rejects.toThrow(
    'incomplete or changed protected code'
  )
})

it('isolates configuration and caches between profile directories', async () => {
  const first = getChatTranslationService(join(directory, 'first'))
  const second = getChatTranslationService(join(directory, 'second'))
  expect(await first.getConfig()).toEqual({ endpoint: '', model: '', hasApiKey: false })
  await expect(stat(join(directory, 'first'))).rejects.toMatchObject({ code: 'ENOENT' })
  await first.configure({ endpoint: 'https://first.example/v1/chat/completions', model: 'first' })
  expect(await second.getConfig()).toEqual({ endpoint: '', model: '', hasApiKey: false })
  expect(await first.getConfig()).toEqual({
    endpoint: 'https://first.example/v1/chat/completions',
    model: 'first',
    hasApiKey: false
  })
})

it('bounds distinct requests while sharing duplicates and releases capacity after cancellation', async () => {
  const arrived = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let requests = 0
  const endpoint = await listen((request, response) => {
    request.resume()
    requests++
    if (requests === 4) {
      arrived.resolve()
    }
    void release.promise.then(() => {
      response.end(JSON.stringify({ choices: [{ message: { content: 'translated' } }] }))
    })
  })
  const service = createChatTranslationService({ configPath: join(directory, 'provider.json') })
  await service.configure({ endpoint, model: 'first-model' })
  const inputs = ['first', 'second', 'third', 'fourth'].map((text) => ({
    text,
    targetLanguage: 'zh' as const
  }))
  const pending = inputs.map((input) => service.translate(input))
  pending.push(service.translate(inputs[0]))
  const cancelled = Promise.allSettled(pending)
  await arrived.promise
  await expect(service.translate({ text: 'fifth', targetLanguage: 'zh' })).rejects.toThrow(
    'Too many translation requests'
  )
  expect(requests).toBe(4)
  await service.configure({ endpoint, model: 'second-model' })
  release.resolve()
  expect((await cancelled).every((result) => result.status === 'rejected')).toBe(true)
  expect(await service.translate(inputs[0])).toEqual({ text: 'translated' })
  expect(requests).toBe(5)
})
