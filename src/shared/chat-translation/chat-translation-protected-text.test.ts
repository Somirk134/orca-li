import { describe, expect, it } from 'vitest'
import { protectChatTranslationText } from './chat-translation-protected-text'

describe('chat translation protected text', () => {
  it('round-trips executable syntax, links and paths byte for byte around translated prose', () => {
    const source = [
      '请检查 fooBar 和 USER_TOKEN，在 src/main.ts 中修复。',
      '读取 /Users/demo/project/file.ts 与 "C:\\Program Files\\Orca\\config.json"。',
      '文档 [接口说明](https://example.com/api?q=hello#usage) 和 https://example.org/path。',
      '执行 `pnpm test --maxWorkers=2`，保留 $HOME。',
      '```ts\r\nconst 原文 = "不要翻译"\r\n```',
      '[ref]: https://example.com/reference "原始标题"',
      '[链接][ref]'
    ].join('\n')
    const protectedText = protectChatTranslationText(source)
    expect(protectedText.text).not.toContain('USER_TOKEN')
    expect(protectedText.text).not.toContain('pnpm test')
    expect(protectedText.text).not.toContain('https://example.com')
    expect(protectedText.text).not.toContain('/Users/demo')
    expect(protectedText.text).not.toContain('C:\\Program Files')
    expect(protectedText.restore(protectedText.text)).toBe(source)
    expect(protectedText.restore(protectedText.text.replace('请检查', 'Please inspect'))).toBe(
      source.replace('请检查', 'Please inspect')
    )
  })

  it('rejects missing, duplicated and fabricated protected tokens', () => {
    const protectedText = protectChatTranslationText('检查 `rm -rf ~/example`。')
    const token = protectedText.text.match(/⟦ORCA-[^⟧]+⟧/)?.[0]
    expect(token).toBeDefined()
    expect(() => protectedText.restore('Run rm -rf ~/example.')).toThrow(
      'Translation changed protected content'
    )
    expect(() => protectedText.restore(protectedText.text + token)).toThrow(
      'Translation changed protected content'
    )
    expect(() =>
      protectedText.restore(protectedText.text + token?.replace(/-0⟧$/, '-99⟧'))
    ).toThrow('Translation changed protected content')
  })
})
