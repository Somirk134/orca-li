import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { scanAiVaultSessions } from '../session-scanner'
import {
  isolatedScanRoots,
  writeOmpScannerFixture
} from '../scanner-fixtures/session-scanner-test-fixtures'

it('retains retired-agent conversation history without offering a live resume command', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-retired-agent-history-'))
  try {
    const roots = isolatedScanRoots(root)
    const filePath = await writeOmpScannerFixture(roots.ompSessionsDir)
    const result = await scanAiVaultSessions({ ...roots, platform: 'linux' })

    expect(result.issues).toEqual([])
    expect(result.sessions).toEqual([
      expect.objectContaining({
        agent: 'omp',
        sessionId: 'omp-session',
        title: 'OMP session title',
        filePath,
        cwd: '/tmp/omp',
        messageCount: 2,
        resumeCommand: '',
        previewMessages: [
          expect.objectContaining({ role: 'user', text: 'OMP title' }),
          expect.objectContaining({ role: 'assistant', text: 'OMP answer' })
        ]
      })
    ])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
