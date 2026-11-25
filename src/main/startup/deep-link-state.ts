import { skillShareIdFromArguments } from '../../shared/skills/sharing/skill-share-link'
import { PendingDeepLinkState } from './open-routing/skill-share-deep-link-state'

export type DeepLink = { kind: 'skill-share'; shareId: string }

function deepLinkOf(value: string): DeepLink | null {
  const shareId = skillShareIdFromArguments([value])
  return shareId ? { kind: 'skill-share', shareId } : null
}

export class DeepLinkState {
  private readonly skillShares: PendingDeepLinkState

  constructor(now?: () => number) {
    this.skillShares = new PendingDeepLinkState(([shareId]) => shareId ?? null, now)
  }

  accepts(url: string): boolean {
    return deepLinkOf(url) !== null
  }

  capture(argv: readonly string[], publish?: (link: DeepLink) => void): boolean {
    const links = argv.flatMap((value) => deepLinkOf(value) ?? [])
    for (const link of links) {
      this.skillShares.capture([link.shareId], () => publish?.(link))
    }
    return links.length > 0
  }

  consumeSkillShare(): string | null {
    return this.skillShares.consume()
  }

  drainArguments(): string[] {
    const shareId = this.consumeSkillShare()
    return shareId ? [`orca://skills/share/${shareId}`] : []
  }
}
