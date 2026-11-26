import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { z } from 'zod'
import { errnoCodeOrUnknown } from '../../shared/errors/errno-code'
import { readNodeFileWithinLimit } from '../../shared/file-content/node-bounded-file-reader'
import {
  matchingNetworkMonitorRule,
  normalizeNetworkMonitorRules,
  parseNetworkMonitorDestination
} from '../../shared/network-monitor/network-monitor-rules'
import type {
  NetworkMonitorActivity,
  NetworkMonitorConfigInput,
  NetworkMonitorRule,
  NetworkMonitorService,
  NetworkMonitorState
} from '../../shared/network-monitor/network-monitor-types'
import { inCredentialFileOrder, stageCredentialFile } from '../credentials/credential-file-io'

const Configuration = z
  .object({
    enabled: z.boolean(),
    rules: z
      .array(z.object({ domain: z.string().max(1024), includeSubdomains: z.boolean() }).strict())
      .max(200)
  })
  .strict()
const StoredConfiguration = Configuration.extend({ version: z.literal(1) })
const ConfigurationInput = Configuration.extend({ expectedRevision: z.uuid() })
const ActivityInput = z.object({ limit: z.number().int().min(1).max(1000).optional() }).strict()

function copyRule(rule: NetworkMonitorRule): NetworkMonitorRule {
  return { domain: rule.domain, includeSubdomains: rule.includeSubdomains }
}

export function createNetworkMonitorService(options: {
  configPath: string
}): NetworkMonitorService {
  const { configPath } = options
  const listeners = new Set<() => void>()
  let state: NetworkMonitorState = {
    enabled: false,
    rules: [],
    revision: randomUUID(),
    status: 'unavailable'
  }
  let activity: NetworkMonitorActivity[] = []
  let epoch = randomUUID()
  let nextActivityId = 0

  const notify = (): void => {
    for (const listener of listeners) {
      try {
        listener()
      } catch {}
    }
  }
  const copyState = (): NetworkMonitorState => ({ ...state, rules: state.rules.map(copyRule) })

  const ready = inCredentialFileOrder(configPath, async () => {
    try {
      const raw = await readNodeFileWithinLimit(configPath, 128 * 1024, { regularFileOnly: true })
      const stored = StoredConfiguration.parse(JSON.parse(raw.buffer.toString('utf8')))
      state = {
        enabled: stored.enabled,
        rules: normalizeNetworkMonitorRules(stored.rules),
        revision: randomUUID(),
        status: 'ready'
      }
    } catch (error) {
      state = {
        enabled: false,
        rules: [],
        revision: randomUUID(),
        status: errnoCodeOrUnknown(error) === 'ENOENT' ? 'ready' : 'unavailable'
      }
    }
    notify()
  })

  const configure = async (input: NetworkMonitorConfigInput): Promise<NetworkMonitorState> => {
    const parsed = ConfigurationInput.safeParse(input)
    if (!parsed.success) {
      throw new Error('The network monitoring configuration is invalid.')
    }
    const rules = normalizeNetworkMonitorRules(parsed.data.rules)
    await ready
    return inCredentialFileOrder(configPath, async () => {
      if (parsed.data.expectedRevision !== state.revision) {
        throw new Error('Network monitoring settings changed. Reload them and try again.')
      }
      try {
        await stageCredentialFile(
          configPath,
          JSON.stringify({ version: 1, enabled: parsed.data.enabled, rules }),
          { durable: true, createDirectory: true, requirePrivateWindowsFile: true }
        )
      } catch {
        throw new Error('The network monitoring configuration could not be saved.')
      }
      state = {
        enabled: parsed.data.enabled,
        rules,
        revision: randomUUID(),
        status: 'ready'
      }
      notify()
      return copyState()
    })
  }

  return {
    ready,
    getState: async () => {
      await ready
      return copyState()
    },
    configure,
    shouldIntercept: () => state.status === 'unavailable' || state.enabled,
    evaluate: (url, source) => {
      if (state.status === 'ready' && !state.enabled) {
        return null
      }
      let destination: ReturnType<typeof parseNetworkMonitorDestination>
      try {
        destination = parseNetworkMonitorDestination(url)
      } catch {
        return { decision: 'unavailable' }
      }
      if (!destination) {
        return null
      }
      const matchedRule = matchingNetworkMonitorRule(destination.domain, state.rules)
      const decision =
        state.status === 'unavailable' ? 'unavailable' : matchedRule ? 'blocked' : 'allowed'
      activity.push({
        id: ++nextActivityId,
        timestamp: Date.now(),
        ...destination,
        source,
        decision,
        ...(matchedRule ? { matchedRule: copyRule(matchedRule) } : {})
      })
      if (activity.length > 1000) {
        activity.shift()
      }
      return { decision, ...(matchedRule ? { matchedRule: copyRule(matchedRule) } : {}) }
    },
    listActivity: async (input = {}) => {
      const parsed = ActivityInput.safeParse(input)
      if (!parsed.success) {
        throw new Error('Choose an activity limit between 1 and 1,000.')
      }
      return {
        entries: activity
          .slice(-(parsed.data.limit ?? 1000))
          .toReversed()
          .map((entry) => ({
            ...entry,
            ...(entry.matchedRule ? { matchedRule: copyRule(entry.matchedRule) } : {})
          })),
        epoch
      }
    },
    clearActivity: async () => {
      activity = []
      epoch = randomUUID()
      nextActivityId = 0
      return { epoch }
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}

const services = new Map<string, NetworkMonitorService>()

export function getNetworkMonitorService(profileDirectory: string): NetworkMonitorService {
  const directory = resolve(profileDirectory)
  const key = process.platform === 'win32' ? directory.toLowerCase() : directory
  let service = services.get(key)
  if (!service) {
    service = createNetworkMonitorService({ configPath: join(directory, 'network-monitor.json') })
    services.set(key, service)
  }
  return service
}
