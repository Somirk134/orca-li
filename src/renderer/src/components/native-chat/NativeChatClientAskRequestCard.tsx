import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeTargetHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { onPeerMailReturned } from '@/lib/peer-mail-returned-window-event'
import { useOwnInstallation } from './use-own-installation'
import { useNativeChatVisualOwner } from './media/visuals/native-chat-visual-owner'
import { foldClientAskMail } from './client-ask-folded-mail'
import { NativeChatEventRow } from './messages/events/NativeChatEventRow'
import {
  NATIVE_CHAT_INLINE_NAME,
  NATIVE_CHAT_ROW_SHARE
} from './messages/events/native-chat-inline-chip'
import type {
  ClientAskCard,
  ClientAskCardReading
} from '../../../../shared/orchestration/mailbox/client-ask-card'

const NOT_READ: ClientAskCardReading = { outcome: null, answer: null, mailIds: [] }

/** Read from the chat's host as returned peer mail arrives. */
function useClientAskReading(messageId: string | undefined): ClientAskCardReading {
  const target = useNativeChatVisualOwner()?.target ?? null
  const [reading, setReading] = useState<ClientAskCardReading>(NOT_READ)
  const settled = reading.outcome !== null
  useEffect(() => {
    if (!target || !messageId || settled) {
      return
    }
    let live = true
    const read = () =>
      void callRuntimeRpc<ClientAskCardReading>(target, 'orchestration.clientAskOutcome', {
        messageId
      })
        .then((result) => {
          foldClientAskMail(result.mailIds ?? [])
          if (live) {
            setReading(result)
          }
        })
        .catch(() => {})
    read()
    const hostId = getRuntimeTargetHostId(target)
    const stop = onPeerMailReturned(read, hostId)
    return () => {
      live = false
      stop()
    }
  }, [target, messageId, settled])
  return reading
}

export function NativeChatClientAskRequestCard({
  card,
  client,
  cardId,
  timestamp
}: {
  card: ClientAskCard
  client: NonNullable<ClientAskCard['client']>
  cardId: string
  timestamp: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const reading = useClientAskReading(card.messageId)
  const here = useOwnInstallation() === client.installationId
  const computer = here
    ? t('components.native-chat.clientAsk.thisComputer', 'This computer')
    : client.computer.trim() ||
      t('components.native-chat.clientAsk.pairedComputer', 'Paired computer')
  const sent = Boolean(card.messageId)
  const heading = !sent
    ? t('components.native-chat.clientAsk.notSentTo', 'Not sent to')
    : card.purpose === 'question'
      ? t('components.native-chat.clientAsk.asked', 'Asked')
      : t('components.native-chat.clientAsk.handedTo', 'Handed to')
  const state = !sent
    ? t('components.native-chat.clientAsk.notConnected', 'Wasn’t connected')
    : reading.outcome === 'dropped'
      ? // A notice that it went unanswered shows as its details instead.
        reading.answer
        ? null
        : t('components.native-chat.clientAsk.declined', 'Declined')
      : reading.outcome === null
        ? here
          ? null
          : t(
              'components.native-chat.clientAsk.waitingOn',
              'Waiting for approval on {{computer}}',
              // The name with its fallback, so a nameless computer never reads "on ".
              { computer }
            )
        : null
  return (
    <NativeChatEventRow
      icon={<Send aria-hidden className="size-3.5" />}
      badge={!sent || reading.outcome === 'dropped' ? 'failed' : reading.outcome ? null : 'running'}
      label={[`${heading} ${card.toBotName}`, card.subject, state].filter(Boolean).join(' · ')}
      timestamp={timestamp}
      disclosureKey={cardId ? `bot-request:${cardId}` : undefined}
      details={
        reading.answer ? (
          <p className="whitespace-pre-wrap">{reading.answer}</p>
        ) : card.subject ? (
          <p className="text-chat-foreground-faint">{card.subject}</p>
        ) : null
      }
    >
      <span className="shrink-0">{heading}</span>
      <span className={NATIVE_CHAT_INLINE_NAME} title={card.toBotName}>
        {card.toBotName}
      </span>
      <span className="shrink-0 text-chat-foreground-faint">· {computer}</span>
      {card.subject ? (
        <span className={NATIVE_CHAT_ROW_SHARE} title={card.subject}>
          · {card.subject}
        </span>
      ) : null}
      {state ? <span className="shrink-0 text-chat-foreground-faint">· {state}</span> : null}
    </NativeChatEventRow>
  )
}
