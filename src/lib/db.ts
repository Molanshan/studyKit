import Dexie, { type Table } from 'dexie'
import type {
  BackupData,
  DocumentRecord,
  ExamRecord,
  ParsedQuestion,
  PracticeSession,
  Question,
  QuestionOption,
  QuestionSet,
  QuestionType,
  Tag,
  WrongQuestion,
} from '../types'
import { chunkArray, createId } from './utils'
import { COLORS, QUESTION_VIEWS } from './constants'
import { viewKeyOf } from './questionQuery'

export class AppDB extends Dexie {
  documents!: Table<DocumentRecord, string>
  questions!: Table<Question, string>
  questionSets!: Table<QuestionSet, string>
  tags!: Table<Tag, string>
  examRecords!: Table<ExamRecord, string>
  wrongQuestions!: Table<WrongQuestion, string>
  sessions!: Table<PracticeSession, string>

  constructor() {
    super('tikit')
    this.version(1).stores({
      documents: 'id, createdAt',
      questions: 'id, type, createdAt, favorite, status, sourceDocumentId, *setIds, *tags',
      questionSets: 'id, name, sortOrder, createdAt',
      tags: 'id, name',
      examRecords: 'id, finishedAt',
      wrongQuestions: 'id, &questionId, lastWrongAt, masteredAt',
      sessions: 'id, updatedAt',
    })
    // v2：为排序 / 相邻题查询补索引，并把历史数据里重复的 order 重新编号，
    // 保证「上一题 / 下一题」和题目序号在有多次导入时仍然稳定。
    this.version(2)
      .stores({
        questions:
          'id, type, createdAt, updatedAt, favorite, status, difficulty, order, sourceDocumentId, *setIds, *tags',
      })
      .upgrade(async (tx) => {
        const table = tx.table<Question, string>('questions')
        const all = await table.toArray()
        if (all.length === 0) return
        const sorted = all.sort(
          (a, b) =>
            (a.order ?? 0) - (b.order ?? 0) ||
            a.createdAt - b.createdAt ||
            a.id.localeCompare(b.id),
        )
        const needsRenumber = sorted.some(
          (question, index) =>
            typeof question.order !== 'number' ||
            (index > 0 && (sorted[index - 1].order ?? 0) === (question.order ?? 0)),
        )
        if (!needsRenumber) return
        await table.bulkPut(sorted.map((question, index) => ({ ...question, order: index })))
      })
  }
}

export const db = new AppDB()

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    // 忽略：浏览器不支持时退化为普通存储
  }
}

export interface ImportOptions {
  title: string
  fileName?: string
  sourceType: DocumentRecord['sourceType']
  source?: string
  set?: { id?: string; name?: string; color?: QuestionSet['color'] }
}

export interface ImportOutcome {
  documentId: string
  questionIds: string[]
  setId?: string
}

export async function importQuestions(
  drafts: ParsedQuestion[],
  options: ImportOptions,
): Promise<ImportOutcome> {
  const now = Date.now()
  const documentId = createId('doc_')
  const questionIds: string[] = []
  let setId = options.set?.id

  await db.transaction('rw', db.documents, db.questions, db.questionSets, async () => {
    if (options.set?.name) {
      const existing = await db.questionSets.where('name').equals(options.set.name).first()
      if (existing) {
        setId = existing.id
      } else {
        setId = createId('set_')
        await db.questionSets.add({
          id: setId,
          name: options.set.name,
          icon: 'book-open',
          color: options.set.color ?? 'sky',
          description: '',
          sortOrder: now,
          createdAt: now,
        })
      }
    }

    // order 在整个题库内递增，避免多次导入后出现重复值，
    // 否则「上一题 / 下一题」按 order 索引查询时会跳过同序号的题目。
    const last = await db.questions.orderBy('order').last()
    const baseOrder = (last?.order ?? -1) + 1

    const questions: Question[] = drafts.map((draft, index) => {
      const id = createId('q_')
      questionIds.push(id)
      return {
        id,
        type: draft.type,
        multiple: draft.multiple,
        content: draft.content,
        options: draft.options,
        answer: draft.answer,
        explanation: draft.explanation,
        tags: [],
        setIds: setId ? [setId] : [],
        difficulty: draft.difficulty ?? 3,
        favorite: false,
        order: baseOrder + index,
        blankCount: draft.blankCount,
        status: draft.answer ? 'ok' : 'draft',
        sourceDocumentId: documentId,
        source: options.fileName ?? options.source,
        createdAt: now,
        updatedAt: now,
      }
    })

    await db.documents.add({
      id: documentId,
      title: options.title,
      fileName: options.fileName,
      sourceType: options.sourceType,
      source: options.source,
      questionCount: questions.length,
      parseWarnings: drafts.reduce(
        (sum, draft) => sum + draft.issues.filter((issue) => issue.severity !== 'info').length,
        0,
      ),
      createdAt: now,
    })
    await db.questions.bulkAdd(questions)
  })

  return { documentId, questionIds, setId }
}

