import { describe, expect, it } from 'vitest'

import { normalizeCommandPositionals, parseArgs } from './args'

describe('parseArgs', () => {
  it('preserves a selector value that is also a registered command', () => {
    const parsed = parseArgs(
      ['--environment', 'status', 'worktree', 'list'],
      [['status'], ['worktree', 'list']]
    )

    expect(parsed.commandPath).toEqual(['worktree', 'list'])
    expect(parsed.flags.get('environment')).toBe('status')
  })

  it('preserves a selector value that is also a command group', () => {
    const parsed = parseArgs(
      ['--environment', 'worktree', 'status'],
      [['status'], ['worktree', 'list']]
    )

    expect(parsed.commandPath).toEqual(['status'])
    expect(parsed.flags.get('environment')).toBe('worktree')
  })

  it('normalizes partial positionals without conflicting later flag-supplied args', () => {
    const parsed = normalizeCommandPositionals(
      [
        {
          path: ['document', 'grant'],
          summary: 'Grant access',
          usage: 'orca document grant <op> <document> [permission]',
          allowedFlags: ['op', 'document', 'permission'],
          positionalArgs: ['op', 'document', 'permission']
        }
      ],
      parseArgs(['document', 'grant', 'grant', '--document', 'notes.md', '--permission', 'read'])
    )

    expect(parsed.commandPath).toEqual(['document', 'grant'])
    expect(parsed.flags.get('op')).toBe('grant')
    expect(parsed.flags.get('document')).toBe('notes.md')
    expect(parsed.flags.get('permission')).toBe('read')
    expect(parsed.positionalFlagConflicts).toEqual([])
  })
})
