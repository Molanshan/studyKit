import type { Question, Tag } from '../types'

/**
 * 题目查询的纯函数层：不依赖 Dexie / React，便于单元测试和复用。
 * 页面只负责把用户输入转换成选项，筛选、排序、计数的逻辑集中在这里。
 */

export const QUESTION_PAGE_SIZE = 60

export type QuestionSort = 'new' | 'difficulty'

export interface QuestionFilterOptions {
  /** 关键词，匹配题干、选项、答案和解析 */
  query?: string
  /** 题目视图 key：single / multiple / judge / fill / short / term */
  type?: string
  /** 题集 id、'all' 或 'unset' */
  set?: string
  /** 标签 id 或 'all' */
  tag?: string
  favoriteOnly?: boolean
  /** 传入后只保留集合内的题目（用于错题筛选） */
  wrongIds?: ReadonlySet<string>
}

/** 选择题按单选/多选拆开，其余题型直接使用 type。 */
export function viewKeyOf(question: Pick<Question, 'type' | 'multiple'>): string {
  if (question.type !== 'choice') return question.type
  return question.multiple ? 'multiple' : 'single'
}

function buildHaystack(question: Question): string {
  return [
    question.content,
    question.answer,
    question.explanation,
    ...question.options.map((option) => `${option.label} ${option.content}`),
  ]
    .join(' ')
    .toLowerCase()
}

/**
 * 预先为每道题生成小写检索文本。
 * 题库数据变化时构建一次，之后每次输入关键词都只做字符串匹配。
 */
export function buildSearchIndex(questions: readonly Question[]): Map<string, string> {
  const index = new Map<string, string>()
  for (const question of questions) index.set(question.id, buildHaystack(question))
  return index
}

/** 返回排序后的新数组，不修改入参。 */
export function sortQuestions(
  questions: readonly Question[],
  sort: QuestionSort,
): Question[] {
  const copy = [...questions]
  if (sort === 'difficulty') {
    copy.sort(
      (a, b) => (b.difficulty ?? 3) - (a.difficulty ?? 3) || b.createdAt - a.createdAt,
    )
  } else {
    copy.sort((a, b) => b.createdAt - a.createdAt)
  }
  return copy
}

/**
 * 过滤题目。传入已排序数组时结果自然保持排序，避免每次输入都重新排序。
 */
export function filterQuestions(
  questions: readonly Question[],
  options: QuestionFilterOptions = {},
  searchIndex?: ReadonlyMap<string, string>,
): Question[] {
  const keyword = options.query?.trim().toLowerCase() ?? ''
  const type = options.type && options.type !== 'all' ? options.type : null
  const set = options.set && options.set !== 'all' ? options.set : null
  const tag = options.tag && options.tag !== 'all' ? options.tag : null

  return questions.filter((question) => {
    if (set === 'unset') {
      if (question.setIds.length > 0) return false
    } else if (set && !question.setIds.includes(set)) {
      return false
    }
    if (type && viewKeyOf(question) !== type) return false
    if (tag && !question.tags.includes(tag)) return false
    if (options.favoriteOnly && !question.favorite) return false
    if (options.wrongIds && !options.wrongIds.has(question.id)) return false
    if (!keyword) return true

    const haystack = searchIndex?.get(question.id) ?? buildHaystack(question)
    return haystack.includes(keyword)
  })
}

export function countByType(questions: readonly Question[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const question of questions) {
    const key = viewKeyOf(question)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export function countBySet(questions: readonly Question[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const question of questions) {
    for (const setId of question.setIds) counts.set(setId, (counts.get(setId) ?? 0) + 1)
  }
  return counts
}

export function countUnset(questions: readonly Question[]): number {
  let total = 0
  for (const question of questions) if (question.setIds.length === 0) total += 1
  return total
}

export function countFavorites(questions: readonly Question[]): number {
  let total = 0
  for (const question of questions) if (question.favorite) total += 1
  return total
}

export function buildTagMap(tags: readonly Tag[]): Map<string, Tag> {
  return new Map(tags.map((tag) => [tag.id, tag]))
}