export async function createSet(
  name: string,
  color: QuestionSet['color'] = 'sky',
  icon = 'book-open',
): Promise<QuestionSet> {
  const now = Date.now()
  const set: QuestionSet = {
    id: createId('set_'),
    name,
    icon,
    color,
    description: '',
    sortOrder: now,
    createdAt: now,
  }
  await db.questionSets.add(set)
  return set
}

export async function updateSet(id: string, patch: Partial<QuestionSet>): Promise<void> {
  await db.questionSets.update(id, patch)
}

export async function deleteSet(id: string): Promise<void> {
  await db.transaction('rw', db.questionSets, db.questions, async () => {
    await db.questionSets.delete(id)
    const keys = await db.questions.where('setIds').equals(id).primaryKeys()
    for (const chunk of chunkArray(keys, 400)) {
      const questions = await db.questions.bulkGet(chunk)
      const updates = questions
        .filter((question): question is Question => !!question)
        .map((question) => ({
          ...question,
          setIds: question.setIds.filter((setId) => setId !== id),
        }))
      if (updates.length) await db.questions.bulkPut(updates)
    }
  })
}

export async function addQuestionsToSet(questionIds: string[], setId: string): Promise<void> {
  for (const chunk of chunkArray(questionIds, 400)) {
    const questions = await db.questions.bulkGet(chunk)
    const updates = questions
      .filter((question): question is Question => !!question)
      .filter((question) => !question.setIds.includes(setId))
      .map((question) => ({ ...question, setIds: [...question.setIds, setId], updatedAt: Date.now() }))
    if (updates.length) await db.questions.bulkPut(updates)
  }
}

export async function removeQuestionsFromSet(questionIds: string[], setId: string): Promise<void> {
  for (const chunk of chunkArray(questionIds, 400)) {
    const questions = await db.questions.bulkGet(chunk)
    const updates = questions
      .filter((question): question is Question => !!question)
      .map((question) => ({
        ...question,
        setIds: question.setIds.filter((id) => id !== setId),
        updatedAt: Date.now(),
      }))
    if (updates.length) await db.questions.bulkPut(updates)
  }
}

export async function toggleFavorite(id: string): Promise<void> {
  const question = await db.questions.get(id)
  if (!question) return
  await db.questions.update(id, { favorite: !question.favorite, updatedAt: Date.now() })
}

export async function updateQuestion(id: string, patch: Partial<Question>): Promise<void> {
  const next: Partial<Question> = { ...patch, updatedAt: Date.now() }
  if (patch.answer !== undefined) next.status = patch.answer ? 'ok' : 'draft'
  await db.questions.update(id, next)
}

export async function createQuestion(input: {
  type: QuestionType
  multiple: boolean
  content: string
  options: QuestionOption[]
  answer: string
  explanation: string
  blankCount: number
  difficulty?: number
  setIds?: string[]
  tags?: string[]
}): Promise<Question> {
  return db.transaction('rw', db.questions, async () => {
    const now = Date.now()
    // order 已建索引，取最后一条即可，无需把整个题库读进内存。
    const last = await db.questions.orderBy('order').last()
    const question: Question = {
      id: createId('q_'),
      type: input.type,
      multiple: input.multiple,
      content: input.content,
      options: input.options,
      answer: input.answer,
      explanation: input.explanation,
      tags: input.tags ?? [],
      setIds: input.setIds ?? [],
      difficulty: input.difficulty ?? 3,
      favorite: false,
      order: (last?.order ?? -1) + 1,
      blankCount: input.blankCount,
      status: input.answer ? 'ok' : 'draft',
      createdAt: now,
      updatedAt: now,
    }
    await db.questions.add(question)
    return question
  })
}

/** 按给定顺序批量取题；自动分块，避免超大 id 列表拖慢 IndexedDB。 */
export async function getQuestionsByIds(ids: string[]): Promise<Question[]> {
  if (ids.length === 0) return []
  const uniqueIds = Array.from(new Set(ids))
  const chunks = await Promise.all(
    chunkArray(uniqueIds, 400).map((chunk) => db.questions.bulkGet(chunk)),
  )
  const map = new Map<string, Question>()
  for (const question of chunks.flat()) {
    if (question) map.set(question.id, question)
  }
  return uniqueIds.map((id) => map.get(id)).filter((question): question is Question => !!question)
}

export interface QuestionNeighbors {
  previous: Question | null
  next: Question | null
}

