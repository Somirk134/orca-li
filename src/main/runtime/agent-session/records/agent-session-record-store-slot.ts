import { sessionCrewChanges } from '../../orchestration/crew/crew-changes'
// Launch admission opens the single-writer store before chat-host installation; both must reuse this instance.

import { existsSync } from 'node:fs'
import { access } from 'node:fs/promises'
import { isDefinitiveAbsence } from '../../../../shared/errors/definitive-filesystem-absence'
import {
  journalDatabasePath,
  journalDomainDatabasePath
} from '../../../native-chat/agent-session-journal/database/journal-host-database'
import { journalDatabaseHoldsAgentSessions } from '../../../native-chat/agent-session-journal/database/journal-database'
import { AgentSessionRecordStore } from './agent-session-record-store'
import { readDeletedChats } from './agent-session-record-forgets'
import type { JournalSqlDatabase } from '../../../native-chat/agent-session-journal/database/journal-sql-database'
import { openStructuredAgentSessionSqlJournalDatabase } from '../installation/structured-agent-session-journal-open'
import type { StructuredAgentSessionLogger } from '../../../native-chat/agent-session-wire/host/structured-agent-session-logger'
import { setAgentProcessChatReader } from '../../../memory/agent-process-registry'

export type AgentSessionRecordStoreLocation = {
  stateDirectory: string
  hostId: string
  logger: StructuredAgentSessionLogger
  legacySessionTabIds: readonly string[]
  maintenanceAfter?: Promise<void>
  /** Required: whichever opener wins the once-slot owns the store's maintenance pass for every later caller. */
  onMaintenanceTick: () => void
} & Pick<
  Parameters<typeof openStructuredAgentSessionSqlJournalDatabase>[0],
  'writerPath' | 'readerPath'
>

export type OpenedAgentSessionRecordStore = {
  journalDatabase: JournalSqlDatabase
  store: AgentSessionRecordStore
}

export type CapturedAgentSessionRecordStore = {
  opened: Promise<OpenedAgentSessionRecordStore | null>
  release: () => void
}

type RecordStoreSlot = {
  stateDirectory: string
  opened: Promise<OpenedAgentSessionRecordStore>
  /** Nonawaiting readers can inspect the store only after open resolves. */
  store?: AgentSessionRecordStore
  database?: JournalSqlDatabase
  retire?: (opened: OpenedAgentSessionRecordStore | null) => Promise<void>
  retiring?: Promise<void>
  captures: Set<Promise<void>>
}

let opening: RecordStoreSlot | null = null
let retirementGeneration = 0
const pendingDatabaseClose = new Set<JournalSqlDatabase>()

/** Keep failed standalone/open-failure closes owned until a later stop or open retries them. */
export async function closeAgentSessionRecordStoreDatabase(
  database?: JournalSqlDatabase
): Promise<void> {
  if (database) {
    pendingDatabaseClose.add(database)
  }
  for (const pending of pendingDatabaseClose) {
    await pending.close()
    pendingDatabaseClose.delete(pending)
  }
}

export function openAgentSessionRecordStoreOnce(
  location: AgentSessionRecordStoreLocation
): Promise<OpenedAgentSessionRecordStore> {
  if (opening) {
    if (opening.retire) {
      return finishRetirement(opening).then(() => openAgentSessionRecordStoreOnce(location))
    }
    // One process serves one profile; refuse location changes instead of opening a divergent second writer.
    if (opening.stateDirectory !== location.stateDirectory) {
      return Promise.reject(new Error('agent_session_record_store_location_changed'))
    }
    return opening.opened
  }
  const slot: RecordStoreSlot = {
    stateDirectory: location.stateDirectory,
    captures: new Set(),
    opened: openRecordStore(location).then(
      (opened) => {
        if (opened.journalDatabase.readOnly) {
          location.logger.warn(
            'old chat journal: not checked (store uses a newer schema; opened read-only)',
            {
              scope: 'old-chat-history-cleanup-open'
            }
          )
        }
        slot.database = opened.journalDatabase
        if (!slot.retire) {
          slot.store = opened.store
          // A startup opener holds background maintenance until its host's listening milestone.
          void Promise.resolve(location.maintenanceAfter).then(() => {
            if (!slot.retire) {
              void opened.journalDatabase.startMaintenance()
            }
          })
        } else {
          opened.journalDatabase.stopMaintenance()
        }
        if (opening === slot && !slot.retire) {
          sessionCrewChanges.notify(new Set(['topology', 'records']))
        }
        return opened
      },
      (error: unknown) => {
        // Failed opens must leave the next caller able to retry.
        if (opening === slot && !slot.retire) {
          opening = null
        }
        throw error
      }
    )
  }
  opening = slot
  return slot.opened
}

