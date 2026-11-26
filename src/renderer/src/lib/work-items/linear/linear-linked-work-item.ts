import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'

export function isLinearLinkedWorkItem(
  item: Pick<LinkedWorkItemSummary, 'provider' | 'linearIdentifier'> | null | undefined
): boolean {
  return item?.provider === 'linear' || Boolean(item?.linearIdentifier?.trim())
}

export function getLinearLinkedWorkItemBranchName(
  item:
    | Pick<LinkedWorkItemSummary, 'provider' | 'linearIdentifier' | 'linearBranchName'>
    | null
    | undefined
): string | undefined {
  return isLinearLinkedWorkItem(item) ? item?.linearBranchName?.trim() || undefined : undefined
}
