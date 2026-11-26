import { z } from 'zod'
import { errnoCodeOrUnknown } from '../../shared/errors/errno-code'
import { readNodeFileWithinLimit } from '../../shared/file-content/node-bounded-file-reader'
import { getSecretStore, type SecretStore } from '../../shared/secure-storage/secret-store'
import type {
  ChatTranslationConfig,
  ChatTranslationConfigInput
} from '../../shared/chat-translation/chat-translation-types'
import { inCredentialFileOrder, stageCredentialFile } from '../credentials/credential-file-io'

const StoredConfig = z.object({
  endpoint: z.string().max(4096),
  model: z.string().max(200),
  encryptedApiKey: z.string().max(65536).optional()
})

export type StoredChatTranslationConfig = z.infer<typeof StoredConfig>

export function chatTranslationEndpoint(value: string): string {
  if (!value.trim()) {
    return ''
  }
  let endpoint: URL
  try {
    endpoint = new URL(value.trim())
  } catch {
    throw new Error('Enter a valid translation endpoint URL.')
  }
  const loopback =
    endpoint.hostname === 'localhost' ||
    endpoint.hostname === '[::1]' ||
    /^127(?:\.\d{1,3}){3}$/u.test(endpoint.hostname)
  if (
    (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && loopback)) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash
  ) {
    throw new Error('Use HTTPS for translation, or HTTP on localhost, without URL credentials.')
  }
  return endpoint.href
}

export function publicChatTranslationConfig(
  config: StoredChatTranslationConfig
): ChatTranslationConfig {
  return {
    endpoint: config.endpoint,
    model: config.model,
    hasApiKey: !!config.encryptedApiKey
  }
}

async function readConfig(path: string): Promise<StoredChatTranslationConfig> {
  let raw: string
  try {
    raw = (
      await readNodeFileWithinLimit(path, 128 * 1024, { regularFileOnly: true })
    ).buffer.toString('utf8')
  } catch (error) {
    if (errnoCodeOrUnknown(error) === 'ENOENT') {
      return { endpoint: '', model: '' }
    }
    throw new Error('The translation configuration could not be read.')
  }
  try {
    const config = StoredConfig.parse(JSON.parse(raw))
    const endpoint = chatTranslationEndpoint(config.endpoint)
    if (config.encryptedApiKey && !endpoint) {
      throw new Error('Missing key origin')
    }
    return { ...config, endpoint }
  } catch {
    throw new Error('The translation configuration could not be read.')
  }
}

export function readChatTranslationConfig(path: string): Promise<StoredChatTranslationConfig> {
  return inCredentialFileOrder(path, () => readConfig(path))
}

function protectedTranslationSecretStore(): SecretStore {
  try {
    const secrets = getSecretStore()
    if (secrets.isEncryptionAvailable() && secrets.describeProtectionGap() === null) {
      return secrets
    }
  } catch {}
  throw new Error('Secure storage is unavailable. Unlock the system keychain to save a key.')
}

export function readChatTranslationApiKey(config: StoredChatTranslationConfig): string | null {
  if (!config.encryptedApiKey) {
    return null
  }
  const secrets = protectedTranslationSecretStore()
  try {
    return secrets.decryptString(Buffer.from(config.encryptedApiKey, 'base64'))
  } catch {
    throw new Error('The saved translation API key could not be decrypted. Enter it again.')
  }
}

export function configureChatTranslation(
  path: string,
  input: ChatTranslationConfigInput
): Promise<StoredChatTranslationConfig> {
  return inCredentialFileOrder(path, async () => {
    const parsed = z
      .object({
        endpoint: z.string().max(4096),
        model: z.string().trim().max(200),
        apiKey: z
          .string()
          .trim()
          .max(8192)
          .regex(/^[^\r\n\0]*$/u)
          .optional()
      })
      .safeParse(input)
    if (!parsed.success) {
      throw new Error('The translation configuration is invalid.')
    }
    const endpoint = chatTranslationEndpoint(parsed.data.endpoint)
    const current = await readConfig(path)
    const key = parsed.data.apiKey
    if (
      current.encryptedApiKey &&
      key === undefined &&
      (!endpoint || new URL(endpoint).origin !== new URL(current.endpoint).origin)
    ) {
      throw new Error('Enter or clear the API key when changing translation servers.')
    }
    let encryptedApiKey = current.encryptedApiKey
    if (key !== undefined) {
      encryptedApiKey = undefined
      if (key) {
        if (!endpoint) {
          throw new Error('The translation configuration is invalid.')
        }
        try {
          const secrets = protectedTranslationSecretStore()
          const sealed = secrets.encryptStringAsync
            ? await secrets.encryptStringAsync(key)
            : secrets.encryptString(key)
          encryptedApiKey = sealed.toString('base64')
        } catch {
          throw new Error(
            'Secure storage is unavailable. Unlock the system keychain to save a key.'
          )
        }
      }
    }
    const next = {
      endpoint,
      model: parsed.data.model,
      ...(encryptedApiKey ? { encryptedApiKey } : {})
    }
    try {
      await stageCredentialFile(path, JSON.stringify(next), {
        durable: true,
        createDirectory: true,
        requirePrivateWindowsFile: true
      })
    } catch {
      throw new Error('The translation configuration could not be saved.')
    }
    return next
  })
}
