import type {
  ParseIssue,
  ParseResult,
  ParseStats,
  ParsedQuestion,
  QuestionOption,
  QuestionType,
} from '../../types'
import { questionKeyOf } from '../utils'
import { cleanParagraph, normalizeText, tidyStem, type SourceLine } from './normalize'
import {
  countBlanks,
  countParenBlanks,
  inferQuestionType,
  normalizeJudge,
  splitAnswerLetters,
  splitBlanks,
} from './classify'

type Zone = 'stem' | 'options' | 'answer' | 'explanation'

interface Section {
  type: QuestionType
  multiple: boolean
  indeterminate: boolean
  title: string
}

interface Draft {
  number: number
  type?: QuestionType
  explicit: boolean
  multiple: boolean
  indeterminate: boolean
  content: string[]
  options: QuestionOption[]
  answer: string[]
  explanation: string[]
  zone: Zone
  startLine: number
  raw: string[]
  extras: string[]
}

const HEADER_WORDS: Array<{
  re: RegExp
  type: QuestionType
  multiple?: boolean
  indeterminate?: boolean
}> = [
  { re: /^不定项选择题?$/, type: 'choice', multiple: true, indeterminate: true },
  { re: /^多项选择题?$/, type: 'choice', multiple: true },
  { re: /^多选(题)?$/, type: 'choice', multiple: true },
  { re: /^单项选择题?$/, type: 'choice', multiple: false },
  { re: /^单选(题)?$/, type: 'choice', multiple: false },
  { re: /^选择题?$/, type: 'choice', multiple: false },
  { re: /^填空题?$/, type: 'fill' },
  { re: /^判断题?$/, type: 'judge' },
  { re: /^名词解释(题)?$/, type: 'term' },
  { re: /^(简答|论述|计算|案例分析|综合|分析|材料)(题)?$/, type: 'short' },
]

const HEADER_PREFIX =
  /^(?:[一二三四五六七八九十百]+\s*[、.．]|第\s*(?:[一二三四五六七八九十百]+|\d{1,2})\s*(?:部分|大题|题)?|[（(]\s*[一二三四五六七八九十百]+\s*[）)])\s*/

const OPTION_RE = /^([A-Ha-h])\s*[.、．)）:：]\s*(.*)$/
const OPTION_PAREN_RE = /^[（(]\s*([A-Ha-h])\s*[）)]\s*[.、．:：]?\s*(.*)$/
const OPTION_SPACE_RE = /^([A-Ha-h])[ \t]+(\S.*)$/
const CIRCLED_LABEL: Record<string, string> = {
  '①': 'A',
  '②': 'B',
  '③': 'C',
  '④': 'D',
  '⑤': 'E',
  '⑥': 'F',
  '⑦': 'G',
  '⑧': 'H',
}
const CIRCLED_OPTION_RE = /^([①②③④⑤⑥⑦⑧])\s*[.、．:：)）]?\s*(.*)$/
const ANSWER_PATTERNS = [
  /^【\s*(?:参考|正确|标准)?答案\s*】\s*[:：]?\s*(.*)$/,
  /^(?:参考|正确|标准)?答案\s*[:：]\s*(.*)$/,
  /^(?:参考|正确|标准)?答案\s*$/,
  /^(?:参考|正确|标准)?答案\s*(?:是|为)\s*[:：]?\s*(.*)$/,
  /^答\s*[:：]\s*(.*)$/,
  /^(?:参考|正确|标准)?答案\s+([A-Ha-h]{1,8}|对|错|正确|错误|√|×|✓|✗)\s*$/,
]
const EXPLAIN_PATTERNS = [
  /^【\s*(?:答案)?解析\s*】\s*[:：]?\s*(.*)$/,
  /^【\s*分析\s*】\s*[:：]?\s*(.*)$/,
  /^(?:答案)?解析\s*[:：]\s*(.*)$/,
  /^(?:答案)?解析\s*$/,
  /^分析\s*[:：]\s*(.*)$/,
]
const KEY_HEADER = /^(?:参考|标准)?答案(?:与|及|和)?(?:解析|详解)?(?:汇总|速查|表|清单)?$/
/** 文末答案区里「1.【答案】B」这类带题号的条目 */
const ANSWER_ENTRY_RE =
  /^(\d{1,3})\s*[.、．:：)）]?\s*(?:【\s*(?:参考|正确|标准)?答案\s*】|(?:参考|正确|标准)?答案\s*[:：])\s*(.*)$/
/** 「1-5 BDACA」这种按区间排列的答案表 */
const ANSWER_RANGE_SOURCE = String.raw`(\d{1,3})\s*[-—–~～至]\s*(\d{1,3})\s*[:：.、]?\s*([A-Ha-h]{1,20})(?![A-Za-z])`
/** 「1.B 2.D」这种成对排列的答案表 */
const ANSWER_PAIR_SOURCE = String.raw`(\d{1,3})\s*[.、．:：)）]?\s*([A-Ha-h]{1,8}|正确|错误|对|错|√|×|✓|✗)(?![A-Za-z])`
const INLINE_EXPLAIN_RE = /【\s*(?:答案)?解析\s*】|(?:答案|试题)?(?:解析|分析)\s*[:：]/

