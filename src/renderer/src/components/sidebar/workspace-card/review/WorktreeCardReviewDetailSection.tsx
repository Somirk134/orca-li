import type { MouseEvent } from 'react'
import { GitPullRequest } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { WorktreeCardDetailSection } from '../details/WorktreeCardDetailSection'
import { DetailHeader } from '../metadata/WorktreeCardMetadataControls'
import type { WorktreeCardPrDisplay } from './worktree-card-pr-display'
import { WorktreeCardReferenceRow } from './WorktreeCardReferenceRow'
import { WorktreeCardReviewActions } from './WorktreeCardReviewActions'
import { getWorkspaceAttachmentSourceLabel } from './workspace-attachment-source-label'

export function WorktreeCardReviewDetailSection({
  review,
  reviewMenuOpen,
  onReviewMenuOpenChange,
  onOpenReviewInOrca,
  onUnlinkReview,
  closeHover,
  onOpenLink,
  onManageLinks
}: {
  review: WorktreeCardPrDisplay | null
  reviewMenuOpen: boolean
  onReviewMenuOpenChange: (open: boolean) => void
  onOpenReviewInOrca?: (event: MouseEvent) => void
  onUnlinkReview?: () => void
  closeHover: () => void
  onOpenLink: (url: string, event: MouseEvent) => void
  onManageLinks?: (event: MouseEvent) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!review || review.provider !== 'github') {
    return null
  }
  const source = getWorkspaceAttachmentSourceLabel({
    provider: review.provider,
    type: 'pr',
    number: review.number,
    url: review.url
  })
  return (
    <WorktreeCardDetailSection>
      <DetailHeader
        icon={<GitPullRequest className="size-3" />}
        label={`${t('workspace.links.reviews', 'Reviews')} · 1`}
        onAddReference={onManageLinks}
      />
      <div className="py-1.5">
        <WorktreeCardReferenceRow
          review={review}
          kind="pr"
          title={review.title}
          label={t('workspace.links.prReference', 'PR #{{number}}', { number: review.number })}
          provider="GitHub"
          source={source}
          url={review.url}
          onOpen={onOpenLink}
          actions={
            <WorktreeCardReviewActions
              label={t('auto.i18n.hostedReview.copy.f0a4b8c2d1', 'PR')}
              number={review.number}
              provider="GitHub"
              open={reviewMenuOpen}
              onOpenChange={onReviewMenuOpenChange}
              onOpenInOrca={
                review.url && review.provider === 'github' ? onOpenReviewInOrca : undefined
              }
              onUnlink={onUnlinkReview}
              closeHover={closeHover}
            />
          }
        />
      </div>
    </WorktreeCardDetailSection>
  )
}
