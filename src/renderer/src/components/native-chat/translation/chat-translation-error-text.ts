import type { Translate } from '@/i18n/use-translate'

export function chatTranslationErrorText(error: unknown, t: Translate, fallback: string): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const messages = [
    [
      'Enter a valid translation endpoint URL.',
      t(
        'components.native-chat.translation.errors.invalidUrl',
        'Enter a valid translation endpoint URL.'
      )
    ],
    [
      'Use HTTPS for translation, or HTTP on localhost, without URL credentials.',
      t(
        'components.native-chat.translation.errors.secureUrl',
        'Use HTTPS for translation, or HTTP on localhost, without URL credentials.'
      )
    ],
    [
      'The translation configuration could not be read.',
      t(
        'components.native-chat.translation.errors.readConfig',
        'The translation configuration could not be read.'
      )
    ],
    [
      'Secure storage is unavailable. Unlock the system keychain to save a key.',
      t(
        'components.native-chat.translation.errors.secureStorage',
        'Secure storage is unavailable. Unlock the system keychain to save a key.'
      )
    ],
    [
      'The saved translation API key could not be decrypted. Enter it again.',
      t(
        'components.native-chat.translation.errors.readKey',
        'The saved translation API key could not be decrypted. Enter it again.'
      )
    ],
    [
      'The translation configuration is invalid.',
      t(
        'components.native-chat.translation.errors.invalidConfig',
        'The translation configuration is invalid.'
      )
    ],
    [
      'Enter or clear the API key when changing translation servers.',
      t(
        'components.native-chat.translation.errors.keyOrigin',
        'Enter or clear the API key when changing translation servers.'
      )
    ],
    [
      'The translation configuration could not be saved.',
      t(
        'components.native-chat.translation.errors.saveConfig',
        'The translation configuration could not be saved.'
      )
    ],
    [
      'Translation accepts up to 40,000 characters per message.',
      t(
        'components.native-chat.translation.errors.tooLong',
        'Translation accepts up to 40,000 characters per message.'
      )
    ],
    [
      'Configure a translation endpoint and model in Chat settings.',
      t(
        'components.native-chat.translation.errors.setup',
        'Configure a translation endpoint and model in Chat settings.'
      )
    ],
    [
      'Too many translation requests. Wait for a translation to finish.',
      t(
        'components.native-chat.translation.errors.concurrency',
        'Too many translation requests. Wait for a translation to finish.'
      )
    ],
    [
      'The translation request failed. Check the endpoint and network connection.',
      t(
        'components.native-chat.translation.errors.network',
        'The translation request failed. Check the endpoint and network connection.'
      )
    ],
    [
      'The translation service rejected the API key.',
      t(
        'components.native-chat.translation.errors.authentication',
        'The translation service rejected the API key.'
      )
    ],
    [
      'The translation service is rate limited. Try again later.',
      t(
        'components.native-chat.translation.errors.rateLimit',
        'The translation service is rate limited. Try again later.'
      )
    ],
    [
      'The translation service returned an error.',
      t(
        'components.native-chat.translation.errors.service',
        'The translation service returned an error.'
      )
    ],
    [
      'The translation was incomplete or changed protected code. Try again.',
      t(
        'components.native-chat.translation.errors.protectedText',
        'The translation was incomplete or changed protected code. Try again.'
      )
    ],
    [
      'Translation changed protected content. Try again.',
      t(
        'components.native-chat.translation.errors.changedCode',
        'Translation changed protected content. Try again.'
      )
    ]
  ]
  return messages.find(([suffix]) => message.endsWith(suffix))?.[1] ?? fallback
}
