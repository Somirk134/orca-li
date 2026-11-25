import type {
  KeybindingActionId,
  KeybindingInput,
  KeybindingMatchOptions,
  KeybindingOverrides
} from '../../../../shared/keybindings/types'
import {
  type fileSearchClaimsTextKey,
  textFieldClaimsActionKey
} from './text-field-shortcut-policy'
import {
  isFloatingWorkspacePanelFocused,
  isFloatingWorkspaceTerminalInputTarget
} from '../../components/floating-terminal/workspace/floating-workspace-terminal-actions'
import { matchFloatingWorkspacePanelChord } from '@/components/floating-terminal/shortcuts/floating-workspace-shortcut-policy'
export function globalShortcutTargetYields(
  input: KeybindingInput & Parameters<typeof fileSearchClaimsTextKey>[0],
  platform: NodeJS.Platform,
  overrides: KeybindingOverrides | undefined,
  options: KeybindingMatchOptions,
  actionId?: KeybindingActionId
): boolean {
  return (
    textFieldClaimsActionKey(input, actionId) ||
    isFloatingWorkspaceTerminalInputTarget(input.target) ||
    (isFloatingWorkspacePanelFocused() &&
      matchFloatingWorkspacePanelChord(input, platform, null, overrides, options) !== null)
  )
}
