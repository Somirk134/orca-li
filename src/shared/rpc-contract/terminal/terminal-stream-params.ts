import { z } from 'zod'
import { requiredString } from '../rpc-param-primitives'
import { TerminalViewport } from './terminal-unary-params'

export const TerminalHandle = z.object({ terminal: requiredString('Missing terminal handle') })

export const TerminalSubscribe = TerminalHandle.extend({
  client: z
    .object({
      id: requiredString('Missing client ID'),
      type: z.literal('desktop').default('desktop')
    })
    .optional(),
  viewport: TerminalViewport.optional(),
  capabilities: z
    .object({
      terminalBinaryStream: z.literal(1).optional(),
      desktopViewportClaims: z.literal(1).optional(),
      writeUnavailable: z.literal(1).optional(),
      // Ask for credited output; the host echoes `outputAck: true` and a `streamToken` in `subscribed`.
      outputAck: z.literal(1).optional()
    })
    .optional(),
  /** Continue an ended stream: `units` is the Output text, in UTF-16 code units, the client applied from that
   * stream id after its snapshot (or its `resumed` reply), read once it stops applying that stream. The host
   * answers `resumed: true` and sends only what was missed, or a snapshot as usual. Each token resumes at
   * most once; older hosts strip this and snapshot. */
  resume: z
    .object({
      streamToken: requiredString('Missing stream token'),
      units: z.number().int().nonnegative()
    })
    .optional(),
  /** Budget the JSON frame: escaping can expand a snapshot beyond its bridge limit. */
  snapshotByteBudget: z.number().int().positive().optional()
})

/** Credit for Output text the client has parsed, in UTF-16 code units since its previous ack. */
export const TerminalAckOutput = z.object({
  streamToken: requiredString('Missing stream token'),
  units: z.number().int().positive()
})

export const TerminalMultiplex = z.object({})