interface AnswerKeyStore {
  answers: Map<number, string[]>
  explanations: Map<number, string[]>
}

interface AnswerKeyState {
  lastNumber: number | null
  pendingAnswer: number | null
  pendingNumbers: number[] | null
  inExplanation: boolean
}

function matchPatterns(text: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) return (match[1] ?? '').trim()
  }
  return null
}

function isAnswerKeyHeader(text: string, hasCurrent: boolean): boolean {
  const compact = text.replace(/\s+/g, '')
  if (!KEY_HEADER.test(compact)) return false
  return !(compact === '答案' && hasCurrent)
}

function joinFragment(a: string, b: string): string {
  if (!a) return b
  if (!b) return a
  const cjk = /[\u4e00-\u9fff]$/.test(a) && /^[\u4e00-\u9fff]/.test(b)
  return cjk ? a + b : `${a} ${b}`
}

/** 拆出同一行里的「答案 + 解析」，兼容「答案：B（解析：…）」写法 */
function splitAnswerAndExplanation(raw: string): { answer: string; explanation: string } {
  const text = raw.trim()
  const match = text.match(INLINE_EXPLAIN_RE)
  if (!match || match.index === undefined) return { answer: text, explanation: '' }
  const answer = text
    .slice(0, match.index)
    .trim()
    .replace(/[（(【[]\s*$/, '')
    .trim()
  const explanation = text
    .slice(match.index + match[0].length)
    .trim()
    .replace(/^[）)】\]]\s*/, '')
    .replace(/\s*[（(【[]\s*$/, '')
    .replace(/\s*[）)】\]]\s*$/, '')
    .trim()
  return { answer, explanation }
}

function pushKeyValue(map: Map<number, string[]>, number: number, value: string): void {
  const trimmed = value.trim()
  if (!trimmed) return
  const list = map.get(number)
  if (list) list.push(trimmed)
  else map.set(number, [trimmed])
}

function takeKeyValue(map: Map<number, string[]>, number: number): string | undefined {
  const list = map.get(number)
  if (!list || list.length === 0) return undefined
  return list.shift()
}

function collectAnswerPairs(text: string): Array<{ number: number; value: string }> {
  const pattern = new RegExp(ANSWER_PAIR_SOURCE, 'g')
  const pairs: Array<{ number: number; value: string }> = []
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text))) {
    const number = Number(match[1])
    if (number < 1 || number > 500) continue
    pairs.push({ number, value: match[2] })
  }
  return pairs
}

/** 严格匹配「1-5 BDACA」，区间长度和字母数量必须一致 */
function parseAnswerRanges(text: string, store: AnswerKeyStore): number | null {
  const pattern = new RegExp(ANSWER_RANGE_SOURCE, 'g')
  const matches = [...text.matchAll(pattern)]
  if (matches.length === 0) return null
  const parsed: Array<{ start: number; letters: string }> = []
  for (const match of matches) {
    const start = Number(match[1])
    const end = Number(match[2])
    const letters = match[3].toUpperCase()
    if (start < 1 || end > 500 || end < start || end - start + 1 !== letters.length) return null
    parsed.push({ start, letters })
  }
  let last = 0
  for (const item of parsed) {
    for (let index = 0; index < item.letters.length; index += 1) {
      pushKeyValue(store.answers, item.start + index, item.letters[index])
    }
    last = Math.max(last, item.start + item.letters.length - 1)
  }
  return last
}

/** 整行都是答案对时才当作答案表，避免把题干误判成答案 */
function parseAnswerPairLine(text: string, store: AnswerKeyStore, minimum: number): number | null {
  const pairs = collectAnswerPairs(text)
  if (pairs.length < minimum) return null
  const stripped = text.replace(new RegExp(ANSWER_PAIR_SOURCE, 'g'), '')
  if (!/^[\s,，;；、.．:：\-—–()（）【】[\]]*$/.test(stripped)) return null
  let last = 0
  for (const pair of pairs) {
    pushKeyValue(store.answers, pair.number, pair.value)
    last = Math.max(last, pair.number)
  }
  return last
}

function parseAnswerTableLine(text: string, store: AnswerKeyStore): number | null {
  const rangeLast = parseAnswerRanges(text, store)
  if (rangeLast !== null) return rangeLast
  return parseAnswerPairLine(text, store, 2)
}

function parseAnswerKeyEntry(text: string, store: AnswerKeyStore): { number: number; empty: boolean } | null {
  const match = text.match(ANSWER_ENTRY_RE)
  if (!match) return null
  const number = Number(match[1])
  const { answer, explanation } = splitAnswerAndExplanation(match[2] ?? '')
  if (answer) pushKeyValue(store.answers, number, answer)
  if (explanation) pushKeyValue(store.explanations, number, explanation)
  return { number, empty: !answer }
}