/** 使用 order 索引查找相邻题，避免详情页加载整个题库。 */
export async function getQuestionNeighbors(order: number): Promise<QuestionNeighbors> {
  const [previous, next] = await Promise.all([
    db.questions.where('order').below(order).last(),
    db.questions.where('order').above(order).first(),
  ])
  return { previous: previous ?? null, next: next ?? null }
}

/** 当前题之前有多少道题，用于显示「第 N 题」而不加载全表。 */
export async function countQuestionsBefore(order: number): Promise<number> {
  return db.questions.where('order').below(order).count()
}

export async function deleteQuestions(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await db.transaction('rw', db.questions, db.wrongQuestions, async () => {
    for (const chunk of chunkArray(ids, 400)) {
      await db.questions.bulkDelete(chunk)
      await db.wrongQuestions.where('questionId').anyOf(chunk).delete()
    }
  })
}

export async function createTag(name: string, color: Tag['color'] = 'sky'): Promise<Tag> {
  const now = Date.now()
  const tag: Tag = { id: createId('tag_'), name, color, createdAt: now }
  await db.tags.add(tag)
  return tag
}

export async function updateTag(id: string, patch: Partial<Tag>): Promise<void> {
  await db.tags.update(id, patch)
}

export async function deleteTag(id: string): Promise<void> {
  await db.transaction('rw', db.tags, db.questions, async () => {
    await db.tags.delete(id)
    const keys = await db.questions.where('tags').equals(id).primaryKeys()
    for (const chunk of chunkArray(keys, 400)) {
      const questions = await db.questions.bulkGet(chunk)
      const updates = questions
        .filter((question): question is Question => !!question)
        .map((question) => ({
          ...question,
          tags: question.tags.filter((tagId) => tagId !== id),
        }))
      if (updates.length) await db.questions.bulkPut(updates)
    }
  })
}

export async function setQuestionTags(id: string, tags: string[]): Promise<void> {
  await db.questions.update(id, { tags, updatedAt: Date.now() })
}

export async function saveSession(session: PracticeSession): Promise<void> {
  await db.sessions.put({ ...session, updatedAt: Date.now() })
}

export async function latestSession(): Promise<PracticeSession | undefined> {
  return db.sessions.orderBy('updatedAt').last()
}

export async function clearSession(id: string): Promise<void> {
  await db.sessions.delete(id)
}

export interface FinishPayload {
  record: ExamRecord
  wrongBlanks: Record<string, number[]>
}

export async function finishExam(payload: FinishPayload): Promise<void> {
  const { record, wrongBlanks } = payload
  await db.transaction('rw', db.examRecords, db.wrongQuestions, db.sessions, async () => {
    await db.examRecords.put(record)

    for (const questionId of record.questionIds) {
      const score = record.scores[questionId] ?? 0
      const existing = await db.wrongQuestions.where('questionId').equals(questionId).first()

      if (score >= 1) {
        if (existing) {
          const streak = existing.correctStreak + 1
          await db.wrongQuestions.put({
            ...existing,
            correctStreak: streak,
            masteredAt: streak >= 2 ? Date.now() : existing.masteredAt,
          })
        }
      } else if (existing) {
        await db.wrongQuestions.put({
          ...existing,
          wrongCount: existing.wrongCount + 1,
          correctStreak: 0,
          lastWrongAt: Date.now(),
          lastAnswer: record.answers[questionId],
          lastWrongBlanks: wrongBlanks[questionId],
          masteredAt: null,
        })
      } else {
        await db.wrongQuestions.add({
          id: createId('w_'),
          questionId,
          wrongCount: 1,
          correctStreak: 0,
          lastWrongAt: Date.now(),
          lastAnswer: record.answers[questionId],
          lastWrongBlanks: wrongBlanks[questionId],
          masteredAt: null,
        })
      }
    }
  })
}

export async function removeWrong(questionId: string): Promise<void> {
  await db.wrongQuestions.where('questionId').equals(questionId).delete()
}

export async function clearWrong(): Promise<void> {
  await db.wrongQuestions.clear()
}

export async function markMastered(questionId: string, mastered: boolean): Promise<void> {
  const existing = await db.wrongQuestions.where('questionId').equals(questionId).first()
  if (!existing) return
  await db.wrongQuestions.put({
    ...existing,
    masteredAt: mastered ? Date.now() : null,
    correctStreak: mastered ? Math.max(existing.correctStreak, 2) : 0,
  })
}

export async function exportBackup(): Promise<BackupData> {
  const [documents, questions, questionSets, tags, examRecords, wrongQuestions] = await Promise.all([
    db.documents.toArray(),
    db.questions.toArray(),
    db.questionSets.toArray(),
    db.tags.toArray(),
    db.examRecords.toArray(),
    db.wrongQuestions.toArray(),
  ])
  return {
    version: 1,
    exportedAt: Date.now(),
    documents,
    questions,
    questionSets,
    tags,
    examRecords,
    wrongQuestions,
  }
}

