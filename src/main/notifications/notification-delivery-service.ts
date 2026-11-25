// Set tray attention before desktop notification gates.
import type { BrowserWindow } from 'electron'
import type {
  NotificationDispatchRequest,
  NotificationDispatchResult,
  NotificationSettings
} from '../../shared/notifications/notification-settings-types'
import {
  buildNotificationOptions,
  notificationNeedsSlackReplyCheck
} from '../ipc/notifications/notification-options'
import { translateMain } from '../i18n/main-i18n'
import { reserveNotificationCooldown } from '../../shared/notifications/notification-burst-cooldown'
import { isNotificationSourceEnabled } from '../../shared/notifications/notification-source-gate'
import { notificationDeliveryId } from '../../shared/notifications/notification-delivery-id'

type NativeNotificationReservation = {
  isCurrent: () => boolean
  release: () => void
}

export type NotificationDeliveryDependencies = {
  readNotificationSettings: () => NotificationSettings
  findActiveWindow: () => BrowserWindow | null
  isWindowVisible: (window: BrowserWindow | null) => boolean
  setTrayAttention: (attention: boolean) => void
  isNotificationSupported: () => boolean
  readAuthorizationStatus: () => Promise<
    'authorized' | 'denied' | 'not-determined' | 'unknown' | null
  >
  recordDeliveryOutcome: (outcome: 'delivered' | 'failed') => void
  deliverNative: (
    request: NotificationDispatchRequest,
    options: ReturnType<typeof buildNotificationOptions>,
    settings: NotificationSettings
  ) => NotificationDispatchResult | Promise<NotificationDispatchResult>
  platform: NodeJS.Platform
  now: () => number
  reserveNative?: (
    request: NotificationDispatchRequest
  ) => NativeNotificationReservation | undefined
  wasRead?: (request: NotificationDispatchRequest) => boolean
  /** Called for each actual desktop banner. */
  recordAnnounced?: (request: NotificationDispatchRequest) => void
  /** Whether the chat behind a structured notification answers a Slack thread. */
  repliesInSlack?: (sessionId: string) => boolean
}

export type NotificationDeliveryService = {
  dispatch: (
    request: NotificationDispatchRequest
  ) => NotificationDispatchResult | Promise<NotificationDispatchResult>
}

export function createNotificationDeliveryService(
  deps: NotificationDeliveryDependencies
): NotificationDeliveryService {
  const recentDesktopNotifications = new Map<string, number>()

  // Keyed news is announced once by its producer, so only its own repeat may collapse it.
  const dedupeKeyFor = (request: NotificationDispatchRequest): string =>
    JSON.stringify([
      request.executionHost,
      request.attentionKey ?? request.worktreeId ?? request.worktreeLabel ?? 'global'
    ])

  const deliverNativeAndRecord = (
    request: NotificationDispatchRequest,
    options: ReturnType<typeof buildNotificationOptions>,
    settings: NotificationSettings,
    reservation?: NativeNotificationReservation
  ): NotificationDispatchResult | Promise<NotificationDispatchResult> => {
    const recordIfDelivered = (result: NotificationDispatchResult): NotificationDispatchResult => {
      if (result.delivered && reservation?.isCurrent() === false) {
        return { delivered: false, reason: 'already-read' }
      }
      if (result.delivered) {
        deps.recordAnnounced?.(request)
      }
      return result
    }
    const result = deps.deliverNative(request, options, settings)
    return result instanceof Promise ? result.then(recordIfDelivered) : recordIfDelivered(result)
  }

  return {
    dispatch: (request) => {
      if (request.executionHost && request.notificationId) {
        request = {
          ...request,
          notificationId: notificationDeliveryId(request.notificationId, request.executionHost)
        }
      }
      if (deps.wasRead?.(request)) {
        return { delivered: false, reason: 'already-read' }
      }
      // Desktop gates must not suppress tray attention.
      if (request.source === 'agent-task-complete' || request.source === 'terminal-bell') {
        if (!deps.isWindowVisible(deps.findActiveWindow())) {
          deps.setTrayAttention(true)
        }
      }

      const settings = deps.readNotificationSettings()
      const hostMuted =
        request.notificationSourceId !== undefined &&
        settings.mutedNotificationSourceIds.includes(request.notificationSourceId)
      const desktopAllowed = isNotificationSourceEnabled(
        settings,
        request.source,
        request.agentState
      )

      let notificationOptions: ReturnType<typeof buildNotificationOptions> | undefined
      const readNotificationOptions = (): ReturnType<typeof buildNotificationOptions> => {
        if (!notificationOptions) {
          const sessionId = request.structuredOrigin?.sessionId
          notificationOptions = buildNotificationOptions(
            sessionId &&
              notificationNeedsSlackReplyCheck(request) &&
              deps.repliesInSlack?.(sessionId)
              ? { ...request, agentRepliesInSlack: true }
              : request,
            translateMain
          )
        }
        return notificationOptions
      }

      if (!desktopAllowed || hostMuted) {
        return {
          delivered: false,
          reason: !settings.enabled ? 'disabled' : hostMuted ? 'host-muted' : 'source-disabled'
        }
      }

      const browserWindow = deps.findActiveWindow()
      if (
        settings.suppressWhenFocused &&
        request.isActiveWorktree &&
        browserWindow &&
        browserWindow.isFocused()
      ) {
        return { delivered: false, reason: 'suppressed-focus' }
      }

      // Explicit Settings tests bypass burst deduplication.
      if (request.source !== 'test') {
        // Collapse unkeyed worktree events across sources; attention keys isolate their own repeats.
        if (
          !reserveNotificationCooldown(
            recentDesktopNotifications,
            dedupeKeyFor(request),
            deps.now()
          )
        ) {
          return { delivered: false, reason: 'cooldown' }
        }
      }

      if (!deps.isNotificationSupported()) {
        return { delivered: false, reason: 'not-supported' }
      }

      const reservation = deps.reserveNative?.(request)
      const deliverNative = () =>
        deliverNativeAndRecord(request, readNotificationOptions(), settings, reservation)
      try {
        // macOS swallows denied/undecided notifications; allow the renderer fallback instead.
        const result =
          deps.platform !== 'darwin'
            ? deliverNative()
            : deps.readAuthorizationStatus().then((authorization) => {
                if (deps.wasRead?.(request) || reservation?.isCurrent() === false) {
                  return { delivered: false, reason: 'already-read' } as const
                }
                if (authorization === 'denied' || authorization === 'not-determined') {
                  deps.recordDeliveryOutcome('failed')
                  return { delivered: false, reason: 'blocked-by-system' } as const
                }
                return deliverNative()
              })
        if (result instanceof Promise) {
          return result.finally(() => reservation?.release())
        }
        reservation?.release()
        return result
      } catch (error) {
        reservation?.release()
        throw error
      }
    }
  }
}