function isAnswerToken(text: string): boolean {
  const compact = text.replace(/[\s。.，,；;：:（）()【】[\]]/g, '')
  if (!compact) return false
  if (/^[A-Ha-h]{1,8}$/.test(compact)) return true
  return /^(?:正确|错误|对|错|√|×|✓|✗|是|否)$/.test(compact)
}

/** 「1 2 3 4 5」这种只有题号的一行（PDF 表格常见） */
function parseNumbersOnly(text: string): number[] | null {
  const tokens = text.split(/[\s,，、;；]+/).filter(Boolean)
  if (tokens.length < 2) return null
  if (!tokens.every((token) => /^\d{1,3}$/.test(token))) return null
  const numbers = tokens.map(Number)
  if (numbers.some((number) => number < 1 || number > 500)) return null
  return numbers
}

/** 「B A C D A」这种只有答案的一行 */
function parseAnswerTokensOnly(text: string): string[] | null {
  const tokens = text.split(/[\s,，、;；]+/).filter(Boolean)
  if (tokens.length === 0) return null
  if (!tokens.every((token) => isAnswerToken(token))) return null
  return tokens
}

type AnswerKeyLineKind = 'consumed' | 'question' | 'none'

function handleAnswerKeyLine(
  text: string,
  store: AnswerKeyStore,
  state: AnswerKeyState,
): AnswerKeyLineKind {
  const entry = parseAnswerKeyEntry(text, store)
  if (entry) {
    state.lastNumber = entry.number
    state.pendingAnswer = entry.empty ? entry.number : null
    state.inExplanation = false
    return 'consumed'
  }

  const rangeLast = parseAnswerRanges(text, store)
  if (rangeLast !== null) {
    state.lastNumber = rangeLast
    state.pendingAnswer = null
    state.inExplanation = false
    return 'consumed'
  }

  const pairLast = parseAnswerPairLine(text, store, 1)
  if (pairLast !== null) {
    state.lastNumber = pairLast
    state.pendingAnswer = null
    state.inExplanation = false
    return 'consumed'
  }

  const explainValue = matchPatterns(text, EXPLAIN_PATTERNS)
  if (explainValue !== null) {
    if (state.lastNumber !== null && explainValue) {
      pushKeyValue(store.explanations, state.lastNumber, explainValue)
    }
    state.inExplanation = true
    return 'consumed'
  }

  // 两行式答案表：上一行题号，下一行答案
  if (state.pendingNumbers) {
    const tokens = parseAnswerTokensOnly(text)
    if (tokens && tokens.length === state.pendingNumbers.length) {
      state.pendingNumbers.forEach((number, index) => {
        pushKeyValue(store.answers, number, tokens[index])
      })
      state.lastNumber = Math.max(...state.pendingNumbers)
      state.pendingNumbers = null
      state.inExplanation = false
      return 'consumed'
    }
    state.pendingNumbers = null
  }

  const numbersOnly = parseNumbersOnly(text)
  if (numbersOnly) {
    state.pendingNumbers = numbersOnly
    state.pendingAnswer = null
    state.inExplanation = false
    return 'consumed'
  }

  if (state.pendingAnswer !== null && isAnswerToken(text)) {
    pushKeyValue(store.answers, state.pendingAnswer, text.trim())
    state.lastNumber = state.pendingAnswer
    state.pendingAnswer = null
    return 'consumed'
  }

  if (state.inExplanation && state.lastNumber !== null && !matchQuestionStart(text)) {
    pushKeyValue(store.explanations, state.lastNumber, text)
    return 'consumed'
  }

  if (matchQuestionStart(text)) return 'question'
  return 'none'
}

export function detectSection(text: string): Section | null {
  const t = text.trim()
  if (!t || t.length > 60) return null
  if (/[?？]$/.test(t)) return null

  let body = t.replace(/^[【[]\s*/, '').replace(/\s*[】\]]$/, '').trim()
  body = body.replace(HEADER_PREFIX, '').trim()
  let arabic = false
  const num = body.match(/^(\d{1,3})\s*[.、．)）]\s*/)
  if (num) {
    arabic = true
    body = body.slice(num[0].length).trim()
  }

  body = body.replace(/^[【[]\s*/, '').replace(/\s*[】\]]$/, '')
  body = body.replace(/^[\s:：、.．]+/, '')

  let extra = ''
  const paren = body.match(/^(.*?)[（(]([^）)]*)[）)]\s*[:：]?\s*$/)
  if (paren) {
    body = paren[1].trim()
    extra = paren[2].trim()
  }
  body = body.replace(/[:：]\s*$/, '').trim()

  const word = HEADER_WORDS.find((item) => item.re.test(body))
  if (!word) return null

  if (arabic && !extra && /[（(]\s*[）)]/.test(t)) return null
  if (extra.length > 30) return null

  return {
    type: word.type,
    multiple: !!word.multiple,
    indeterminate: !!word.indeterminate,
    title: t,
  }
}

