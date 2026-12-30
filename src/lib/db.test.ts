import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  createQuestion,
  db,
  deleteQuestions,
  ensureQuestionOrder,
  finishExam,
  getQuestionsByIds,
  importBackup,
} from './db'
import type { BackupData, ExamRecord, Question } from '../types'

function row(patch: Partial<Question> & { id: string }): Question {
  return {
    type: 'choice',
    multiple: false,
    content: '题干',
    options: [
      { label: 'A', content: '选项一' },
      { label: 'B', content: '选项二' },
    ],
    answer: 'A',
    explanation: '',
    tags: [],
    setIds: [],
    favorite: false,
    order: 0,
    blankCount: 0,
    status: 'ok',
    createdAt: 0,
    updatedAt: 0,
    ...patch,
  }
}

function backup(questions: Question[]): BackupData {
  return {
    version: 1,
    exportedAt: Date.now(),
    documents: [],
    questions,
    questionSets: [],
    tags: [],
    examRecords: [],
    wrongQuestions: [],
  }
}

function examRecord(patch: Partial<ExamRecord> = {}): ExamRecord {
  return {
    id: 'exam_test',
    mode: 'mock',
    title: '模拟考试',
    sourceLabel: 'all',
    questionIds: [],
    answers: {},
    correctIds: [],
    wrongIds: [],
    subjectiveIds: [],
    selfGrades: {},
    scores: {},
    durationSec: 1800,
    elapsedSec: 60,
    total: 0,
    objectiveCorrect: 0,
    subjectiveCorrect: 0,
    score: 0,
    finishedAt: Date.now(),
    ...patch,
  }
}

beforeEach(async () => {
  await Promise.all([
    db.questions.clear(),
    db.documents.clear(),
    db.questionSets.clear(),
    db.tags.clear(),
    db.examRecords.clear(),
    db.wrongQuestions.clear(),
    db.sessions.clear(),
  ])
})

describe('ensureQuestionOrder', () => {
  it('重复序号按原有顺序重新编号', async () => {
    await db.questions.bulkAdd([
      row({ id: 'a', order: 0, createdAt: 3 }),
      row({ id: 'b', order: 0, createdAt: 1 }),
      row({ id: 'c', order: 5, createdAt: 2 }),
    ])
    await ensureQuestionOrder()
    const all = await db.questions.orderBy('order').toArray()
    expect(all.map((question) => [question.id, question.order])).toEqual([
      ['b', 0],
      ['a', 1],
      ['c', 2],
    ])
  })

  it('缺失序号按创建时间补齐，并从 0 连续编号', async () => {
    await db.questions.bulkAdd([
      row({ id: 'old', order: undefined as unknown as number, createdAt: 10 }),
      row({ id: 'new', order: undefined as unknown as number, createdAt: 20 }),
      row({ id: 'mid', order: undefined as unknown as number, createdAt: 15 }),
    ])
    await ensureQuestionOrder()
    const all = await db.questions.orderBy('order').toArray()
    expect(all.map((question) => [question.id, question.order])).toEqual([
      ['old', 0],
      ['mid', 1],
      ['new', 2],
    ])
  })

  it('序号已唯一时不改写数据', async () => {
    await db.questions.bulkAdd([
      row({ id: 'a', order: 7, createdAt: 3 }),
      row({ id: 'b', order: 9, createdAt: 1 }),
    ])
    await ensureQuestionOrder()
    const all = await db.questions.orderBy('order').toArray()
    expect(all.map((question) => question.order)).toEqual([7, 9])
  })
})

describe('getQuestionsByIds', () => {
  it('去重、忽略不存在的 id，并保持传入顺序', async () => {
    await db.questions.bulkAdd([
      row({ id: 'q1', order: 0 }),
      row({ id: 'q2', order: 1 }),
      row({ id: 'q3', order: 2 }),
    ])
    const result = await getQuestionsByIds(['q3', 'q1', 'q3', 'missing', 'q2'])
    expect(result.map((question) => question.id)).toEqual(['q3', 'q1', 'q2'])
  })

  it('超过单批上限时仍保持顺序', async () => {
    const rows = Array.from({ length: 450 }, (_, index) =>
      row({ id: `bulk_${index}`, order: index }),
    )
    await db.questions.bulkAdd(rows)
    const ids = rows.map((question) => question.id).reverse()
    const result = await getQuestionsByIds(ids)
    expect(result).toHaveLength(450)
    expect(result[0].id).toBe('bulk_449')
    expect(result[449].id).toBe('bulk_0')
  })
})

describe('createQuestion', () => {
  it('新题目使用全局递增序号', async () => {
    await db.questions.bulkAdd([row({ id: 'a', order: 3 })])
    const created = await createQuestion({
      type: 'judge',
      multiple: false,
      content: '新题',
      options: [],
      answer: '对',
      explanation: '',
      blankCount: 0,
    })
    expect(created.order).toBe(4)
    expect(created.difficulty).toBe(3)
    expect(created.status).toBe('ok')
  })

  it('不定项选择题允许单选答案，同时保留多选作答能力', async () => {
    const created = await createQuestion({
      type: 'choice',
      multiple: false,
      indeterminate: true,
      content: '下列说法正确的有',
      options: [
        { label: 'A', content: '甲' },
        { label: 'B', content: '乙' },
      ],
      answer: 'A',
      explanation: '',
      blankCount: 0,
    })
    expect(created.multiple).toBe(true)
    expect(created.indeterminate).toBe(true)
  })
})

