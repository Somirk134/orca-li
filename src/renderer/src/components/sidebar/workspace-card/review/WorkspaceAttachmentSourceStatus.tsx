import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'

export function WorkspaceAttachmentSourceStatus({
  error
}: {
  error: string | null
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div role="status" aria-live="polite" className="min-w-0 text-xs text-muted-foreground">
      {error ?? t('workspace.links.inlineSearchHint', 'Select a result to attach it.')}
    </div>
  )
}
