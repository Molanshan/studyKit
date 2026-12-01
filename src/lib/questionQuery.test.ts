import { describe, expect, it } from 'vitest'
import {
  buildSearchIndex,
  buildTagMap,
  countBySet,
  countByType,
  countFavorites,
  countUnset,
  filterQuestions,
  sortQuestions,
  viewKeyOf,
} from './questionQuery'
import type { Question, Tag } from '../types'

function question(patch: Partial<Question> & { id: string }): Question {
  return {
    type: 'choice',
    multiple: false,
    content: '默认题干',
    options: [],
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

const questions: Question[] = [
  question({
    id: 'q1',
    content: '马克思主义的诞生标志',
    answer: 'B',
    explanation: '共产党宣言',
    options: [
      { label: 'A', content: '空想社会主义' },
      { label: 'B', content: '共产党宣言发表' },
    ],
    setIds: ['set_a'],
    tags: ['tag_hot'],
    difficulty: 2,
    createdAt: 100,
    favorite: true,
  }),
  question({
    id: 'q2',
    type: 'judge',
    multiple: false,
    content: '导入的题目必须手动分类才能开始刷题',
    answer: '错',
    setIds: [],
    tags: ['tag_hot', 'tag_new'],
    difficulty: 4,
    createdAt: 300,
  }),
  question({
    id: 'q3',
    type: 'choice',
    multiple: true,
    content: '以下属于唯物主义的有',
    answer: 'AC',
    options: [
      { label: 'A', content: '气一元论' },
      { label: 'B', content: '心外无物' },
      { label: 'C', content: '原子论' },
    ],
    setIds: ['set_a', 'set_b'],
    tags: [],
    difficulty: 5,
    createdAt: 200,
  }),
  question({
    id: 'q4',
    type: 'fill',
    multiple: false,
    content: '实践是检验真理的____',
    answer: '唯一标准',
    setIds: [],
    tags: [],
    difficulty: 1,
    createdAt: 400,
  }),
]

const searchIndex = buildSearchIndex(questions)

describe('viewKeyOf', () => {
  it('把选择题拆成单选和多选，其余题型保持不变', () => {
    expect(viewKeyOf(question({ id: 'x', multiple: false }))).toBe('single')
    expect(viewKeyOf(question({ id: 'x', multiple: true }))).toBe('multiple')
    expect(viewKeyOf(question({ id: 'x', type: 'judge' }))).toBe('judge')
    expect(viewKeyOf(question({ id: 'x', type: 'fill' }))).toBe('fill')
  })
})

describe('sortQuestions', () => {
  it('最新排序按创建时间倒序，且不修改原数组', () => {
    const original = [...questions]
    const sorted = sortQuestions(questions, 'new')
    expect(sorted.map((item) => item.id)).toEqual(['q4', 'q2', 'q3', 'q1'])
    expect(questions).toEqual(original)
  })

  it('难度排序优先难度，再按创建时间倒序', () => {
    expect(sortQuestions(questions, 'difficulty').map((item) => item.id)).toEqual([
      'q3',
      'q2',
      'q1',
      'q4',
    ])
  })
})

describe('filterQuestions', () => {
  it('关键词匹配题干、选项、答案和解析，且忽略大小写', () => {
    expect(filterQuestions(questions, { query: '共产党' }, searchIndex).map((q) => q.id)).toEqual([
      'q1',
    ])
    expect(filterQuestions(questions, { query: '原子' }, searchIndex).map((q) => q.id)).toEqual([
      'q3',
    ])
    expect(filterQuestions(questions, { query: '唯一标准' }, searchIndex).map((q) => q.id)).toEqual([
      'q4',
    ])
  })

  it('按题集过滤，支持未归类', () => {
    expect(filterQuestions(questions, { set: 'set_a' }).map((q) => q.id)).toEqual(['q1', 'q3'])
    expect(filterQuestions(questions, { set: 'unset' }).map((q) => q.id)).toEqual(['q2', 'q4'])
  })

  it('按标签、题型、收藏和错题集合过滤', () => {
    expect(filterQuestions(questions, { tag: 'tag_hot' }).map((q) => q.id)).toEqual(['q1', 'q2'])
    expect(filterQuestions(questions, { type: 'multiple' }).map((q) => q.id)).toEqual(['q3'])
    expect(filterQuestions(questions, { favoriteOnly: true }).map((q) => q.id)).toEqual(['q1'])
    expect(
      filterQuestions(questions, { wrongIds: new Set(['q2', 'q4']) }).map((q) => q.id),
    ).toEqual(['q2', 'q4'])
  })

  it('不传检索索引时也能正确搜索', () => {
    expect(filterQuestions(questions, { query: '唯物主义' }).map((q) => q.id)).toEqual(['q3'])
  })

  it('多个条件同时生效时取交集', () => {
    expect(
      filterQuestions(
        questions,
        { set: 'set_a', tag: 'tag_hot', type: 'single', favoriteOnly: true },
        searchIndex,
      ).map((q) => q.id),
    ).toEqual(['q1'])
  })

  it('保持传入数组的顺序', () => {
    const sorted = sortQuestions(questions, 'new')
    expect(filterQuestions(sorted, { query: '主义' }, searchIndex).map((q) => q.id)).toEqual([
      'q3',
      'q1',
    ])
  })
})

describe('count helpers', () => {
  it('按题型、题集、未归类和收藏计数', () => {
    expect(Object.fromEntries(countByType(questions))).toEqual({
      single: 1,
      judge: 1,
      multiple: 1,
      fill: 1,
    })
    expect(Object.fromEntries(countBySet(questions))).toEqual({ set_a: 2, set_b: 1 })
    expect(countUnset(questions)).toBe(2)
    expect(countFavorites(questions)).toBe(1)
  })

  it('建立标签索引', () => {
    const tags: Tag[] = [
      { id: 'tag_hot', name: '高频', color: 'mint', createdAt: 1 },
      { id: 'tag_new', name: '新增', color: 'sky', createdAt: 2 },
    ]
    expect(buildTagMap(tags).get('tag_hot')?.name).toBe('高频')
  })
})
