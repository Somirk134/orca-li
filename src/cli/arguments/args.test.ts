import { describe, expect, it } from 'vitest'

import { COMMAND_SPECS } from '../specs'
import { normalizeCommandPositionals, parseArgs, validateCommandAndFlags } from './args'

describe('parseArgs', () => {
  it.each([
    [['--focus', 'failing checks on my PRs'], 'failing checks on my PRs'],
    [['--focus', ''], ''],
    [['--focus=failing checks'], 'failing checks'],
    [['--focus', 'x', '--json'], 'x']
  ])('reads look-around set %j as focus text', (focusArgs, focus) => {
    const paths = COMMAND_SPECS.map((spec) => spec.path)
    const parsed = parseArgs(['bot', 'look-around', 'set', ...focusArgs], paths, COMMAND_SPECS)

    expect(parsed.commandPath).toEqual(['bot', 'look-around', 'set'])
    expect(parsed.flags.get('focus')).toBe(focus)
    expect(() => validateCommandAndFlags(COMMAND_SPECS, parsed)).not.toThrow()
  })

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