const QUESTION_TYPES: readonly QuestionType[] = ['choice', 'fill', 'judge', 'short', 'term']

/**
 * 备份可能来自旧版本或被手工编辑过，恢复前补齐缺省字段，
 * 避免 undefined 进入题库检索和练习流程。
 */
function normalizeImportedQuestion(question: Question, now: number): Question {
  const createdAt = typeof question.createdAt === 'number' ? question.createdAt : now
  const options = (Array.isArray(question.options) ? question.options : []).filter(
    (option) => !!option && typeof option.label === 'string' && typeof option.content === 'string',
  )
  const declaredType = QUESTION_TYPES.includes(question.type) ? question.type : 'short'
  // 没有选项的选择题无法作答，降级成简答题，至少不会在练习页卡住。
  const type: QuestionType =
    declaredType === 'choice' && options.length === 0 ? 'short' : declaredType
  const answer = question.answer ?? ''
  return {
    ...question,
    type,
    multiple: !!question.multiple,
    content: question.content ?? '',
    options,
    answer,
    explanation: question.explanation ?? '',
    tags: Array.isArray(question.tags) ? question.tags : [],
    setIds: Array.isArray(question.setIds) ? question.setIds : [],
    difficulty: typeof question.difficulty === 'number' ? question.difficulty : 3,
    favorite: !!question.favorite,
    blankCount: typeof question.blankCount === 'number' ? question.blankCount : 0,
    status: question.status ?? (answer ? 'ok' : 'draft'),
    createdAt,
    updatedAt: typeof question.updatedAt === 'number' ? question.updatedAt : createdAt,
  }
}

function questionOrderComparator(a: Question, b: Question): number {
  return (
    (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) ||
    a.createdAt - b.createdAt ||
    a.id.localeCompare(b.id)
  )
}

/**
 * 保证每道题都有唯一的 order：缺失或重复时按原有顺序重新编号。
 * 合并导入后最容易出现两批题目共用同一段序号，需要在这里收敛。
 */
export async function ensureQuestionOrder(): Promise<void> {
  const all = await db.questions.toArray()
  if (all.length === 0) return
  const hasMissing = all.some((question) => typeof question.order !== 'number')
  const hasDuplicate = new Set(all.map((question) => question.order)).size !== all.length
  if (!hasMissing && !hasDuplicate) return

  const sorted = all.sort(questionOrderComparator)
  const updates = sorted.map((question, index) => ({ ...question, order: index }))
  for (const chunk of chunkArray(updates, 400)) {
    await db.questions.bulkPut(chunk)
  }
}

export async function importBackup(data: BackupData, mode: 'merge' | 'replace'): Promise<void> {
  if (!data || data.version !== 1) {
    throw new Error('备份文件版本不兼容')
  }
  const now = Date.now()
  const questions = (data.questions ?? []).map((question) => normalizeImportedQuestion(question, now))
  await db.transaction(
    'rw',
    [db.documents, db.questions, db.questionSets, db.tags, db.examRecords, db.wrongQuestions, db.sessions],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.documents.clear(),
          db.questions.clear(),
          db.questionSets.clear(),
          db.tags.clear(),
          db.examRecords.clear(),
          db.wrongQuestions.clear(),
          db.sessions.clear(),
        ])
      }
      await db.documents.bulkPut(data.documents ?? [])
      for (const chunk of chunkArray(questions, 400)) {
        await db.questions.bulkPut(chunk)
      }
      await db.questionSets.bulkPut(data.questionSets ?? [])
      await db.tags.bulkPut(data.tags ?? [])
      await db.examRecords.bulkPut(data.examRecords ?? [])
      await db.wrongQuestions.bulkPut(data.wrongQuestions ?? [])
      // 旧备份可能没有 order 字段，合并时也可能与本地序号冲突。
      await ensureQuestionOrder()
    },
  )
}

export async function clearAllData(): Promise<void> {
  await Promise.all([
    db.documents.clear(),
    db.questions.clear(),
    db.questionSets.clear(),
    db.tags.clear(),
    db.examRecords.clear(),
    db.wrongQuestions.clear(),
    db.sessions.clear(),
  ])
}

export function typeViewKey(question: Pick<Question, 'type' | 'multiple'>): string {
  return viewKeyOf(question)
}

export function typeViewMeta(question: Pick<Question, 'type' | 'multiple'>) {
  const key = typeViewKey(question)
  return QUESTION_VIEWS.find((view) => view.key === key) ?? QUESTION_VIEWS[0]
}

export function setColor(color: QuestionSet['color']) {
  return COLORS[color] ?? COLORS.sky
}