function matchQuestionStart(text: string): { number: number; rest: string } | null {
  let match = text.match(/^(?:第\s*)?(\d{1,3})\s*[.、．)）](?!\d)\s*(.*)$/)
  if (!match) match = text.match(/^第\s*(\d{1,3})\s*题\s*[.、．:：)）]?\s*(.*)$/)
  if (!match) match = text.match(/^[（(]\s*(\d{1,3})\s*[）)]\s*(.*)$/)
  if (!match) match = text.match(/^【\s*(\d{1,3})\s*】\s*(.*)$/)
  if (!match) return null

  const number = Number(match[1])
  const rest = (match[2] ?? '').trim()
  if (!rest) {
    // 纯题号行单独成行（PDF 分栏/换行常见），题干从下一行读取。
    // 页码等噪声已在 normalize 阶段过滤，这里只放行合法题号。
    if (number >= 1 && number <= 500) return { number, rest: '' }
    return null
  }
  if (number < 1 || number > 500) return null
  if (/^[A-Ha-h]\s*[.、．)）]/.test(rest)) return null
  return { number, rest }
}

/** 兼容「一、单项选择题 1. 题干」这种分区与题目写在同一行的情况 */
const EMBEDDED_QUESTION_RE =
  /^(.{2,60}?)\s*((?:第\s*)?\d{1,3}\s*[.、．)）]\s*\S[\s\S]*)$/

function matchEmbeddedQuestion(
  text: string,
): { section: Section; start: { number: number; rest: string } } | null {
  const match = text.match(EMBEDDED_QUESTION_RE)
  if (!match) return null
  const section = detectSection(match[1])
  if (!section) return null
  const start = matchQuestionStart(match[2])
  if (!start) return null
  return { section, start }
}

function parseOptionLine(text: string): QuestionOption[] | null {
  const circled = text.match(CIRCLED_OPTION_RE)
  if (circled) {
    const parts = text.split(/(?=[①②③④⑤⑥⑦⑧])/).filter(Boolean)
    const options: QuestionOption[] = []
    for (const part of parts) {
      const match = part.match(CIRCLED_OPTION_RE)
      if (match) options.push({ label: CIRCLED_LABEL[match[1]], content: match[2].trim() })
    }
    if (options.length) return options
  }

  const spacedStyle =
    !OPTION_RE.test(text) && !OPTION_PAREN_RE.test(text) && !CIRCLED_OPTION_RE.test(text)
  const first = text.match(OPTION_PAREN_RE) ?? text.match(OPTION_RE) ?? text.match(OPTION_SPACE_RE)
  if (!first) return null
  const label = first[1].toUpperCase()
  const rest = first[2] ?? ''
  let parts = rest.split(/\s+(?=[A-H][.、．)）:：]\s*)/)
  if (parts.length === 1) {
    const fallback = rest.split(/(?=[B-H][.、．)）:：]\s*)/)
    if (fallback.length > 1) parts = fallback
  }
  if (parts.length === 1 && spacedStyle) {
    const spaced = rest.split(/\s+(?=[B-H](?:\s|$))/)
    if (spaced.length > 1) parts = spaced
  }
  const options: QuestionOption[] = [{ label, content: (parts[0] ?? '').trim() }]
  for (const part of parts.slice(1)) {
    const match = part.match(/^([A-H])\s*[.、．)）:：]\s*(.*)$/) ?? part.match(/^([A-H])\s+(.*)$/)
    if (match) options.push({ label: match[1].toUpperCase(), content: match[2].trim() })
  }
  return options
}

function newDraft(number: number, line: SourceLine, section: Section | null): Draft {
  return {
    number,
    type: section?.type,
    explicit: !!section,
    multiple: section?.multiple ?? false,
    indeterminate: section?.indeterminate ?? false,
    content: [],
    options: [],
    answer: [],
    explanation: [],
    zone: 'stem',
    startLine: line.line,
    raw: [line.text],
    extras: [],
  }
}

function applyInline(draft: Draft, text: string): void {
  const answerMatch = text.match(
    /^(.*?)((?:【\s*(?:参考|正确|标准)?答案\s*】|(?:参考|正确|标准)?答案\s*[:：]).*)$/,
  )
  if (answerMatch && answerMatch[1].trim()) {
    splitStemOptions(draft, answerMatch[1].trim())
    const answerText = answerMatch[2].trim()
    applyLine(draft, { text: answerText, raw: answerText, line: draft.startLine, blank: false })
    return
  }
  splitStemOptions(draft, text)
}

