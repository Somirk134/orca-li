import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import {
  assertEditorFileOperationCurrent,
  captureEditorFileOperationProvenance
} from '@/lib/editor/file-operations/editor-file-operation-provenance'
import { getEditorFileOperationContext } from '@/lib/editor/file-operations/editor-file-operation-owner'
import {
  createUntitledMarkdownFile,
  type UntitledMarkdownFileInfo
} from '@/lib/editor/file-operations/create-untitled-markdown'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { EditorFileOperationProvenance } from '@/lib/editor/file-operations/editor-file-operation-provenance'
import type { EditorGet } from '../types/editor-set-get'
import type { EditorSlice } from '../types/editor-slice'

export type UntitledFileCreationContext = {
  worktreePath: string
  worktreeId: string
  connectionId: string | undefined
  target: RuntimeClientTarget
  operationProvenance: EditorFileOperationProvenance
  expectedSshConnectionGeneration?: number
  expectedSshTargetId?: string
  expectedExecutionHostId?: 'local' | `ssh:${string}`
  assertOperationCurrent: () => void
}

/** Creates an untitled file at the active workspace's root on its own host (local, SSH or a
 *  runtime) and opens it; null from `create` means the user cancelled. */
export async function createUntitledFileInActiveWorkspace(
  get: EditorGet,
  groupId: string | undefined,
  create: (context: UntitledFileCreationContext) => Promise<UntitledMarkdownFileInfo | null>,
  failureMessage: string
): Promise<boolean> {
  const state = get()
  const worktreeId = state.activeWorktreeId
  const worktree = worktreeId ? state.getKnownWorktreeById(worktreeId) : undefined
  if (!worktreeId || !worktree) {
    return false
  }
  try {
    const operationProvenance = captureEditorFileOperationProvenance(
      state,
      worktreeId,
      undefined,
      false
    )
    const operationContext = getEditorFileOperationContext(
      state,
      { worktreeId, operationProvenance },
      worktree.path
    )
    const fileInfo = await create({
      worktreePath: worktree.path,
      worktreeId,
      connectionId: operationContext.connectionId,
      target: operationContext.target,
      operationProvenance,
      expectedSshConnectionGeneration: operationContext.expectedSshConnectionGeneration,
      expectedSshTargetId: operationContext.expectedSshTargetId,
      expectedExecutionHostId: operationContext.expectedExecutionHostId,
      assertOperationCurrent: () =>
        assertEditorFileOperationCurrent(get(), worktreeId, operationProvenance)
    })
    if (!fileInfo) {
      return false
    }
    get().openFile(fileInfo, { preview: false, targetGroupId: groupId, focusEditor: true })
    return true
  } catch (err) {
    toast.error(extractIpcErrorMessage(err, failureMessage))
    return false
  }
}

async function openBlankUntitledFile(get: EditorGet, extension: string): Promise<boolean> {
  const failureMessage = translate('auto.store.newFile.failed', "Couldn't create the file.")
  return createUntitledFileInActiveWorkspace(
    get,
    undefined,
    async (context) =>
      createUntitledMarkdownFile(
        context.worktreePath,
        context.worktreeId,
        context.connectionId,
        context.target,
        {
          newFile: { extension, content: '' },
          operationProvenance: context.operationProvenance,
          expectedSshTargetId: context.expectedSshTargetId,
          expectedSshConnectionGeneration: context.expectedSshConnectionGeneration,
          expectedExecutionHostId: context.expectedExecutionHostId,
          assertOperationCurrent: context.assertOperationCurrent
        }
      ),
    failureMessage
  )
}

export function createBlankFileActions(
  get: EditorGet
): Pick<EditorSlice, 'openBlankFileInActiveWorkspace'> {
  return {
    openBlankFileInActiveWorkspace: async (extension) => {
      await openBlankUntitledFile(get, extension)
    }
  }
}
