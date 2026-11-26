import { useState } from 'react'
import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatMarkdown } from '../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../markdown/code/NativeChatCodeBlock'
import { useNativeChatTranslation } from './use-native-chat-translation'

export function NativeChatComposerTranslation({
  text,
  review,
  disabled,
  onSend
}: {
  text: string
  review: unknown
  disabled: boolean
  onSend: (originalText: string, translatedText: string) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const { translation, translate, clear } = useNativeChatTranslation(text, 'en', review)
  const [sending, setSending] = useState(false)
  const [sendFailed, setSendFailed] = useState(false)
  const [showOriginal, setShowOriginal] = useState(false)
  const busy = translation?.pending === true || sending
  const send = async (): Promise<void> => {
    if (!translation?.text || sending || disabled) {
      return
    }
    setSending(true)
    setSendFailed(false)
    const translatedText = translation.text
    await Promise.resolve()
      .then(() => onSend(text, translatedText))
      .then((accepted) => {
        if (accepted) {
          clear()
        } else {
          setSendFailed(true)
        }
      })
      .catch(() => setSendFailed(true))
      .finally(() => setSending(false))
  }
  return (
    <div
      className="mb-2 space-y-2 text-sm text-chat-foreground"
      data-native-chat-translation-review
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={disabled || busy || text.trim() === ''}
          onClick={() => {
            setShowOriginal(false)
            setSendFailed(false)
            void translate()
          }}
        >
          {translation?.pending ? (
            <LoadingSpinner className="size-3.5" />
          ) : (
            <Languages className="size-3.5" aria-hidden />
          )}
          {translation?.pending
            ? t('components.native-chat.translation.translating', 'Translating…')
            : t('components.native-chat.translation.reviewEnglish', 'Translate and review English')}
        </Button>
        <span className="text-xs text-chat-foreground-faint">
          {t(
            'components.native-chat.translation.explicitNotice',
            'Only this message is sent to your translation service.'
          )}
        </span>
      </div>
      {translation?.error ? (
        <p role="alert" className="text-xs text-chat-warning">
          {translation.error}
        </p>
      ) : null}
      {translation?.text ? (
        <div className="rounded-md border border-border bg-card text-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
            <span className="text-xs font-medium">
              {showOriginal
                ? t('components.native-chat.translation.original', 'Original')
                : t('components.native-chat.translation.submittedPreview', 'English to send')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setShowOriginal(!showOriginal)}
            >
              {showOriginal
                ? t('components.native-chat.translation.showTranslation', 'Show translation')
                : t('components.native-chat.translation.showOriginal', 'Show original')}
            </Button>
          </div>
          <div className="scrollbar-sleek max-h-64 overflow-auto p-3">
            <NativeChatMarkdown
              rowKey="translation-review"
              content={showOriginal ? text : translation.text}
              variant="document"
              className="text-sm"
              renderCodeBlock={NativeChatCodeBlock}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-border px-3 py-2">
            <Button type="button" variant="ghost" size="sm" disabled={sending} onClick={clear}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="button" size="sm" disabled={disabled || busy} onClick={() => void send()}>
              {sending ? <LoadingSpinner className="size-3.5" /> : null}
              {t('components.native-chat.translation.sendTranslation', 'Send translation')}
            </Button>
          </div>
          {sendFailed ? (
            <p role="alert" className="px-3 pb-2 text-xs text-destructive">
              {t(
                'components.native-chat.translation.sendFailed',
                'Translation was not sent. Review the current draft and try again.'
              )}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
