import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { z } from 'zod'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import type {
  ChatTranslationApi,
  ChatTranslationConfig,
  ChatTranslationConfigInput,
  ChatTranslationRequest,
  ChatTranslationResult
} from '../../shared/chat-translation/chat-translation-types'
import {
  configureChatTranslation,
  publicChatTranslationConfig,
  readChatTranslationApiKey,
  readChatTranslationConfig
} from './chat-translation-config'
import { requestChatTranslation } from './chat-translation-request'

const MAX_CACHE_BYTES = 2 * 1024 * 1024
const MAX_CACHE_ENTRIES = 128
const MAX_PENDING_REQUESTS = 4
const TranslationInput = z.object({
  text: z.string().max(40000),
  targetLanguage: z.enum(['en', 'zh'])
})

export function createChatTranslationService(options: { configPath: string }): ChatTranslationApi {
  const configPath = options.configPath
  const cache = new Map<string, string>()
  const pending = new Map<
    string,
    { result: Promise<ChatTranslationResult>; abort: AbortController }
  >()
  const operations = new Map<string, Promise<void>>()
  let cacheBytes = 0

  const getConfig = async (): Promise<ChatTranslationConfig> =>
    runKeyedSerializedOperation(operations, 'config', async () =>
      publicChatTranslationConfig(await readChatTranslationConfig(configPath))
    )

  const configure = async (input: ChatTranslationConfigInput): Promise<ChatTranslationConfig> => {
    return runKeyedSerializedOperation(operations, 'config', async () => {
      const next = await configureChatTranslation(configPath, input)
      for (const entry of pending.values()) {
        entry.abort.abort()
      }
      pending.clear()
      cache.clear()
      cacheBytes = 0
      return publicChatTranslationConfig(next)
    })
  }

  const translate = async (input: ChatTranslationRequest): Promise<ChatTranslationResult> => {
    const parsed = TranslationInput.safeParse(input)
    if (!parsed.success) {
      throw new Error('Translation accepts up to 40,000 characters per message.')
    }
    const request = parsed.data
    if (!request.text.trim()) {
      return { text: request.text }
    }
    const { result } = await runKeyedSerializedOperation(operations, 'config', async () => {
      const config = await readChatTranslationConfig(configPath)
      if (!config.endpoint || !config.model) {
        throw new Error('Configure a translation endpoint and model in Chat settings.')
      }
      const key = createHash('sha256')
        .update(JSON.stringify([config, request]))
        .digest('hex')
      const cached = cache.get(key)
      if (cached !== undefined) {
        cache.delete(key)
        cache.set(key, cached)
        return { result: Promise.resolve({ text: cached }) }
      }
      const inflight = pending.get(key)
      if (inflight) {
        return { result: inflight.result }
      }
      if (pending.size >= MAX_PENDING_REQUESTS) {
        throw new Error('Too many translation requests. Wait for a translation to finish.')
      }
      const abort = new AbortController()
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(45000)])
      const result = requestChatTranslation(
        config,
        readChatTranslationApiKey(config),
        request,
        signal
      )
        .then((text) => {
          if (signal.aborted) {
            throw new Error(
              'The translation request failed. Check the endpoint and network connection.'
            )
          }
          cache.set(key, text)
          cacheBytes += text.length * 2
          while (cache.size > MAX_CACHE_ENTRIES || cacheBytes > MAX_CACHE_BYTES) {
            const oldest = cache.entries().next().value
            if (!oldest) {
              break
            }
            cache.delete(oldest[0])
            cacheBytes -= oldest[1].length * 2
          }
          return { text }
        })
        .finally(() => {
          if (pending.get(key)?.result === result) {
            pending.delete(key)
          }
        })
      pending.set(key, { result, abort })
      return { result }
    })
    return result
  }

  return { getConfig, configure, translate }
}

const services = new Map<string, ChatTranslationApi>()

export function getChatTranslationService(profileDirectory: string): ChatTranslationApi {
  const directory = resolve(profileDirectory)
  const key = process.platform === 'win32' ? directory.toLowerCase() : directory
  let service = services.get(key)
  if (!service) {
    service = createChatTranslationService({ configPath: join(directory, 'chat-translation.json') })
    services.set(key, service)
  }
  return service
}
