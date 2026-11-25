import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import type { HostedReviewProvider } from '../../shared/source-control/hosted-review/hosted-review-contracts'
import type { HostedReviewCreationProvider } from '../../shared/source-control/hosted-review/hosted-review-creation-providers'
import { getEnterpriseGitHubRepoSlug } from '../github/repositories/github-enterprise-repository'
import { acquire, release } from '../github/execution/github-operation-slots'
import { ghExecFileAsync } from '../git/command-runner/hosted-cli/gh-exec-file'
import { hostedReviewSshConnectionId } from './hosted-review-execution-host'
import {
  getHostedReviewLocalGitOptions,
  type HostedReviewExecutionOptions
} from './hosted-review-git-options'

async function isGitHubAuthenticated(
  repoPath: string,
  connectionId: string | null,
  options: HostedReviewExecutionOptions = {}
): Promise<boolean> {
  // Enterprise resolution already proved host authentication; avoid a redundant probe (#8312).
  if (await getEnterpriseGitHubRepoSlug(repoPath, connectionId, options)) {
    return true
  }
  await acquire()
  try {
    // Scope rate-limit breaker to the probed github.com host, independent of GH_HOST.
    await ghExecFileAsync(
      ['auth', 'status', '--hostname', 'github.com'],
      connectionId
        ? { host: 'github.com' }
        : { cwd: repoPath, ...getHostedReviewLocalGitOptions(options), host: 'github.com' }
    )
    return true
  } catch {
    return false
  } finally {
    release()
  }
}

export function reviewCopy(_provider: HostedReviewProvider): {
  shortLabel: 'PR' | 'MR'
  reviewLabel: 'pull request' | 'merge request'
  providerName: string
  authInstruction: string
} {
  return {
    shortLabel: 'PR',
    reviewLabel: 'pull request',
    providerName: 'GitHub',
    authInstruction: 'Run gh auth login'
  }
}

export async function isProviderAuthenticated(
  provider: HostedReviewCreationProvider,
  repoPath: string,
  executionHostId: ExecutionHostId,
  options: HostedReviewExecutionOptions = {}
): Promise<boolean> {
  if (provider !== 'github') {
    return false
  }
  const connectionId = hostedReviewSshConnectionId(executionHostId)
  return isGitHubAuthenticated(repoPath, connectionId, options)
}
