import * as z from 'zod'
import {
  normalizeStoredTaskSourceContext,
  type StoredTaskSourceContext
} from './task-source-context'

export const StoredTaskSourceContextSchema = z
  .unknown()
  .transform((value, ctx): StoredTaskSourceContext => {
    const normalized = normalizeStoredTaskSourceContext(value)
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'Invalid task source context' })
      return z.NEVER
    }
    return normalized
  })
