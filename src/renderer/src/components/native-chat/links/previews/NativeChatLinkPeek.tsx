import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { NativeChatGitHubPeekBody, resolveGitHubPeekLink } from './NativeChatGitHubLinkPeek'
import { NativeChatWebPeekBody } from './NativeChatWebLinkPeek'
import { NativeChatLinkPeekContext } from './native-chat-link-peek-context'
import { previewableWebUrl } from './native-chat-web-link-preview'
import { CARD_OFFSET, sideWithRoom, WINDOW_MARGIN, type PeekSide } from './link-peek-side'
import { parseGitHubIssueOrPRLink } from '../../../../../../shared/github/repositories/links'

/** Preview a link on request, using its repo's GitHub host or the web page's metadata. */
export function NativeChatLinkPeek({
  href,
  githubFallback,
  githubFailedFallback,
  overPopover = false,
  side = 'top',
  children
}: {
  href: string | undefined
  /** Where the card opens; it flips when there is no room. 'left' means beside the link: left, else
   *  right, else below, whichever has room. */
  side?: 'top' | 'bottom' | 'left'
  /** What a GitHub card shows until its details arrive, and if they never do, in place of the web
   *  page preview or the failure line: for a caller that already knows the item. */
  githubFallback?: ReactNode
  /** What a GitHub card shows above its failure line if the lookup fails, instead of `githubFallback`:
   *  only what stays true, so a failed card never passes off a known state as current. */
  githubFailedFallback?: ReactNode
  /** The link sits in a popover: its card opens above it rather than under it. */
  overPopover?: boolean
  children: ReactNode
}): ReactNode {
  const { githubRepo, githubRoutingAuthorityKey, webPreviews } =
    useContext(NativeChatLinkPeekContext)
  const body = useMemo(() => {
    const webUrl = webPreviews ? previewableWebUrl(href) : null
    const webBody = webUrl ? (
      <NativeChatWebPeekBody
        key={webUrl}
        url={webUrl}
        runtimeEnvironmentId={webPreviews?.runtimeEnvironmentId ?? null}
      />
    ) : null
    const github = href ? resolveGitHubPeekLink(githubRepo, href) : null
    if (githubRepo && github) {
      return (
        <NativeChatGitHubPeekBody
          key={`repo:${githubRepo.repo.id}:${href}`}
          source={{ kind: 'repo', repo: githubRepo.repo }}
          link={github.link}
          otherRepoFallback={githubFallback ?? (github.ownRepo ? undefined : webBody)}
          failedFallback={githubFailedFallback}
        />
      )
    }
    // No chat repo on the link's host, as in a folder workspace: another repo on the chat's host
    // can still answer with its GitHub sign-in. A web page fetch can't read private repos.
    const routed = href && githubRoutingAuthorityKey ? parseGitHubIssueOrPRLink(href) : null
    if (routed && githubRoutingAuthorityKey) {
      return (
        <NativeChatGitHubPeekBody
          key={`routed:${githubRoutingAuthorityKey}:${href}`}
          source={{ kind: 'routed', authorityKey: githubRoutingAuthorityKey }}
          link={routed}
          otherRepoFallback={githubFallback ?? webBody}
          failedFallback={githubFailedFallback}
        />
      )
    }
    return webBody
  }, [
    githubFailedFallback,
    githubFallback,
    githubRepo,
    githubRoutingAuthorityKey,
    href,
    webPreviews
  ])
  if (!body) {
    return children
  }
  return (
    <LinkPeekCard body={body} side={side} overPopover={overPopover}>
      {children}
    </LinkPeekCard>
  )
}

function LinkPeekCard({
  body,
  side,
  overPopover,
  children
}: {
  body: ReactNode
  side: 'top' | 'bottom' | 'left'
  overPopover: boolean
  children: ReactNode
}): ReactNode {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [placed, setPlaced] = useState<PeekSide>(side)
  const trigger = useRef<HTMLSpanElement>(null)
  const previewLabel = t('components.native-chat.webPeek.open', 'Preview link')
  // A window resized under an open card can leave the side it opened on without room.
  useEffect(() => {
    if (!open || side !== 'left') {
      return
    }
    let frame = 0
    const place = () => {
      cancelAnimationFrame(frame)
      // After the popover holding the link has moved with the window.
      frame = requestAnimationFrame(() => setPlaced(sideWithRoom(side, trigger.current)))
    }
    window.addEventListener('resize', place)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', place)
    }
  }, [open, side])
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setPlaced(sideWithRoom(side, trigger.current))
        }
        setOpen(next)
      }}
    >
      <PopoverAnchor asChild>
        <span ref={trigger}>
          {children}
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  variant="chat-tool"
                  size="inlineText"
                  className="ml-0.5 align-middle"
                  aria-label={previewLabel}
                >
                  <Eye className="size-3.5" aria-hidden />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {previewLabel}
            </TooltipContent>
          </Tooltip>
        </span>
      </PopoverAnchor>
      <PopoverContent
        aria-label={previewLabel}
        side={placed}
        align="start"
        sideOffset={CARD_OFFSET}
        collisionPadding={WINDOW_MARGIN}
        className={cn(
          'flex max-h-(--radix-popover-content-available-height) w-96 max-w-[calc(100vw-1rem)] flex-col',
          overPopover && 'z-[70]'
        )}
      >
        <div className="scrollbar-sleek min-h-0 overflow-y-auto p-4">{body}</div>
      </PopoverContent>
    </Popover>
  )
}