describe('importBackup', () => {
  it('补齐旧备份缺失字段，并避免合并后序号冲突', async () => {
    await db.questions.bulkAdd([row({ id: 'local', order: 0, createdAt: 1 })])
    const legacy = {
      id: 'legacy',
      type: 'choice',
      content: '没有选项的旧题',
      answer: '',
      createdAt: 2,
    } as unknown as Question

    await importBackup(backup([legacy]), 'merge')

    const all = await db.questions.orderBy('order').toArray()
    expect(all).toHaveLength(2)
    expect(all.map((question) => question.order)).toEqual([0, 1])
    const restored = all.find((question) => question.id === 'legacy')!
    expect(restored.type).toBe('short')
    expect(restored.options).toEqual([])
    expect(restored.difficulty).toBe(3)
    expect(restored.tags).toEqual([])
    expect(restored.setIds).toEqual([])
    expect(restored.status).toBe('draft')
    expect(restored.updatedAt).toBe(2)
  })

  it('恢复备份时保留不定项选择题状态，并补齐 multiple', async () => {
    const legacy = row({
      id: 'indeterminate',
      type: 'choice',
      multiple: false,
      indeterminate: true,
      answer: 'B',
    })
    await importBackup(backup([legacy]), 'replace')
    const restored = await db.questions.get('indeterminate')
    expect(restored?.indeterminate).toBe(true)
    expect(restored?.multiple).toBe(true)
  })

  it('替换模式清空旧题库', async () => {
    await db.questions.bulkAdd([row({ id: 'local', order: 0 })])
    await importBackup(backup([row({ id: 'fresh', order: 0 })]), 'replace')
    const all = await db.questions.toArray()
    expect(all.map((question) => question.id)).toEqual(['fresh'])
  })

  it('拒绝不兼容的备份版本', async () => {
    await expect(
      importBackup({ ...backup([]), version: 99 }, 'merge'),
    ).rejects.toThrow('备份文件版本不兼容')
  })
})

describe('deleteQuestions', () => {
  it('同时清理题目与对应错题记录', async () => {
    await db.questions.bulkAdd([row({ id: 'q1' }), row({ id: 'q2' })])
    await db.wrongQuestions.bulkAdd([
      {
        id: 'w1',
        questionId: 'q1',
        wrongCount: 1,
        correctStreak: 0,
        lastWrongAt: Date.now(),
        masteredAt: null,
      },
      {
        id: 'w2',
        questionId: 'q2',
        wrongCount: 1,
        correctStreak: 0,
        lastWrongAt: Date.now(),
        masteredAt: null,
      },
    ])
    await deleteQuestions(['q1'])
    expect(await db.questions.count()).toBe(1)
    expect(await db.wrongQuestions.count()).toBe(1)
    expect((await db.wrongQuestions.toArray())[0].questionId).toBe('q2')
  })
})

describe('finishExam', () => {
  it('只记录已作答且答错的客观题，跳过未答与主观题', async () => {
    const record = examRecord({
      questionIds: ['choice_ok', 'judge_wrong', 'fill_blank', 'short_answer', 'term_answer'],
      answers: {
        choice_ok: 'A',
        judge_wrong: '错',
        fill_blank: '',
        short_answer: '主观题作答',
        term_answer: '',
      },
      scores: {
        choice_ok: 1,
        judge_wrong: 0,
        fill_blank: 0,
        short_answer: 0,
        term_answer: 0,
      },
      subjectiveIds: ['short_answer', 'term_answer'],
      total: 5,
      objectiveCorrect: 1,
      score: 20,
    })

    await finishExam({ record, wrongBlanks: {} })

    const wrong = await db.wrongQuestions.toArray()
    expect(wrong.map((item) => item.questionId)).toEqual(['judge_wrong'])
    expect(wrong[0].wrongCount).toBe(1)
    expect(wrong[0].lastAnswer).toBe('错')
  })

  it('答对不会自动提升已掌握状态', async () => {
    await db.wrongQuestions.add({
      id: 'w_existing',
      questionId: 'choice_ok',
      wrongCount: 2,
      correctStreak: 1,
      lastWrongAt: Date.now() - 1000,
      masteredAt: null,
    })

    await finishExam({
      record: examRecord({
        questionIds: ['choice_ok'],
        answers: { choice_ok: 'A' },
        scores: { choice_ok: 1 },
        correctIds: ['choice_ok'],
        total: 1,
        objectiveCorrect: 1,
        score: 100,
      }),
      wrongBlanks: {},
    })

    const wrong = await db.wrongQuestions.get('w_existing')
    expect(wrong?.wrongCount).toBe(2)
    expect(wrong?.correctStreak).toBe(1)
    expect(wrong?.masteredAt).toBeNull()
  })

  it('再次答错时累加次数并清除已掌握状态', async () => {
    await db.wrongQuestions.add({
      id: 'w_existing',
      questionId: 'judge_wrong',
      wrongCount: 2,
      correctStreak: 2,
      lastWrongAt: Date.now() - 1000,
      masteredAt: Date.now() - 500,
    })

    await finishExam({
      record: examRecord({
        questionIds: ['judge_wrong'],
        answers: { judge_wrong: '错' },
        scores: { judge_wrong: 0 },
        wrongIds: ['judge_wrong'],
        total: 1,
        score: 0,
      }),
      wrongBlanks: {},
    })

    const wrong = await db.wrongQuestions.get('w_existing')
    expect(wrong?.wrongCount).toBe(3)
    expect(wrong?.correctStreak).toBe(0)
    expect(wrong?.masteredAt).toBeNull()
  })
})
