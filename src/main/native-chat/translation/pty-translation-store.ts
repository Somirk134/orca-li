import type { JournalSqlDatabase } from '../agent-session-journal/database/journal-sql-database'
import type { PtyTranslationOperation } from './pty-translation-evidence'

export function createPtyTranslationStore(database: JournalSqlDatabase, isReadOnly: () => boolean) {
  return (operation: PtyTranslationOperation) =>
    database.serialize('pty-translation', async (writer) => {
      if (isReadOnly()) {
        throw new Error('Translation history is read-only on this host.')
      }
      const result = await writer.maintain({ kind: 'pty-translation', operation })
      if (
        !result ||
        typeof result !== 'object' ||
        !('kind' in result) ||
        result.kind !== 'pty-translation'
      ) {
        throw new Error('Translation history is unavailable on this host.')
      }
      return result
    })
}
