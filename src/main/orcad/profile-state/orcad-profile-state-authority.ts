import type { ProfileStateStorageClassification } from '../../persistence/profile-state/database/profile-state-storage-classification'

export type OrcadProfileStateAuthoritySelection = {
  backend: 'sqlite'
  classification: ProfileStateStorageClassification
  authority_mode: 'sqlite-established'
  runtime: 'orcad'
  migrated: boolean
}

type OrcadProfileStateDiagnosticSink = (line: string) => void

export function formatOrcadProfileStateAuthoritySelected(
  selection: OrcadProfileStateAuthoritySelection
): string {
  // Select fields explicitly so structural typing cannot leak extra runtime data.
  return `[orcad] ${JSON.stringify({
    event: 'profile_state_authority_selected',
    backend: selection.backend,
    classification: selection.classification,
    authority_mode: selection.authority_mode,
    runtime: selection.runtime,
    migrated: selection.migrated
  })}`
}

/** Local diagnostic writes must not block serving. */
export function emitOrcadProfileStateAuthoritySelected(
  selection: OrcadProfileStateAuthoritySelection,
  sink: OrcadProfileStateDiagnosticSink = (line) => console.error(line)
): void {
  try {
    sink(formatOrcadProfileStateAuthoritySelected(selection))
  } catch {}
}