function splitStemOptions(draft: Draft, text: string): void {
  const inline = text.match(/^(.*?[（(]\s*[）)])\s*([A-H]\s*[.、．)）:：]\s*[\s\S]*)$/)
  if (inline) {
    const options = parseOptionLine(inline[2].trim())
    if (options) {
      const stem = inline[1].trim()
      if (stem) draft.content.push(stem)
      draft.zone = 'options'
      draft.options.push(...options)
      return
    }
  }
  const circledIndex = text.search(/[①②③④⑤⑥⑦⑧]/)
  if (circledIndex > 0) {
    const markers = text.match(/[①②③④⑤⑥⑦⑧]/g)
    if (markers && markers.length >= 2) {
      const stem = text.slice(0, circledIndex).trim()
      if (stem) draft.content.push(stem)
      const options = parseOptionLine(text.slice(circledIndex))
      if (options) {
        draft.zone = 'options'
        draft.options.push(...options)
        return
      }
    }
  }
  const index = text.search(/\s+(?=[A-H]\s*[.、．)）:：]\s*)/)
  if (index <= 0) {
    if (text) draft.content.push(text)
    return
  }
  const stem = text.slice(0, index).trim()
  const rest = text.slice(index).trim()
  if (stem) draft.content.push(stem)
  const options = parseOptionLine(rest)
  if (options) {
    draft.zone = 'options'
    draft.options.push(...options)
  } else if (rest) {
    draft.content.push(rest)
  }
}

function splitEmbeddedCaseBlock(text: string): { before: string; after: string } | null {
  // Some sources append case/material blocks after an explanation on the same line, e.g.
  // "解析：...。【2025 不定项选择题】..." which would otherwise be swallowed.
  const m = text.match(/[。！？.!?；;]\s*(?=(?:【[^】]{0,40}(?:不定项选择题|案例分析题|材料题|综合题)】))/)
  if (!m || m.index === undefined) return null
  const cut = m.index + m[0].length - (m[0].length - m[0].trimStart().length)
  const before = text.slice(0, cut).trim()
  const after = text.slice(cut).trim()
  if (!before || !after) return null
  return { before, after }
}

function applyLine(draft: Draft, line: SourceLine): void {
  const text = line.text
  draft.raw.push(text)

  const answerValue = matchPatterns(text, ANSWER_PATTERNS)
  if (answerValue !== null) {
    draft.zone = 'answer'
    if (answerValue) {
      const { answer, explanation } = splitAnswerAndExplanation(answerValue)
      if (answer) {
        const split = splitEmbeddedCaseBlock(answer)
        if (split) {
          draft.answer.push(split.before)
          draft.zone = 'explanation'
          draft.extras.push(split.after)
        } else {
          draft.answer.push(answer)
        }
      }
      if (explanation) {
        draft.zone = 'explanation'
        const split = splitEmbeddedCaseBlock(explanation)
        if (split) {
          draft.explanation.push(split.before)
          draft.extras.push(split.after)
        } else {
          draft.explanation.push(explanation)
        }
      }
    }
    return
  }

  const explainValue = matchPatterns(text, EXPLAIN_PATTERNS)
  if (explainValue !== null) {
    draft.zone = 'explanation'
    if (explainValue) {
      const split = splitEmbeddedCaseBlock(explainValue)
      if (split) {
        draft.explanation.push(split.before)
        draft.extras.push(split.after)
      } else {
        draft.explanation.push(explainValue)
      }
    }
    return
  }

  // 选项和答案挤在同一行：「D. 以上都是 答案：D」
  const inlineAnswer = text.match(
    /^(.+?)\s*((?:【\s*(?:参考|正确|标准)?答案\s*】|(?:参考|正确|标准)?答案\s*[:：]).+)$/,
  )
  if (inlineAnswer && (draft.zone === 'stem' || draft.zone === 'options')) {
    const head = inlineAnswer[1].trim()
    const options = head ? parseOptionLine(head) : null
    if (options) {
      draft.zone = 'options'
      draft.options.push(...options)
      const answerText = inlineAnswer[2].trim()
      applyLine(draft, { ...line, text: answerText, raw: answerText })
      return
    }
  }

  if (draft.zone === 'stem' || draft.zone === 'options') {
    const options = parseOptionLine(text)
    if (options) {
      draft.zone = 'options'
      draft.options.push(...options)
      return
    }
  }

  if (draft.zone === 'stem') {
    draft.content.push(text)
  } else if (draft.zone === 'options') {
    const last = draft.options[draft.options.length - 1]
    if (last) last.content = joinFragment(last.content, text)
    else draft.content.push(text)
  } else if (draft.zone === 'answer') {
    draft.answer.push(text)
  } else {
    draft.explanation.push(text)
  }
}

function normalizeOptions(options: QuestionOption[]): QuestionOption[] {
  const seen = new Set<string>()
  const result: QuestionOption[] = []
  for (const option of options) {
    const label = option.label.trim().toUpperCase()
    if (!label || seen.has(label)) continue
    seen.add(label)
    result.push({ label, content: option.content.trim() })
  }
  return result.sort((a, b) => a.label.localeCompare(b.label))
}

