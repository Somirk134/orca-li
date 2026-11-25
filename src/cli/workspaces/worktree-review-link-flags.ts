import { getOptionalNullableNumberFlag, getOptionalNumberFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'
import { getOptionalWorktreeLinkFlagValue } from './worktree-link-flag-value'

type ReviewTargetLinks = {
  linkedIssue: number | null | undefined
  linkedPR?: number | null
}

// Only set may clear a link; create uses non-nullable flags.
export function getReviewTargetLinkFlags(
  flags: Map<string, string | boolean>,
  options: { nullable?: boolean } = {}
): ReviewTargetLinks {
  const getFlag = options.nullable ? getOptionalNullableNumberFlag : getOptionalNumberFlag
  const value = getOptionalWorktreeLinkFlagValue(flags, 'pr', {
    allowNull: options.nullable,
    createHint: 'a positive pull request number'
  })
  const linkedPR = value == null ? value : Number(value)
  if (
    typeof value === 'string' &&
    typeof linkedPR === 'number' &&
    (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(linkedPR) || linkedPR <= 0)
  ) {
    throw new RuntimeClientError('invalid_argument', 'Pass a positive safe integer for --pr.')
  }
  return {
    linkedIssue: getFlag(flags, 'issue'),
    ...(linkedPR === undefined ? {} : { linkedPR })
  }
}
