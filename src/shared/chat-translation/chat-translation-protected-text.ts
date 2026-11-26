import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import type { Nodes } from 'mdast'
import { createNonSecureContextUuid } from '../identifiers/non-secure-context-uuid'

type ProtectedSpan = { start: number; end: number }

const markdown = unified().use(remarkParse).use(remarkGfm)
const protectedMarkdown = new Set([
  'code',
  'inlineCode',
  'link',
  'image',
  'definition',
  'html',
  'linkReference',
  'imageReference'
])

const technicalText =
  /["'](?:[A-Za-z]:[\\/]|(?:\.{1,2}|~)?\/)[^\r\n"']+["']|(?:https?:\/\/|[A-Za-z]:[\\/]|(?:\.{1,2}|~)?\/)[^\s<>"'`，。！？；：]+|\b(?:[\w-]+\.)+[A-Za-z][\w-]*\b|--[a-zA-Z][\w-]*|\$[A-Za-z_][\w]*|\b(?:[A-Za-z_][\w]*_[\w]*|[a-z]+(?:[A-Z][A-Za-z0-9]*)+|[A-Z][A-Z0-9_]+)\b/g

function collectMarkdownSpans(node: Nodes, spans: ProtectedSpan[]): void {
  const start = node.position?.start.offset
  const end = node.position?.end.offset
  if (protectedMarkdown.has(node.type) && start !== undefined && end !== undefined) {
    spans.push({ start, end })
    return
  }
  if ('children' in node) {
    for (const child of node.children) {
      collectMarkdownSpans(child, spans)
    }
  }
}

export function protectChatTranslationText(text: string): {
  text: string
  restore: (translated: string) => string
} {
  const spans: ProtectedSpan[] = []
  collectMarkdownSpans(markdown.parse(text), spans)
  for (const match of text.matchAll(technicalText)) {
    spans.push({ start: match.index, end: match.index + match[0].length })
  }
  spans.sort((left, right) => left.start - right.start || right.end - left.end)
  const prefix = `⟦ORCA-${createNonSecureContextUuid()}-`
  const protectedValues: { token: string; value: string }[] = []
  let cursor = 0
  let masked = ''
  for (const span of spans) {
    if (span.start < cursor) {
      continue
    }
    const token = `${prefix}${protectedValues.length}⟧`
    protectedValues.push({ token, value: text.slice(span.start, span.end) })
    masked += text.slice(cursor, span.start) + token
    cursor = span.end
  }
  masked += text.slice(cursor)
  return {
    text: masked,
    restore: (translated) => {
      let restored = translated
      for (const { token, value } of protectedValues) {
        const pieces = restored.split(token)
        if (pieces.length !== 2) {
          throw new Error('Translation changed protected content. Try again.')
        }
        restored = pieces[0] + value + pieces[1]
      }
      if (restored.includes(prefix)) {
        throw new Error('Translation changed protected content. Try again.')
      }
      return restored
    }
  }
}
