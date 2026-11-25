import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { HostedReviewProvider } from '../../shared/source-control/hosted-review/hosted-review-contracts'

const PULL_REQUEST_TEMPLATE_CANDIDATES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
  'docs/PULL_REQUEST_TEMPLATE.md'
]

export async function readHostedPullRequestTemplate(
  repoPath: string,
  connectionId?: string | null
): Promise<string> {
  return readHostedReviewTemplate(repoPath, connectionId)
}

export async function readHostedReviewTemplate(
  repoPath: string,
  connectionId?: string | null,
  _provider?: HostedReviewProvider | null
): Promise<string> {
  if (connectionId) {
    return ''
  }
  for (const relativeCandidate of PULL_REQUEST_TEMPLATE_CANDIDATES) {
    try {
      return await readFile(join(repoPath, relativeCandidate), 'utf8')
    } catch {
      // Try the next conventional hosted-review template path.
    }
  }
  return ''
}

export async function resolveHostedReviewBodyForGeneration(args: {
  body: string
  repoPath: string
  connectionId?: string | null
  provider?: HostedReviewProvider | null
  useTemplate?: boolean
}): Promise<string> {
  if (!args.useTemplate || args.body.trim()) {
    return args.body
  }
  // Generated bodies bypass provider template fallback; include the requested template in AI context first.
  return readHostedReviewTemplate(args.repoPath, args.connectionId, args.provider)
}
