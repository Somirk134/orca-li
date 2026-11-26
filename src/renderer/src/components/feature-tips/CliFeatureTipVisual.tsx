import type { JSX } from 'react'
import { useTranslate } from '@/i18n/use-translate'

const CLI_AGENT_COMMANDS = [
  'orca worktree create --name auth-pr-1',
  'orca worktree create --name auth-pr-2',
  'orca orchestration dispatch --task pr1 --to w1',
  'orca orchestration dispatch --task pr2 --to w2'
]

export function CliFeatureTipVisual(): JSX.Element {
  const t = useTranslate()

  return (
    <div
      className="relative flex h-full flex-col justify-center overflow-hidden bg-muted/60 px-6 py-7"
      aria-hidden="true"
    >
      <div className="relative rounded-lg border border-border/70 bg-card/95 shadow-xs">
        <div className="flex items-center gap-2 border-b border-border/70 px-3 py-2">
          <span className="size-2 rounded-full bg-muted-foreground/35" />
          <span className="size-2 rounded-full bg-muted-foreground/25" />
          <span className="size-2 rounded-full bg-muted-foreground/20" />
        </div>
        <div className="space-y-1.5 px-3 py-3 font-mono text-2xs leading-snug text-foreground">
          <div className="truncate text-muted-foreground">
            <span className="mr-1.5 text-foreground">●</span>
            {t(
              'auto.components.feature.tips.CliFeatureTipVisual.22e62f3bab',
              'Claude Code session started'
            )}
          </div>
          {CLI_AGENT_COMMANDS.map((command) => (
            <div key={command} className="break-words">
              <span className="text-foreground">
                {t('auto.components.feature.tips.CliFeatureTipVisual.badb4fc342', '>')}
              </span>
              <span>{command}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
