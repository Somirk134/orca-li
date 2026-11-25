import type { CliWorkspaceProvenance } from '../../../../../../shared/worktree/types'
import { WorktreeCardCliDetailSection } from './WorktreeCardCliDetailSection'

export function WorktreeCardOriginDetailSections({
  cliProvenance
}: {
  cliProvenance?: CliWorkspaceProvenance | null
}): React.JSX.Element | null {
  return cliProvenance ? <WorktreeCardCliDetailSection provenance={cliProvenance} /> : null
}
