import type { PhrasingContent, Root, RootContent, Text } from 'mdast'

const HANGUL = /[가-힣]/u
const PUNCTUATION_OR_SPACE = /[\s\p{P}]/u
const PUNCTUATION_OR_SYMBOL = /[\p{P}\p{S}]/u
const SPANNABLE_TYPES = new Set(['text', 'inlineCode', 'emphasis', 'link', 'delete'])

/** CommonMark에서 닫는 구두점과 한글 조사 사이에 남은 강조만 복원한다. */
export function remarkKoreanStrong() {
  return (tree: Root, file: { value: unknown }) => {
    const source = String(file.value)
    // Pieces this plugin slices out of a literal text node are literal source text as well.
    const literalSlices = new WeakSet<Text>()
    const literalSlice = (value: string): Text => {
      const node: Text = { type: 'text', value }
      literalSlices.add(node)
      return node
    }
    // Decoded escapes/entities carry intentional literal meaning. Leave them intact.
    const isLiteralSource = (node: Text) => {
      if (literalSlices.has(node)) return true
      const start = node.position?.start.offset
      const end = node.position?.end.offset
      return start !== undefined && end !== undefined && source.slice(start, end) === node.value
    }
    const visit = (parent: { children: RootContent[] }) => {
      parent.children = parent.children.flatMap((node): RootContent[] => {
        // Link destinations, HTML, code and existing emphasis are never reparsed.
        if (node.type === 'strong' || node.type === 'emphasis') return [node]
        if ('children' in node) visit(node)
        if (node.type !== 'text' || !isLiteralSource(node)) return [node]

        const parts: RootContent[] = []
        let offset = 0
        const pattern = /\*\*([^\s*`\\][^*`\\\n]*[\p{P}\p{S}])\*\*(?=[가-힣])/gu
        for (const match of node.value.matchAll(pattern)) {
          const index = match.index
          if (index > 0 && !PUNCTUATION_OR_SPACE.test(node.value[index - 1])) continue
          if (index > offset) parts.push(literalSlice(node.value.slice(offset, index)))
          parts.push({ type: 'strong', children: [{ type: 'text', value: match[1] }] })
          offset = index + match[0].length
        }
        if (offset === 0) return [node]
        if (offset < node.value.length) parts.push(literalSlice(node.value.slice(offset)))
        return parts
      })
      parent.children = joinStrongAcrossInlineNodes(parent.children, isLiteralSource, literalSlice)
    }
    visit(tree)
  }
}

/**
 * `**B의 IP(`192.168.1.20`)**의`처럼 강조 안에 인라인 코드·링크가 있으면 여는 `**`와 닫는 `**`가
 * 서로 다른 텍스트 노드에 남는다. 닫는 `**` 앞이 구두점이거나 다른 인라인 노드이고 뒤가 한글일 때만 묶는다.
 */
function joinStrongAcrossInlineNodes(
  children: RootContent[],
  isLiteralSource: (node: Text) => boolean,
  literalSlice: (value: string) => Text,
): RootContent[] {
  const result: RootContent[] = []
  let index = 0
  while (index < children.length) {
    const opener = children[index]
    const open = opener.type === 'text' && isLiteralSource(opener) ? findOpening(opener.value) : -1
    const closing = open < 0 ? null : findClosing(children, index + 1, isLiteralSource)
    if (opener.type !== 'text' || open < 0 || closing === null) {
      result.push(opener)
      index += 1
      continue
    }
    const closer = children[closing.nodeIndex] as Text
    const inner: PhrasingContent[] = []
    const openedText = opener.value.slice(open + 2)
    if (openedText) inner.push({ type: 'text', value: openedText })
    inner.push(...(children.slice(index + 1, closing.nodeIndex) as PhrasingContent[]))
    const closedText = closer.value.slice(0, closing.offset)
    if (closedText) inner.push({ type: 'text', value: closedText })

    if (open > 0) result.push({ type: 'text', value: opener.value.slice(0, open) })
    result.push({ type: 'strong', children: inner })
    const rest = closer.value.slice(closing.offset + 2)
    index = closing.nodeIndex + 1
    if (rest) {
      // The remainder may open another span, so it is scanned again with the following siblings.
      children = [...children.slice(0, index - 1), literalSlice(rest), ...children.slice(index)]
      index -= 1
    }
  }
  return result
}

/** 마지막 `**`가 짝 없이 남아 있고, 앞이 공백·구두점·시작이며 뒤가 공백이 아닐 때 그 위치를 돌려준다. */
function findOpening(value: string) {
  const open = value.lastIndexOf('**')
  if (open < 0 || (value.slice(0, open).split('**').length - 1) % 2 !== 0) return -1
  const before = open === 0 ? ' ' : value[open - 1]
  const after = value[open + 2]
  // A delimiter at the very end opens onto the next inline node (`**` + inline code or link).
  if (!PUNCTUATION_OR_SPACE.test(before) || (after !== undefined && /\s|\*/u.test(after))) return -1
  return open
}

function findClosing(children: RootContent[], from: number, isLiteralSource: (node: Text) => boolean) {
  for (let nodeIndex = from; nodeIndex < children.length; nodeIndex += 1) {
    const node = children[nodeIndex]
    if (!SPANNABLE_TYPES.has(node.type)) return null
    if (node.type !== 'text') continue
    if (!isLiteralSource(node)) return null
    const offset = node.value.indexOf('**')
    if (offset < 0) continue
    const before = node.value[offset - 1]
    const after = node.value[offset + 2]
    const closesAfterPunctuationOrNode = offset === 0 || PUNCTUATION_OR_SYMBOL.test(before)
    if (closesAfterPunctuationOrNode && after !== undefined && HANGUL.test(after)) return { nodeIndex, offset }
    return null
  }
  return null
}