/** 有些文档答案写选项内容而不是字母，这里反查回字母 */
function matchAnswerToOptions(answer: string, options: QuestionOption[]): string[] {
  const key = questionKeyOf(answer)
  if (!key) return []
  const exact = options.filter((option) => questionKeyOf(option.content) === key)
  if (exact.length === 1) return [exact[0].label]
  const contained = options.filter((option) => {
    const contentKey = questionKeyOf(option.content)
    return contentKey.length >= 2 && key.includes(contentKey)
  })
  if (contained.length === 1) return [contained[0].label]
  return []
}

function extractJudgeFromContent(content: string): '对' | '错' | null {
  const match = content.match(/[（(]\s*([√×✓✗对错TF])\s*[）)]/)
  if (!match) return null
  return normalizeJudge(match[1])
}

function buildQuestion(draft: Draft): ParsedQuestion | null {
  let content = tidyStem(cleanParagraph(draft.content))
  const options = normalizeOptions(draft.options)
  let answer = cleanParagraph(draft.answer)
  const explanation = cleanParagraph(draft.explanation)
  const issues: ParseIssue[] = []

  if (!content && options.length === 0) return null

  let type = draft.type
  let multiple = draft.multiple
  let indeterminate = draft.indeterminate
  let inferredScore = 1
  let fillMarkers = 0

  if (!type) {
    const inferred = inferQuestionType({ content, options, answer })
    type = inferred.type
    multiple = inferred.multiple
    indeterminate = false
    inferredScore = inferred.score
  }

  const judgeOptions =
    options.length === 2 &&
    options.every((option) => /^(对|错|正确|错误|是|否|√|×|✓|✗)$/i.test(option.content))

  if (type === 'choice') {
    let letters = splitAnswerLetters(answer)
    let matchedFromText = false
    if (!letters.length && answer) {
      letters = matchAnswerToOptions(answer, options)
      matchedFromText = letters.length > 0
    }
    if (letters.length) {
      answer = letters.join('')
      if (matchedFromText) {
        issues.push({ field: 'answer', severity: 'info', message: '答案按选项内容匹配为字母' })
      }
      const labels = new Set(options.map((option) => option.label))
      const missing = letters.filter((letter) => !labels.has(letter))
      if (options.length === 0) {
        issues.push({ field: 'options', severity: 'error', message: '识别为选择题，但没有解析到选项' })
      } else if (missing.length) {
        issues.push({
          field: 'answer',
          severity: 'warning',
          message: `答案 ${missing.join('')} 不在选项中`,
        })
      }
      if (letters.length > 1) {
        if (!multiple) {
          multiple = true
          if (draft.explicit) {
            issues.push({
              field: 'type',
              severity: 'warning',
              message: '答案包含多个字母，已按多选处理',
            })
          }
        }
      } else if (multiple && draft.explicit && !indeterminate) {
        issues.push({ field: 'type', severity: 'info', message: '标记为多选，但答案只有 1 个字母' })
      }
    } else if (answer) {
      issues.push({ field: 'answer', severity: 'warning', message: '选择题答案不是 A–H 选项字母' })
    }
  } else if (type === 'judge') {
    let normalized = normalizeJudge(answer)
    if (!normalized && judgeOptions) {
      const letters = splitAnswerLetters(answer)
      if (letters.length === 1) {
        const option = options.find((item) => item.label === letters[0])
        if (option) normalized = normalizeJudge(option.content)
      }
    }
    if (!normalized) {
      const leading = content.match(/^[（(]\s*([√×✓✗])\s*[）)]\s*/)
      if (leading) {
        normalized = normalizeJudge(leading[1])
        content = content.slice(leading[0].length).trim()
      }
    }
    if (!normalized) normalized = extractJudgeFromContent(content)
    if (!normalized) {
      const trailing = content.match(/([√×✓✗])\s*$/)
      if (trailing && trailing.index !== undefined) {
        normalized = normalizeJudge(trailing[1])
        content = content.slice(0, trailing.index).trim()
      }
    }
    if (normalized) {
      answer = normalized
      if (judgeOptions) options.splice(0, options.length)
    } else if (answer) {
      issues.push({ field: 'answer', severity: 'error', message: '判断题答案无法识别为对/错' })
    }
  } else if (type === 'fill') {
    fillMarkers = countBlanks(content) + countParenBlanks(content)
    const blanks = splitBlanks(answer, content, fillMarkers)
    if (blanks.length) {
      answer = blanks.join('|')
      if (fillMarkers > 0 && fillMarkers !== blanks.length) {
        issues.push({
          field: 'answer',
          severity: 'warning',
          message: `题干有 ${fillMarkers} 个空位，答案给出 ${blanks.length} 个`,
        })
      }
    }
  }

  if (!answer) {
    issues.push({ field: 'answer', severity: 'error', message: '缺少答案，已标记为待补充' })
  }
  if (type === 'choice' && options.length < 2 && options.length > 0) {
    issues.push({ field: 'options', severity: 'error', message: `只有 ${options.length} 个选项` })
  }
  if (type === 'choice' && options.some((option) => !option.content)) {
    issues.push({ field: 'options', severity: 'warning', message: '存在空选项' })
  }
  if (content.length <= 2) {
    issues.push({ field: 'content', severity: 'warning', message: '题干过短' })
  }

  let confidence = 1
  for (const issue of issues) {
    if (issue.severity === 'error') confidence -= 0.4
    else if (issue.severity === 'warning') confidence -= 0.15
    else confidence -= 0.05
  }
  if (!draft.explicit && inferredScore < 0.5) confidence -= 0.15
  confidence = Math.max(0, Math.min(1, Number(confidence.toFixed(2))))

  const blankCount =
    type === 'fill'
      ? Math.max(fillMarkers, splitBlanks(answer, content, fillMarkers).length, 1)
      : 0

  return {
    type,
    multiple: type === 'choice' ? multiple || indeterminate : false,
    indeterminate: type === 'choice' && indeterminate,
    content,
    options,
    answer,
    explanation,
    blankCount,
    confidence,
    issues,
    raw: draft.raw.join('\n').trim(),
    line: draft.startLine,
  }
}

