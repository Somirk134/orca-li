import { describe, expect, it } from 'vitest'
import {
  isNativeChatVisualFileName,
  parseNativeChatVisualDirectiveLine,
  withoutNativeChatVisualDirectiveLines,
  withoutPendingNativeChatVisualDirectiveTail
} from './native-chat-visual-directive'

describe('retained visual directives', () => {
  it('accepts scratch HTML basenames and refuses path and device targets', () => {
    expect(
      parseNativeChatVisualDirectiveLine('   ::orca-visual{file="chart.html" title="Usage"}\r\n')
    ).toEqual({ file: 'chart.html', title: 'Usage' })
    for (const file of [
      '../chart.html',
      'nested/chart.html',
      'nested\\chart.html',
      '/chart.html',
      'C:chart.html',
      '\\\\host\\chart.html',
      'chart.html:stream',
      'con.html',
      'LPT1.html',
      'com¹.html',
      'chart..html'
    ]) {
      expect(isNativeChatVisualFileName(file), file).toBe(false)
      expect(parseNativeChatVisualDirectiveLine(`::orca-visual{file="${file}"}`), file).toBeNull()
    }
    expect(
      parseNativeChatVisualDirectiveLine('::orca-visual{file="chart.html" file="other.html"}')
    ).toBeNull()
  })

  it('preserves fenced examples and bounds streaming-tail suppression', () => {
    const text = [
      'Before',
      '',
      '::orca-visual{file="chart.html"}',
      '',
      'After',
      '```text',
      '::orca-visual{file="example.html"}',
      '```'
    ].join('\n')
    expect(withoutNativeChatVisualDirectiveLines(text)).toBe(
      'Before\n\nAfter\n```text\n::orca-visual{file="example.html"}\n```'
    )
    expect(withoutPendingNativeChatVisualDirectiveTail('Before\n::orca-visual{file="ch')).toBe(
      'Before\n'
    )
    const oversized = `Before\n::orca-visual{file="${'x'.repeat(513)}`
    expect(withoutPendingNativeChatVisualDirectiveTail(oversized)).toBe(oversized)
    expect(withoutPendingNativeChatVisualDirectiveTail('Before\n    ::orca-visual{')).toBe(
      'Before\n    ::orca-visual{'
    )
  })
})
