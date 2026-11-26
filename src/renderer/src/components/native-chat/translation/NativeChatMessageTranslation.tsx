import { useId, useState } from 'react'
import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { NativeChatMarkdown } from '../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../markdown/code/NativeChatCodeBlock'
import { useNativeChatTranslation } from './use-native-chat-translation'

export function NativeChatMessageTranslation({
  text,
  children
}: {
  text: string
  children?: (text: string) => React.ReactNode
}): React.JSX.Element | null {
  const t = useTranslate()
  const enabled = useAppStore((state) => state.settings?.nativeChatTranslationEnabled === true)
  const language = useAppStore(
    (state) => state.settings?.nativeChatTranslationTargetLanguage ?? 'zh'
  )
  const { translation, translate } = useNativeChatTranslation(text, language)
  const [shown, setShown] = useState(false)
  const contentId = useId()
  if (!enabled || !text.trim()) {
    return <>{children?.(text)}</>
  }
  return (
    <>
      {children?.(shown && translation?.text ? translation.text : text)}
      <div data-native-chat-find-skip className="mt-1 space-y-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={translation?.pending}
          aria-expanded={Boolean(shown && translation?.text)}
          aria-controls={children ? undefined : contentId}
          onClick={() => {
            if (translation?.text) {
              setShown(!shown)
            } else {
              setShown(true)
              void translate()
            }
          }}
        >
          {translation?.pending ? (
            <LoadingSpinner className="size-3.5" />
          ) : (
            <Languages className="size-3.5" aria-hidden />
          )}
          {translation?.pending
            ? t('components.native-chat.translation.translating', 'Translating…')
            : shown && translation?.text
              ? t('components.native-chat.translation.showOriginal', 'Show original')
              : translation?.text
                ? t('components.native-chat.translation.showTranslation', 'Show translation')
                : language === 'zh'
                  ? t('components.native-chat.translation.toChinese', 'Translate to Chinese')
                  : t('components.native-chat.translation.toEnglish', 'Translate to English')}
        </Button>
        {translation?.error ? (
          <p role="alert" className="text-xs text-chat-warning">
            {translation.error}
          </p>
        ) : null}
        {!children && shown && translation?.text ? (
          <div
            id={contentId}
            className="rounded-md border border-border bg-card p-3 text-foreground"
            data-native-chat-translated-content
          >
            <p className="mb-2 text-xs text-muted-foreground">
              {t('components.native-chat.translation.translatedText', 'Translation')}
            </p>
            <NativeChatMarkdown
              rowKey="message-translation"
              content={translation.text}
              variant="document"
              className="text-sm"
              renderCodeBlock={NativeChatCodeBlock}
            />
          </div>
        ) : null}
      </div>
    </>
  )
}
