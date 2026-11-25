import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { renameFileWithWindowsRetryAsync } from '../../shared/file-write/windows-retry-file-operations'

export async function writeFileAtomicallyAsync(
  target: string,
  contents: string,
  options?: { mode?: number }
): Promise<void> {
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, contents, { encoding: 'utf8', mode: options?.mode })
    await renameFileWithWindowsRetryAsync(temporary, target)
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}
