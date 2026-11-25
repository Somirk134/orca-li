import { FilenameFirstPath } from '@/components/file-actions/file-path-cursor-tooltip'
import { FileTypeIcon, FolderIcon } from '@/components/icons/FileTypeIcon'
import { isFolderPath } from '../../../../shared/quick-open/quick-open-folder-paths'
import { cn } from '@/lib/class-names'
import type { NativeChatAgentMention } from './composer/native-chat-composer-types'

export function NativeChatMentionOption({
  value,
  member
}: {
  value: string
  member: NativeChatAgentMention | undefined
}): React.JSX.Element {
  if (member) {
    return (
      <>
        {member.icon}
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
          <span
            className={cn('min-w-0 truncate', (member.noteIcon || member.note) && 'max-w-[60%]')}
          >
            {member.name}
          </span>
          {member.noteIcon ? (
            <span className="flex shrink-0 self-center">{member.noteIcon}</span>
          ) : null}
          {member.note ? (
            <span
              title={member.note}
              className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
            >
              {member.note}
            </span>
          ) : null}
        </span>
      </>
    )
  }
  const iconClass = 'mt-0.5 size-3.5 shrink-0 text-muted-foreground'
  return (
    <>
      {isFolderPath(value) ? (
        <FolderIcon folderPath={value.slice(0, -1)} open={false} className={iconClass} />
      ) : (
        <FileTypeIcon filePath={value} className={iconClass} />
      )}
      <FilenameFirstPath path={value} />
    </>
  )
}
