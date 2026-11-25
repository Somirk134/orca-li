import { decodeSessionTabsDeltaEvents } from './runtime-environment-session-tabs-delta-decoding'

export function decodeRuntimeEnvironmentSubscriptionEvents(
  method: string,
  onEvent: Parameters<typeof decodeSessionTabsDeltaEvents>[1],
  _isCurrent: () => boolean
): typeof onEvent {
  return decodeSessionTabsDeltaEvents(method, onEvent)
}
