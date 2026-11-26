import { z } from 'zod'

export const NetworkMonitorConfigureParams = z
  .object({
    enabled: z.boolean(),
    rules: z
      .array(
        z
          .object({
            domain: z.string().min(1).max(253),
            includeSubdomains: z.boolean()
          })
          .strict()
      )
      .max(200),
    expectedRevision: z.string().min(1).max(64)
  })
  .strict()

export const NetworkMonitorListActivityParams = z
  .object({
    limit: z.number().int().min(1).max(1000).optional()
  })
  .strict()
  .default({})
