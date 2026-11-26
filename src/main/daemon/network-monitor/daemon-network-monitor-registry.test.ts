import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { DaemonNetworkMonitorRegistry } from './daemon-network-monitor-registry'

it('bounds simultaneous route leases and returns capacity only when a lease is released', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-network-route-capacity-'))
  const registry = new DaemonNetworkMonitorRegistry(root)
  try {
    await mkdir(join(root, 'profiles', 'local-default'), { recursive: true })
    const routes = await Promise.allSettled(
      Array.from({ length: 1025 }, () =>
        registry.registerRoute({
          profileId: 'local-default',
          source: 'agent',
          environment: {}
        })
      )
    )
    const accepted = routes.filter((result) => result.status === 'fulfilled')
    if (accepted.length === 0 && routes[0]?.status === 'rejected') {
      throw routes[0].reason
    }
    expect(accepted).toHaveLength(1024)
    expect(routes.filter((result) => result.status === 'rejected')).toHaveLength(1)
    expect(registry.hasRoutes()).toBe(true)
    const first = accepted[0]
    if (!first) {
      throw new Error('Expected a route lease')
    }
    await registry.releaseRoute('local-default', first.value.routeId)
    await expect(
      registry.registerRoute({
        profileId: 'local-default',
        source: 'agent',
        environment: {}
      })
    ).resolves.toMatchObject({ routeId: expect.any(String) })
    await expect(
      registry.registerRoute({
        profileId: 'local-default',
        source: 'agent',
        environment: {}
      })
    ).rejects.toThrow('Too many monitored processes')
  } finally {
    await registry.close()
    expect(registry.hasRoutes()).toBe(false)
    await rm(root, { recursive: true, force: true })
  }
})

it('rejects an inherited managed proxy after its upstream lease is lost', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-network-route-upstream-'))
  const registry = new DaemonNetworkMonitorRegistry(root)
  try {
    await mkdir(join(root, 'profiles', 'local-default'), { recursive: true })
    const ancestor = await registry.registerRoute({
      profileId: 'local-default',
      source: 'terminal',
      environment: { HTTPS_PROXY: 'http://127.0.0.1:12345', NO_PROXY: 'localhost' }
    })
    await registry.releaseRoute('local-default', ancestor.routeId)
    expect(registry.hasRoutes()).toBe(false)
    await expect(
      registry.registerRoute({
        profileId: 'local-default',
        source: 'agent',
        environment: ancestor.environment
      })
    ).rejects.toThrow('Inherited process network proxy is unavailable')
    expect(registry.hasRoutes()).toBe(false)
  } finally {
    await registry.close()
    await rm(root, { recursive: true, force: true })
  }
})
