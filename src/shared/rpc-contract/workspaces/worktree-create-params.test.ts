import { expect, it } from 'vitest'
import { WorktreeCreate } from './worktree-create-params'

it('refuses retired sparse-create payloads before they become full checkouts', () => {
  for (const repoHostId of [undefined, 'ssh:build-host']) {
    const request = { repo: 'repo', name: 'feature', repoHostId }
    expect(WorktreeCreate.safeParse(request).success).toBe(true)
    const sparse = WorktreeCreate.safeParse({
      ...request,
      sparseCheckout: { directories: ['src'], presetId: 'legacy-preset' }
    })
    expect(sparse.success).toBe(false)
    expect(sparse.error?.issues[0]?.path).toEqual(['sparseCheckout'])
  }
})
