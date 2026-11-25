import { z } from 'zod'
import {
  TERMINAL_VIEWPORT_MAX_COLS,
  TERMINAL_VIEWPORT_MAX_ROWS,
  TERMINAL_VIEWPORT_MIN_COLS,
  TERMINAL_VIEWPORT_MIN_ROWS
} from '../../terminal/viewport/terminal-viewport'
import { requiredString } from '../rpc-param-primitives'

export const TerminalHandle = z.object({ terminal: requiredString('Missing terminal handle') })

export const TerminalSetDisplayMode = TerminalHandle.extend({
  // 'auto' follows a subscribed viewer's viewport; 'desktop' preserves desktop dimensions.
  mode: z.enum(['auto', 'desktop']),
  // Identify the viewer changing display mode.
  client: z
    .object({
      id: requiredString('Missing client ID'),
      type: z.literal('desktop').default('desktop').optional()
    })
    .optional(),
  // Carry the measured viewport when enabling automatic sizing.
  viewport: z
    .object({
      cols: z.number().int().positive(),
      rows: z.number().int().positive()
    })
    .optional()
})

export const TerminalUnsubscribe = z.object({
  subscriptionId: requiredString('Missing subscription ID'),
  // Rebuild cleanup keys for older bare subscription IDs.
  client: z
    .object({
      id: requiredString('Missing client ID')
    })
    .optional(),
  // Address the exact subscribe frame so stale unsubscribe cannot end a replacement stream.
  requestId: z.string().min(1).optional()
})

// Update in place to preserve the active terminal stream.
export const TerminalUpdateViewport = TerminalHandle.extend({
  client: z.object({
    id: requiredString('Missing client ID'),
    type: z.literal('desktop').default('desktop').optional()
  }),
  viewport: z.object({
    cols: z.number().int().min(TERMINAL_VIEWPORT_MIN_COLS).max(TERMINAL_VIEWPORT_MAX_COLS),
    rows: z.number().int().min(TERMINAL_VIEWPORT_MIN_ROWS).max(TERMINAL_VIEWPORT_MAX_ROWS)
  }),
  claim: z.boolean().optional()
})
