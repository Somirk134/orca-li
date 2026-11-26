import { useLatestHandler } from '@/lib/use-latest-handler'
import type { NativeChatReviewedPtySend } from './use-native-chat-pty-composer-send'
import { useMemo } from 'react'
import { readNativeChatComposerDraft } from '../../drafts/native-chat-composer-draft-store'
import { serializeNativeChatAgentReferences } from '../pickers/native-chat-agent-reference-send'
import { nativeChatImagesHoldSend } from '../../attachments/chips/native-chat-image-reattach'
import { admitNativeChatPastedText } from '../../paste/native-chat-composer-pasted-text-references'
import type { NativeChatComposerImageAttachment } from '../../attachments/chips/native-chat-image-attachment'
import type { NativeChatStructuredComposerTransport } from './native-chat-structured-composer-transport'
import type { NativeChatStructuredComposerSend } from './use-native-chat-structured-composer-send'

export type NativeChatTranslationReview = {
  text: string
  draft: ReturnType<typeof readNativeChatComposerDraft>
  images: string
  presentationKey: string
  isCurrent: () => boolean
}

export function useNativeChatTranslationReview({
  draft,
  draftScopeKey,
  imageAttachments,
  disabled,
  presentationKey,
  structuredTransport,
  sendStructured,
  sendReviewedPty
}: {
  draft: string
  draftScopeKey: string
  imageAttachments: readonly NativeChatComposerImageAttachment[]
  disabled: boolean
  presentationKey: string
  structuredTransport?: NativeChatStructuredComposerTransport
  sendStructured: NativeChatStructuredComposerSend
  sendReviewedPty: NativeChatReviewedPtySend
}) {
  const savedDraft = readNativeChatComposerDraft(draftScopeKey)
  const images = JSON.stringify(imageAttachments)
  const capturePresentation = structuredTransport?.capturePresentation
  const readPresentation = useLatestHandler(() => ({
    presentationKey,
    savedDraft,
    images,
    disabled
  }))
  const translationReview = useMemo<NativeChatTranslationReview>(
    () => ({
      text: serializeNativeChatAgentReferences(
        draft,
        savedDraft.document,
        savedDraft.pastedTextFiles
      ),
      draft: savedDraft,
      images,
      presentationKey,
      isCurrent:
        capturePresentation?.() ??
        (() => {
          const current = readPresentation()
          return (
            !current.disabled &&
            current.presentationKey === presentationKey &&
            current.savedDraft === savedDraft &&
            current.images === images
          )
        })
    }),
    [draft, savedDraft, images, presentationKey, capturePresentation, readPresentation]
  )
  const sendReviewed = async (
    review: NativeChatTranslationReview,
    translatedText: string
  ): Promise<boolean> => {
    if (
      disabled ||
      draft.trimStart().startsWith('/') ||
      translatedText.trimStart().startsWith('/') ||
      !translatedText.trim() ||
      review.draft !== readNativeChatComposerDraft(draftScopeKey) ||
      review.images !== images ||
      review.presentationKey !== presentationKey ||
      !review.isCurrent() ||
      review.text !== translationReview.text ||
      nativeChatImagesHoldSend(imageAttachments) ||
      !admitNativeChatPastedText(draftScopeKey, draft, structuredTransport?.onError ?? (() => {}))
    ) {
      return false
    }
    if (!structuredTransport) {
      return sendReviewedPty(
        { originalText: review.text, submittedText: translatedText },
        review.isCurrent
      )
    }
    return sendStructured(translatedText, imageAttachments, {
      translation: { originalText: review.text, submittedText: translatedText }
    })
  }
  return { translationReview, sendReviewed }
}
