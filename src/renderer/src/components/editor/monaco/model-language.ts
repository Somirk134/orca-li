import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js'

export function applyModelLanguage(
  models: readonly (monaco.editor.ITextModel | null | undefined)[],
  language: string
): void {
  for (const model of models) {
    if (model && !model.isDisposed() && model.getLanguageId() !== language) {
      monaco.editor.setModelLanguage(model, language)
    }
  }
}
