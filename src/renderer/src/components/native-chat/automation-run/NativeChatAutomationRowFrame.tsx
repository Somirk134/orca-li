import type { ReactNode, Ref } from 'react'
import { Clock } from 'lucide-react'
import { NativeChatEventRow } from '../messages/events/NativeChatEventRow'
import {
  NATIVE_CHAT_INLINE_NAME,
  NATIVE_CHAT_ROW_SHARE
} from '../messages/events/native-chat-inline-chip'

/** An opened row's section heading, and its muted lines. */
export const ROW_NOTE = 'text-xs text-muted-foreground'

/** Every automation row in a chat, as a status row: its trigger's mark, "<lead> · <name> · <status>"
 *  (or "<lead> <name>" for a verb such as Couldn't start), then its details when opened. */
export function NativeChatAutomationRowFrame({
  lead,
  name,
  status,
  leadIsVerb = false,
  failed = false,
  timestamp,
  open,
  onToggle,
  action,
  toggleRef,
  clampDetails,
  children
}: {
  lead: string
  name: string
  status?: string | null
  leadIsVerb?: boolean
  /** A red ✕ on the mark: it couldn't start or finish. */
  failed?: boolean
  timestamp: number | null
  open: boolean
  onToggle: () => void
  /** Right after the words, such as Send again. */
  action?: ReactNode
  toggleRef?: Ref<HTMLButtonElement>
  clampDetails?: boolean
  children: ReactNode
}): React.JSX.Element {
  const after = status ? [status] : []
  const label = leadIsVerb
    ? [`${lead} ${name}`, ...after].join(' · ')
    : [lead, name, ...after].join(' · ')
  return (
    <NativeChatEventRow
      icon={<Clock className="size-3.5" />}
      badge={failed ? 'failed' : null}
      label={label}
      action={action}
      timestamp={timestamp}
      open={open}
      onOpenChange={onToggle}
      buttonRef={toggleRef}
      clampDetails={clampDetails}
      details={children}
    >
      <span className="flex min-w-0 items-center">
        <span className="shrink-0 whitespace-pre">
          {lead}
          {leadIsVerb ? ' ' : ' · '}
        </span>
        <span className={NATIVE_CHAT_INLINE_NAME} title={name}>
          {name}
        </span>
        {status ? (
          <span className={`${NATIVE_CHAT_ROW_SHARE} whitespace-pre`}>{` · ${status}`}</span>
        ) : null}
      </span>
    </NativeChatEventRow>
  )
}
