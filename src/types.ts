export type QuestionType = 'choice' | 'fill' | 'judge' | 'short' | 'term'

export type ThemeColor = 'sky' | 'mint' | 'peach' | 'lilac' | 'lemon' | 'rose'

export type ExamMode = 'practice' | 'mock'

export type SelfGrade = 'correct' | 'wrong' | null

export interface DocumentRecord {
  id: string
  title: string
  fileName?: string
  sourceType: 'file' | 'url' | 'manual' | 'demo' | 'paste'
  source?: string
  questionCount: number
  parseWarnings: number
  createdAt: number
}

export interface QuestionOption {
  label: string
  content: string
}

export interface QuestionAnnotation {
  start: number
  end: number
  type: 'highlight' | 'underline'
}

export interface Question {
  id: string
  type: QuestionType
  /** 选择题是否可选择多个答案（多选题 / 不定项选择题） */
  multiple: boolean
  /** 不定项选择题：答案可为一个或多个，practice 时允许多选 */
  indeterminate?: boolean
  content: string
  options: QuestionOption[]
  answer: string
  explanation: string
  tags: string[]
  setIds: string[]
  /** 1 简单 → 5 困难，旧数据缺省按 3 处理 */
  difficulty?: number
  /** 本机笔记 / 标注，可为空 */
  note?: string
  /** 题干文字标注，按 content 的字符偏移保存 */
  annotations?: QuestionAnnotation[]
  favorite: boolean
  order: number
  /** 填空题空数，用于逐空给分 */
  blankCount: number
  /** draft = 答案待补充 */
  status: 'ok' | 'draft'
  sourceDocumentId?: string
  source?: string
  createdAt: number
  updatedAt: number
}

export interface QuestionSet {
  id: string
  name: string
  icon: string
  color: ThemeColor
  description: string
  sortOrder: number
  createdAt: number
}

export interface Tag {
  id: string
  name: string
  color: ThemeColor
  createdAt: number
}

export interface ExamRecord {
  id: string
  mode: ExamMode
  title: string
  sourceLabel: string
  questionIds: string[]
  answers: Record<string, string>
  correctIds: string[]
  wrongIds: string[]
  subjectiveIds: string[]
  selfGrades: Record<string, Exclude<SelfGrade, null>>
  /** 每题得分率 0–1，支持填空逐空给分 */
  scores: Record<string, number>
  durationSec: number
  elapsedSec: number
  total: number
  objectiveCorrect: number
  subjectiveCorrect: number
  /** 百分制得分率 */
  score: number
  finishedAt: number
}

export interface WrongQuestion {
  id: string
  questionId: string
  wrongCount: number
  correctStreak: number
  lastWrongAt: number
  lastAnswer?: string
  lastWrongBlanks?: number[]
  masteredAt?: number | null
}

export interface PracticeSession {
  id: string
  title: string
  sourceLabel: string
  mode: ExamMode
  questionIds: string[]
  answers: Record<string, string>
  selfGrades: Record<string, Exclude<SelfGrade, null>>
  currentIndex: number
  startedAt: number
  updatedAt: number
  durationSec: number
}

export interface ParsedQuestion {
  type: QuestionType
  multiple: boolean
  indeterminate?: boolean
  content: string
  options: QuestionOption[]
  answer: string
  explanation: string
  blankCount: number
  difficulty?: number
  confidence: number
  issues: ParseIssue[]
  raw: string
  line: number
  /** 与前面第 N 题重复（0-based 索引） */
  duplicateOf?: number
}

export interface ParseIssue {
  field: 'content' | 'options' | 'answer' | 'explanation' | 'type' | 'general'
  severity: 'error' | 'warning' | 'info'
  message: string
}

export interface ParseStats {
  total: number
  byType: Record<QuestionType, number>
  multipleCount: number
  warnings: number
  lowConfidence: number
  unparsed: number
}

export interface ParseResult {
  questions: ParsedQuestion[]
  unparsed: string[]
  title?: string
  warnings: string[]
  stats: ParseStats
  rawLength: number
  elapsedMs: number
}

export interface ImportDraft extends ParsedQuestion {
  tempId: string
  included: boolean
}

export interface Settings {
  autoNext: boolean
  caseSensitive: boolean
  partialFill: boolean
  defaultCount: number
  fontSize: number
  /** 本机昵称，可为空 */
  nickname?: string
  /** 头像 data URL，可为空 */
  avatar?: string
}

export interface BackupData {
  version: number
  exportedAt: number
  documents: DocumentRecord[]
  questions: Question[]
  questionSets: QuestionSet[]
  tags: Tag[]
  examRecords: ExamRecord[]
  wrongQuestions: WrongQuestion[]
}
