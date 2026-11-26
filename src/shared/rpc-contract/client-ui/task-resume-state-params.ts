import { z } from 'zod'

const RETIRED_KEYS = new Set(['linearMode', 'linearPreset', 'linearQuery', 'linearContext'])

/** Older peers can still send retired fields alongside the retained task state. */
export const TaskResumeState = z.preprocess(
  (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return value
    }
    return Object.fromEntries(Object.entries(value).filter(([key]) => !RETIRED_KEYS.has(key)))
  },
  z
    .object({
      githubMode: z.enum(['items', 'project']).optional(),
      githubItemsPreset: z.string().nullable().optional(),
      githubItemsQuery: z.string().optional(),
      githubProjectHiddenFieldIdsByView: z.record(z.string(), z.array(z.string())).optional(),
      jiraPreset: z.enum(['assigned', 'reported', 'all', 'done']).optional(),
      jiraQuery: z.string().optional()
    })
    .strict()
)
