import { describe, expect, it } from 'vitest'
import { findNewCandidates } from './audit-localization-coverage.mjs'

describe('localization coverage audit', () => {
  it('lets a path-only allowlist entry cover a whole agent-facing file', () => {
    const reports = [
      {
        filePath: 'src/shared/agent/agent.ts',
        kind: 'object-property:message',
        text: 'A',
        dynamic: false
      },
      {
        filePath: 'src/shared/agent/ui.ts',
        kind: 'object-property:message',
        text: 'B',
        dynamic: false
      }
    ]
    expect(
      findNewCandidates(reports, [{ filePath: 'src/shared/agent/agent.ts', reason: 'agent text' }])
    ).toEqual([reports[1]])
  })
})