function isTitleCandidate(text: string): boolean {
  if (text.length > 40) return false
  if (/^(?:[一二三四五六七八九十]+\s*[、.．]|\d+\s*[.、．)）])/.test(text)) return false
  if (/[。；;]$/.test(text)) return false
  if (/[（(]\s*[）)]\s*$/.test(text) || /_{2,}/.test(text)) return false
  // 说明性行（考试时间、分值、注意事项）不当标题
  if (/[:：]/.test(text)) return false
  if (/(时间|分钟|分值|满分|注意事项|考试要求|答题说明)/.test(text)) return false
  return /复习|试题|试卷|练习|题库|期末|考试|单元|章节|测验|作业|习题|真题|模拟/.test(text) ||
    (text.length <= 20 && !/[，,]/.test(text))
}

function splitBlocks(lines: SourceLine[]): SourceLine[][] {
  const blocks: SourceLine[][] = []
  let current: SourceLine[] = []
  for (const line of lines) {
    if (line.blank) {
      if (current.length) {
        blocks.push(current)
        current = []
      }
    } else {
      current.push(line)
    }
  }
  if (current.length) blocks.push(current)
  return blocks
}

function emptyStats(): ParseStats {
  return {
    total: 0,
    byType: { choice: 0, fill: 0, judge: 0, short: 0, term: 0 },
    multipleCount: 0,
    warnings: 0,
    lowConfidence: 0,
    unparsed: 0,
  }
}

