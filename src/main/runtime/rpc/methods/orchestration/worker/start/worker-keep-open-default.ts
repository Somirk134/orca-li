export function workerKeepOpenByDefault(worktree: string | undefined): boolean {
  return worktree === 'new-child' || worktree === 'new-top-level'
}

export function withKeepOpenDefault<T>(worktree: string | undefined, receipt: T): T {
  if (
    !receipt ||
    typeof receipt !== 'object' ||
    !('dispatchId' in receipt) ||
    typeof receipt.dispatchId !== 'string'
  ) {
    return receipt
  }
  return { ...receipt, keepOpenByDefault: workerKeepOpenByDefault(worktree) }
}
