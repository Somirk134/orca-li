import type { NativeChatMessage } from '../../native-chat-types'
import { nativeChatNoticeBlock } from '../notices/native-chat-notice'
import { PULL_REQUEST_EVENT_PRESENTATION } from '../notices/native-chat-pull-request-event'

export type NativeChatActivityEdges = { top: boolean; bottom: boolean }

const NO_EDGES: NativeChatActivityEdges = { top: false, bottom: false }
const BOTH_EDGES: NativeChatActivityEdges = { top: true, bottom: true }

export function nativeChatActivityEdges(message: NativeChatMessage): NativeChatActivityEdges {
  const notice = message.role === 'system' ? nativeChatNoticeBlock(message.blocks) : undefined
  return message.automationSaved ||
    (message.from && (message.role === 'user' || message.agentStart)) ||
    notice?.botRequest ||
    notice?.presentation === PULL_REQUEST_EVENT_PRESENTATION
    ? BOTH_EDGES
    : NO_EDGES
}

export type NativeChatActivityJoin = 'above' | 'below' | 'both'

/** Which sides of each activity row touch another, so the two sit close: the nearest row that draws,
 *  past folded and hidden ones (`hidden`: what this surface folded away). `apart`: what the row draws
 *  above or below itself (a turn's bar or diff), which keeps that side apart. */
export function nativeChatActivityRowJoins(
  messages: readonly NativeChatMessage[],
  hidden: (index: number) => boolean,
  apart: (index: number) => { above?: boolean; below?: boolean } = () => ({})
): Map<number, NativeChatActivityJoin> {
  const marks = messages.map((_, index) => apart(index))
  // A row whose turn bar or diff draws counts even when it draws nothing else, so rows don't join across it.
  const drawn = messages.flatMap((_, index) =>
    marks[index]!.above || marks[index]!.below || !hidden(index) ? [index] : []
  )
  const edges = drawn.map((index) => {
    const own = nativeChatActivityEdges(messages[index]!)
    return { top: own.top && !marks[index]!.above, bottom: own.bottom && !marks[index]!.below }
  })
  const joins = new Map<number, NativeChatActivityJoin>()
  drawn.forEach((index, at) => {
    const above = edges[at]!.top && edges[at - 1]?.bottom === true
    const below = edges[at]!.bottom && edges[at + 1]?.top === true
    if (above || below) {
      joins.set(index, above && below ? 'both' : above ? 'above' : 'below')
    }
  })
  return joins
}