export function parseText(raw: string, options: { title?: string } = {}): ParseResult {
  const startedAt = Date.now()
  const lines = normalizeText(raw)
  const drafts: Draft[] = []
  const unparsed: string[] = []
  const warnings: string[] = []
  const answerKey: AnswerKeyStore = { answers: new Map(), explanations: new Map() }
  const keyState: AnswerKeyState = {
    lastNumber: null,
    pendingAnswer: null,
    pendingNumbers: null,
    inExplanation: false,
  }

  let section: Section | null = null
  let current: Draft | null = null
  let title = options.title
  let titleLocked = !!options.title
  let inAnswerKey = false

  const flush = () => {
    if (!current) return
    drafts.push(current)
    current = null
  }

  const beginDraft = (start: { number: number; rest: string }, line: SourceLine): Draft => {
    flush()
    const draft = newDraft(start.number, line, section)
    if (start.rest) applyInline(draft, start.rest)
    return draft
  }

  for (const line of lines) {
    if (line.blank) {
      if (current && current.zone !== 'options') {
        current.raw.push('')
        if (current.zone === 'stem') current.content.push('')
        else if (current.zone === 'answer') current.answer.push('')
        else if (current.zone === 'explanation') current.explanation.push('')
      }
      continue
    }

    if (!inAnswerKey && isAnswerKeyHeader(line.text, !!current)) {
      inAnswerKey = true
      keyState.lastNumber = null
      keyState.pendingAnswer = null
      keyState.pendingNumbers = null
      keyState.inExplanation = false
      flush()
      continue
    }

    if (inAnswerKey) {
      const kind = handleAnswerKeyLine(line.text, answerKey, keyState)
      if (kind === 'consumed') continue
      if (kind === 'none') {
        const nextSection = detectSection(line.text)
        if (nextSection) {
          inAnswerKey = false
          section = nextSection
          continue
        }
        if (/^(?:参考)?答案/.test(line.text)) continue
        unparsed.push(line.text)
        continue
      }
      // 答案区后面又出现题干时，回到正常解析
      inAnswerKey = false
    }

    const nextSection = detectSection(line.text)
    if (nextSection) {
      flush()
      section = nextSection
      continue
    }

    const embedded = matchEmbeddedQuestion(line.text)
    if (embedded) {
      section = embedded.section
      current = beginDraft(embedded.start, line)
      continue
    }

    // 文末没有「参考答案」标题的答案表：整行都是「题号 + 答案」时才收录，
    // 必须放在题号识别之前，避免「1.B 2.D」被当成一道题。
    if ((current || drafts.length > 0) && parseAnswerTableLine(line.text, answerKey) !== null) {
      flush()
      continue
    }

    // 「答案：1.A 2.B」这种把整张答案表写在一行的情况
    if (current || drafts.length > 0) {
      const compactTable = line.text.match(/^(?:参考|正确|标准)?答案\s*[:：]\s*(.+)$/)
      if (compactTable && parseAnswerTableLine(compactTable[1], answerKey) !== null) {
        flush()
        continue
      }
    }

    // 答案/解析里常用「（1）…」分点，不要当成新题。
    // 显式简答/名词解释分区里一律当分点；其余分区只有编号不大于当前题号时才当分点，
    // 避免把用「（2）」编号的下一道题吞进上一题答案。
    const parenPoint = current && line.text.match(/^[（(]\s*(\d{1,3})\s*[）)]/)
    if (
      parenPoint &&
      current &&
      (current.zone === 'answer' || current.zone === 'explanation') &&
      (current.type === 'short' ||
        current.type === 'term' ||
        Number(parenPoint[1]) <= current.number)
    ) {
      if (current.zone === 'explanation') current.explanation.push(line.text)
      else current.answer.push(line.text)
      continue
    }

    const start = matchQuestionStart(line.text)
    if (start) {
      current = beginDraft(start, line)
      continue
    }

    if (!current) {
      if (!titleLocked && isTitleCandidate(line.text)) {
        title = line.text
        titleLocked = true
      } else {
        unparsed.push(line.text)
      }
      continue
    }

    applyLine(current, line)
  }
  flush()

  if (drafts.length === 0) {
    const blocks = splitBlocks(lines)
    for (const block of blocks) {
      const first = block[0]
      if (!first) continue
      const header = detectSection(first.text)
      if (header) continue
      const draft = newDraft(0, first, null)
      draft.content = []
      applyInline(draft, first.text)
      for (const line of block.slice(1)) applyLine(draft, line)
      drafts.push(draft)
    }
    if (drafts.length) warnings.push('未检测到题号，已按空行切分题目，建议核对')
  }

  const questions: ParsedQuestion[] = []
  for (const draft of drafts) {
    if (draft.number > 0 && !draft.answer.join('').trim()) {
      const value = takeKeyValue(answerKey.answers, draft.number)
      if (value !== undefined) draft.answer = [value]
    }
    if (draft.number > 0 && !draft.explanation.join('').trim()) {
      const value = takeKeyValue(answerKey.explanations, draft.number)
      if (value !== undefined) draft.explanation = [value]
    }
    const question = buildQuestion(draft)
    if (question) {
      if (draft.extras.length) {
        unparsed.push(...draft.extras)
        question.issues.push({
          field: 'content',
          severity: 'warning',
          message: '题目后附带了未单独识别的案例/材料，已在「未识别片段」中列出',
        })
        question.confidence = Math.max(0, Number((question.confidence - 0.1).toFixed(2)))
      }
      questions.push(question)
    } else if (draft.raw.join('').trim()) unparsed.push(draft.raw.join('\n').trim())
  }

  const unusedAnswers = [...answerKey.answers.values()].reduce((sum, list) => sum + list.length, 0)
  if (unusedAnswers > 0) {
    warnings.push(`文末答案表有 ${unusedAnswers} 条答案没有匹配到题目，请核对`)
  }

  const seen = new Map<string, number>()
  questions.forEach((question, index) => {
    const key = questionKeyOf(question.content)
    if (key.length >= 4 && seen.has(key)) {
      question.duplicateOf = seen.get(key)
      question.issues.push({ field: 'content', severity: 'warning', message: '与前面的题目重复' })
      question.confidence = Math.max(0, Number((question.confidence - 0.15).toFixed(2)))
    } else if (key.length >= 4) {
      seen.set(key, index)
    }
  })

  const stats = emptyStats()
  stats.total = questions.length
  stats.unparsed = unparsed.length
  for (const question of questions) {
    stats.byType[question.type] += 1
    if (question.type === 'choice' && question.multiple) stats.multipleCount += 1
    stats.warnings += question.issues.filter((issue) => issue.severity !== 'info').length
    if (question.confidence < 0.75) stats.lowConfidence += 1
  }

  return {
    questions,
    unparsed,
    title,
    warnings,
    stats,
    rawLength: raw.length,
    elapsedMs: Date.now() - startedAt,
  }
}