export function peekOpenedAgentSessionRecordStore(): AgentSessionRecordStore | null {
  return opening?.store ?? null
}

/** Pin this profile until destructive work settles; absent journals need no writer. */
export function captureAgentSessionRecordStore(
  location: AgentSessionRecordStoreLocation
): CapturedAgentSessionRecordStore {
  const generation = retirementGeneration
  let released = false
  let releaseCapture = () => {}
  const retain = (): Promise<OpenedAgentSessionRecordStore> => {
    if (released || generation !== retirementGeneration || opening?.retire) {
      return Promise.reject(new Error('agent_session_record_store_retiring'))
    }
    if (opening && opening.stateDirectory !== location.stateDirectory) {
      return Promise.reject(new Error('agent_session_record_store_location_changed'))
    }
    const opened = openAgentSessionRecordStoreOnce(location)
    const slot = opening
    if (!slot) {
      return Promise.reject(new Error('agent_session_record_store_unavailable'))
    }
    const capture = Promise.withResolvers<void>()
    slot.captures.add(capture.promise)
    releaseCapture = () => {
      slot.captures.delete(capture.promise)
      capture.resolve()
    }
    return opened
  }
  const opened = opening
    ? retain()
    : (async () => {
        for (const path of [
          journalDomainDatabasePath(location.stateDirectory),
          journalDatabasePath(location.stateDirectory)
        ]) {
          try {
            await access(path)
          } catch (error) {
            if (isDefinitiveAbsence(error)) {
              continue
            }
            throw error
          }
          return retain()
        }
        return opening || generation !== retirementGeneration ? retain() : null
      })()
  return {
    opened,
    release: () => {
      released = true
      releaseCapture()
    }
  }
}

// The Resource Manager names a chat's row from its record, read only for chats with a live process.
setAgentProcessChatReader((agentSessionId) => {
  const record = peekOpenedAgentSessionRecordStore()?.getRecord(agentSessionId)
  return record
    ? {
        worktreeId: record.location.workspaceId,
        agent: record.provider,
        name: record.conversationName ?? null
      }
    : null
})

async function openRecordStore(
  location: AgentSessionRecordStoreLocation
): Promise<OpenedAgentSessionRecordStore> {
  await closeAgentSessionRecordStoreDatabase()
  const { journalDatabase, records } = await openStructuredAgentSessionSqlJournalDatabase({
    ...location,
    closeFailedOpen: closeAgentSessionRecordStoreDatabase
  })
  try {
    return {
      journalDatabase,
      store: AgentSessionRecordStore.open({
        journalDatabase,
        records,
        hostId: location.hostId,
        legacySessionTabIds: location.legacySessionTabIds,
        deletedChats: await readDeletedChats(journalDatabase)
      })
    }
  } catch (error) {
    await closeAgentSessionRecordStoreDatabase(journalDatabase)
    throw error
  }
}

/** Retain the physical owner until its dependents drain and its database actually closes. */
export function retireAgentSessionRecordStore(
  retire: (opened: OpenedAgentSessionRecordStore | null) => Promise<void>
): Promise<void> {
  retirementGeneration += 1
  const slot = opening
  if (!slot) {
    return retire(null)
  }
  if (!slot.retire) {
    slot.retire = retire
    slot.database?.stopMaintenance()
    slot.store = undefined
    sessionCrewChanges.notify(new Set(['topology', 'records']))
  }
  return finishRetirement(slot)
}

function finishRetirement(slot: RecordStoreSlot): Promise<void> {
  if (!slot.retiring) {
    const retire = slot.retire!
    slot.retiring = slot.opened
      .catch(() => null)
      .then(async (opened) => {
        await Promise.all(slot.captures)
        await retire(opened)
      })
      .then(() => {
        if (opening === slot) {
          opening = null
        }
      })
      .catch((error: unknown) => {
        slot.retiring = undefined
        throw error
      })
  }
  return slot.retiring
}

/** Whether this profile holds a structured chat: a record or tab in the journal database. */
export function hasPersistedStructuredAgentSessionStore(
  stateDirectory: string,
  fileExists: (path: string) => boolean = existsSync
): boolean {
  const currentPath = journalDomainDatabasePath(stateDirectory)
  const databasePath = fileExists(currentPath) ? currentPath : journalDatabasePath(stateDirectory)
  if (!fileExists(databasePath)) {
    return false
  }
  try {
    return journalDatabaseHoldsAgentSessions(databasePath)
  } catch {
    // A database that cannot be read cannot say it is empty.
    return true
  }
}
