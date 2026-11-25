import type { GitHubPrStartPoint } from '../../../../shared/worktree/types'
import {
  resolveRuntimeGitHubWorktreeBase,
  type RuntimeGitHubWorktreeBaseArgs
} from '../../integrations/github/runtime-github-worktree-base'
import { RuntimeRemoteFetchOperations } from '../../repositories/runtime-remote-fetch-operations'

export abstract class RuntimeWorktreeReviewBase extends RuntimeRemoteFetchOperations {
  async resolveManagedPrBase(
    args: RuntimeGitHubWorktreeBaseArgs
  ): Promise<GitHubPrStartPoint | { error: string }> {
    return resolveRuntimeGitHubWorktreeBase(args, {
      store: this.store ? this.requireStore() : null,
      resolveRepo: (selector) => this.resolveRepoSelector(selector)
    })
  }
}
