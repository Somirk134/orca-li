import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { chatTranslationErrorText } from './chat-translation-error-text'

type Translation = {
  source: string
  language: 'en' | 'zh'
  identity: unknown
  text: string | null
  error: string | null
  pending: boolean
}

export function useNativeChatTranslation(
  source: string,
  language: 'en' | 'zh',
  identity: unknown = source
) {
  const t = useTranslate()
  const request = useRef(0)
  const [translation, setTranslation] = useState<Translation | null>(null)
  useEffect(
    () => () => {
      request.current++
    },
    []
  )
  const current =
    translation?.source === source &&
    translation.language === language &&
    translation.identity === identity
      ? translation
      : null
  const translate = async (): Promise<void> => {
    const id = ++request.current
    setTranslation({ source, language, identity, text: null, error: null, pending: true })
    try {
      const result = await window.api.chatTranslation.translate({
        text: source,
        targetLanguage: language
      })
      if (request.current === id) {
        setTranslation({
          source,
          language,
          identity,
          text: result.text,
          error: null,
          pending: false
        })
      }
    } catch (error) {
      if (request.current === id) {
        setTranslation({
          source,
          language,
          identity,
          text: null,
          error: chatTranslationErrorText(
            error,
            t,
            t(
              'components.native-chat.translation.failed',
              'Translation failed. Check the translation service in Chat settings and try again.'
            )
          ),
          pending: false
        })
      }
    }
  }
  return {
    translation: current,
    translate,
    clear: () => {
      request.current++
      setTranslation(null)
    }
  }
}
