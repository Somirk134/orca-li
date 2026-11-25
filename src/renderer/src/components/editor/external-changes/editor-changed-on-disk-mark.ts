import type { AppState } from '@/store/types'
import type { OpenFile } from '@/store/slices/editor/types/open-file'

import { canAutoSaveOpenFile } from '../autosave/editor-autosave'
import { editorModelSiblingTabs } from '../save/queue/editor-save-disk-precondition'

// Callers retain their echo and eligibility guards.
export function markFileChangedOnDisk(state: AppState, file: OpenFile): void {
  const tabs = state.openFiles.some((tab) => tab.id === file.id)
    ? editorModelSiblingTabs(state, file)
    : [file]
  if (!tabs.some((tab) => tab.isDirty) || !canAutoSaveOpenFile(file)) {
    return
  }
  state.setExternalMutation(file.id, 'changed')
}
