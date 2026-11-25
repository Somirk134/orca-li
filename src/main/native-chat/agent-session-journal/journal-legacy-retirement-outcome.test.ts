import { existsSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { cleanup, fakeLease, profile } from './journal-legacy-retirement.test-fixture'
import { journalDomainImportState } from './journal-domain-import-rows'

const companions = (filename: string) =>
  [filename, `${filename}-wal`, `${filename}-shm`].filter((name) => existsSync(name))

it('a build that keeps the file proves once and keeps it; a build that deletes proves again in full', async () => {
  const held = await profile()
  const read = held.readers.legacyProof
  const cursors: Parameters<typeof read>[0][] = []
  held.readers.legacyProof = async (cursor) => {
    cursors.push(cursor)
    return read(cursor)
  }
  await held.launch('1.0.1', true, undefined, undefined, false).run()
  expect(companions(held.filename)).toContain(held.filename)
  expect(journalDomainImportState(held.db, 'unopened').state).toBe('ready')
  // The next launch of a keeping build reads the held proof instead of walking every chat again.
  cursors.length = 0
  await held.launch('1.0.1', true, undefined, undefined, false).run()
  expect(cursors).toEqual([])
  // A held proof is no standing permission: a build that deletes walks from the start, then deletes.
  await held.launch('1.0.1', true, undefined, undefined, true).run()
  expect(cursors[0]).toEqual({ table: 0, after: null })
  expect(companions(held.filename)).toEqual([])
  expect(held.errors).toEqual([])
})

it('rechecks a finished proof when a deletion that failed is tried again in the same launch', async () => {
  const retried = await profile()
  let failDelete = true
  const flaky = async (filename: string) => {
    const lease = await fakeLease(filename)
    return { ...lease, retire: async () => (failDelete ? false : lease.retire()) }
  }
  const retirement = retried.launch('1.0.1', true, flaky)
  await retirement.run()
  expect(companions(retried.filename)).toContain(retried.filename)
  retried.db.exec(`INSERT INTO agent_session_store_meta VALUES('journal.legacy-failed:unopened',
    '{"revision":null,"error":"original chat unreadable"}')`)
  failDelete = false
  const now = performance.now()
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now + 2 * 3_600_000)
  cleanup.push(() => clock.mockRestore())
  await retirement.run()
  expect(companions(retried.filename)).toContain(retried.filename)
  expect(String(retried.errors.at(-1))).toContain('could not be kept')
})

it('keeps the original when the store fails to acknowledge a held proof', async () => {
  const held = await profile()
  const maintain = held.writer.maintain.bind(held.writer)
  let failing = true
  held.writer.maintain = async (operation) => {
    if (
      failing &&
      operation.kind === 'legacy-retirement-save' &&
      operation.value.includes('"held"')
    ) {
      throw new Error('database or disk is full')
    }
    return maintain(operation)
  }
  const retirement = held.launch('1.0.1', true, undefined, undefined, false)
  await retirement.run()
  failing = false
  const now = performance.now()
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now + 2 * 3_600_000)
  cleanup.push(() => clock.mockRestore())
  await retirement.run()
  expect(companions(held.filename)).toContain(held.filename)
  expect(held.errors).toHaveLength(1)
})
