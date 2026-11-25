import type { GlobalSettings } from './global-settings-types'

export const DEFAULT_EXPERIMENTAL_SETTINGS = {
  experimentalActivity: false,
  experimentalActivityDefaultedOffForAllUsers: true,
  experimentalTerminalAttention: false,
  experimentalAgentHibernation: false,
  experimentalSharedCodexServers: false,
  agentHibernationIdleMs: 30 * 60 * 1000,
  experimentalNewWorktreeCardStyle: true,
  experimentalAppRail: true,
  experimentalWslHosts: false,
  experimentalOrchestrationPanel: false
} satisfies Partial<GlobalSettings>
