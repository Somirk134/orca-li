import type { HandlerGroup } from '../dispatch/handler-group-manifest'

// Saved hosts, paired environments, and their managed Orca servers.
export const HOST_HANDLER_GROUPS: readonly HandlerGroup[] = [
  {
    name: 'environment',
    keys: [
      'host name',
      'host list',
      'host rm',
      'environment add',
      'environment list',
      'environment show',
      'environment rm'
    ],
    load: async () => (await import('./environment.js')).ENVIRONMENT_HANDLERS
  },
  {
    name: 'managed-server',
    keys: [
      'environment status',
      'environment update',
      'environment rollback',
      'environment recover',
      'environment stop',
      'environment cancel-stop',
      'environment forget'
    ],
    load: async () => (await import('./managed-server.js')).MANAGED_SERVER_HANDLERS
  }
]
