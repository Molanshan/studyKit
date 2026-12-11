import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react'
import { db, addQuestionsToSet, deleteQuestions, updateQuestion } from '../lib/db'
import { COLORS, QUESTION_TYPES, TYPE_META } from '../lib/constants'
import { buildSearchIndex, filterQuestions, sortQuestions } from '../lib/questionQuery'
import { truncate } from '../lib/utils'
import { useGo } from '../lib/go'
import { ListSkeleton, SetGlyph } from '../components/ui'
import { Modal } from '../components/Modal'
import { TagManager } from '../components/TagManager'
import type { Question, QuestionSet, Tag, ThemeColor } from '../types'

const PAGE_SIZE = 20

const SET_COLORS: ThemeColor[] = ['mint', 'sky', 'lilac', 'peach', 'rose', 'lemon']

function difficultyTag(question: Question): { label: string; color: ThemeColor } {
  const value = question.difficulty ?? 3
  if (value <= 2) return { label: '简单', color: 'lemon' }
  if (value === 3) return { label: '中等', color: 'peach' }
  return { label: '困难', color: 'rose' }
}

export function Library() {
  const go = useGo()
  const [params] = useSearchParams()

  const questions = useLiveQuery(() => db.questions.toArray(), [], undefined)
  const sets = useLiveQuery(() => db.questionSets.orderBy('sortOrder').toArray(), [], [] as QuestionSet[])
  const tags = useLiveQuery(() => db.tags.toArray(), [], [] as Tag[])

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [setFilter, setSetFilter] = useState(params.get('set') ?? 'all')
  const [sort, setSort] = useState<'new' | 'difficulty'>('new')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)

  const [creatingSet, setCreatingSet] = useState(false)
  const [newSetName, setNewSetName] = useState('')
  const [newSetIcon, setNewSetIcon] = useState('folder')
  const [newSetColor, setNewSetColor] = useState<ThemeColor>('mint')

  const [addToSetOpen, setAddToSetOpen] = useState(false)
  const [targetSet, setTargetSet] = useState('')

  const [tagging, setTagging] = useState<Question | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  const searchIndex = useMemo(
    () => buildSearchIndex(questions ?? []),
    [questions],
  )

  const filtered = useMemo(() => {
    const list = filterQuestions(
      questions ?? [],
      { query: debouncedQuery, type: typeFilter, set: setFilter },
      searchIndex,
    )
    return sortQuestions(list, sort)
  }, [questions, debouncedQuery, typeFilter, setFilter, sort, searchIndex])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const tagMap = new Map(tags.map((tag) => [tag.id, tag]))

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, typeFilter, setFilter, sort])

  const toggleEdit = () => {
    setEditMode((value) => !value)
    setSelected(new Set())
  }

  const toggleSelect = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAll = () => setSelected(new Set(filtered.map((question) => question.id)))

  const activeSet = sets.find((set) => set.id === setFilter)

  const createSet = async () => {
    const name = newSetName.trim()
    if (!name) return
    const now = Date.now()
    await db.questionSets.add({
      id: `set_${crypto.randomUUID()}`,
      name,
      icon: newSetIcon,
      color: newSetColor,
      description: '',
      sortOrder: now,
      createdAt: now,
    })
    setCreatingSet(false)
    setNewSetName('')
    setNewSetIcon('folder')
    setNewSetColor('mint')
  }

  const removeSelected = async () => {
    const ids = [...selected]
    if (!ids.length) return
    if (!window.confirm(`确定删除 ${ids.length} 道题目?`)) return
    await deleteQuestions(ids)
    setSelected(new Set())
    setEditMode(false)
  }

  const addSelectedToSet = async () => {
    if (!targetSet || selected.size === 0) return
    await addQuestionsToSet([...selected], targetSet)
    window.alert(`已添加 ${selected.size} 道题目`)
    setAddToSetOpen(false)
    setTargetSet('')
    setSelected(new Set())
    setEditMode(false)
  }

  const removeFromCurrentSet = async (question: Question) => {
    if (!activeSet) return
    await updateQuestion(question.id, {
      setIds: question.setIds.filter((id) => id !== activeSet.id),
    })
  }

  const saveQuestionTags = async (question: Question, tagIds: string[]) => {
    await updateQuestion(question.id, { tags: tagIds })
  }

  return (
    <div className="zg-questions">
      <div className="zg-questions-head">
        <div className="zg-title-row">
          <div className="zg-title-with-count">
            <h1>题库管理</h1>
            <span>{filtered.length} 题</span>
            <span className="sector-id">SECTOR-LIB</span>
          </div>
          <button
            className={`btn btn-sm ${editMode ? 'btn-danger' : 'btn-outline'}`}
            onClick={toggleEdit}
          >
            {editMode ? <X size={14} /> : <Check size={14} />}
            {editMode ? '完成' : '编辑'}
          </button>
        </div>

        <div className="zg-search">
          <Search size={16} color="var(--ink-3)" />
          <input
            className="input"
            placeholder="搜索题目..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className="zg-chip-row">
          <button
            className={`btn btn-sm ${setFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setSetFilter('all')
              setTypeFilter('all')
              setFiltersOpen(true)
            }}
          >
            全部
          </button>
          {sets.map((set) => (
            <button
              key={set.id}
              className={`btn btn-sm ${setFilter === set.id ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setSetFilter((value) => (value === set.id ? 'all' : set.id))
                setTypeFilter('all')
                setFiltersOpen(true)
              }}
            >
              <SetGlyph icon={set.icon} size={12} />
              {set.name}
            </button>
          ))}
          <button className="btn btn-sm btn-ghost" onClick={() => setCreatingSet(true)}>
            <Plus size={12} /> 题组
          </button>
        </div>

        <div className={`zg-type-row ${filtersOpen ? 'open' : ''}`}>
          <button
            className={`btn btn-sm ${typeFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setTypeFilter('all')}
          >
            全部题型
          </button>
          {QUESTION_TYPES.map((type) => (
            <button
              key={type}
              className={`btn btn-sm ${typeFilter === type ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTypeFilter((value) => (value === type ? 'all' : type))}
            >
              {TYPE_META[type].label}
            </button>
          ))}
        </div>

        <div className="zg-list-tools">
          {editMode ? (
            <div className="zg-select-tools">
              <button className="btn btn-ghost btn-sm" onClick={selectAll}>
                全选 ({filtered.length})
              </button>
              {selected.size > 0 && <span>已选 {selected.size}</span>}
            </div>
          ) : (
            <span className="zg-sort-label">SORT // 排序</span>
          )}
          <div className="zg-sort">
            <select
              className="input"
              value={sort}
              onChange={(event) => setSort(event.target.value as 'new' | 'difficulty')}
            >
              <option value="new">最新</option>
              <option value="difficulty">难度</option>
            </select>
            <ChevronDown size={14} color="var(--ink-3)" />
          </div>
        </div>
      </div>

      {editMode && selected.size > 0 && (
        <div className="zg-batch-bar">
          {!activeSet && (
            <button className="btn btn-sm btn-primary" onClick={() => setAddToSetOpen(true)}>
              <Plus size={12} /> 添加到题组
            </button>
          )}
          {activeSet && (
            <button className="btn btn-sm btn-danger" onClick={removeSelected}>
              <Trash2 size={12} /> 删除
            </button>
          )}
        </div>
      )}

      <div className="zg-question-body">
        {questions === undefined ? (
          <ListSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <div className="zg-empty zg-questions-empty">
            <div className="zg-zero">0</div>
            <div className="zg-empty-title">暂无题目</div>
            <div className="zg-empty-desc">上传文档或手动添加题目</div>
            <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => go('/import')}>
              添加题目
            </button>
          </div>
        ) : (
          <>
            <div className="zg-question-list">
              {visible.map((question) => {
                const type = TYPE_META[question.type]
                const diff = difficultyTag(question)
                const questionTags = question.tags
                  .map((id) => tagMap.get(id))
                  .filter((tag): tag is Tag => !!tag)
                const typeColor =
                  question.type === 'choice' && question.multiple ? 'lilac' : type.color
                return (
                  <div
                    key={question.id}
                    className={`card zg-question-card ${selected.has(question.id) ? 'selected' : ''}`}
                    onClick={() =>
                      editMode ? toggleSelect(question.id) : go(`/question/${question.id}`)
                    }
                  >
                    {questionTags.length > 0 && !editMode && (
                      <div className="bookmark-tags">
                        {questionTags.slice(0, 3).map((tag) => (
                          <div
                            key={tag.id}
                            className={`bookmark-tag bookmark-tag-${tag.color === 'lilac' ? 'lavender' : tag.color}`}
                          >
                            <div className="bookmark-tag-shape" />
                            <span className="bookmark-tag-text">{tag.name}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {editMode && (
                      <span
                        className={`checkbox-wrapper ${selected.has(question.id) ? 'checked' : ''}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          toggleSelect(question.id)
                        }}
                      />
                    )}

                    <div
                      className="zg-question-main"
                      style={{ paddingRight: questionTags.length > 0 && !editMode ? 32 : 0 }}
                    >
                      <div className="zg-question-tags">
                        <span className={`tag tag-${typeColor} type-chip`}>
                          {question.type === 'choice' && question.multiple ? '多选题' : type.label}
                        </span>
                        <span className={`tag tag-${diff.color}`}>{diff.label}</span>
                        {question.favorite && <span className="tag tag-lavender">收藏</span>}
                        {question.explanation && <span className="tag tag-mint">有解析</span>}
                        {question.status === 'draft' && <span className="tag tag-rose">缺答案</span>}
                      </div>
                      <div className="zg-question-text">{truncate(question.content, 80)}</div>
                    </div>

                    {!editMode && (
                      <div className="zg-question-side">
                        {activeSet && (
                          <button
                            className="btn btn-ghost zg-icon-btn"
                            title={question.setIds.includes(activeSet.id) ? '从题组移除' : '添加到题组'}
                            onClick={(event) => {
                              event.stopPropagation()
                              if (question.setIds.includes(activeSet.id)) void removeFromCurrentSet(question)
                              else void addQuestionsToSet([question.id], activeSet.id)
                            }}
                            style={{
                              color: question.setIds.includes(activeSet.id)
                                ? 'var(--accent-text)'
                                : 'var(--ink-3)',
                            }}
                          >
                            {question.setIds.includes(activeSet.id) ? <Check size={14} /> : <Plus size={14} />}
                          </button>
                        )}
                        <button
                          className="btn btn-ghost zg-icon-btn"
                          title="管理标签"
                          onClick={(event) => {
                            event.stopPropagation()
                            setTagging(question)
                          }}
                        >
                          <TagIcon size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {pageCount > 1 && (
              <div className="zg-pagination">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {currentPage} / {pageCount}
                </span>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                  disabled={currentPage === pageCount}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {creatingSet && (
        <Modal
          title="新建题组"
          onClose={() => setCreatingSet(false)}
          actions={
            <>
              <button className="btn btn-outline" onClick={() => setCreatingSet(false)}>
                取消
              </button>
              <button className="btn btn-gold" onClick={createSet}>
                保存
              </button>
            </>
          }
        >
          <input
            className="input"
            placeholder="题组名称"
            value={newSetName}
            onChange={(event) => setNewSetName(event.target.value)}
            autoFocus
            style={{ marginTop: 8 }}
          />
          <div style={{ marginTop: 14 }}>
            <div className="zg-field-label">图标</div>
            <div className="zg-icon-picker">
              {['folder', 'book-open', 'file-text', 'brain', 'star', 'clock', 'target', 'bookmark', 'lightbulb', 'layers', 'hash'].map(
                (icon) => (
                  <button
                    key={icon}
                    onClick={() => setNewSetIcon(icon)}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 8,
                      border: `2px solid ${newSetIcon === icon ? COLORS[newSetColor].solid : 'var(--line-strong)'}`,
                      background: newSetIcon === icon ? COLORS[newSetColor].solid : 'var(--surface-2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: newSetIcon === icon ? 'var(--surface)' : 'var(--ink-2)',
                    }}
                  >
                    <SetGlyph icon={icon} size={18} />
                  </button>
                ),
              )}
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="zg-field-label">颜色</div>
            <div className="zg-color-picker">
              {SET_COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => setNewSetColor(color)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 4,
                    background: COLORS[color].solid,
                    border:
                      newSetColor === color
                        ? '2px solid var(--ink)'
                        : '2px solid transparent',
                  }}
                  aria-label={COLORS[color].name}
                />
              ))}
            </div>
          </div>
        </Modal>
      )}

      {addToSetOpen && (
        <Modal
          title="添加到题组"
          onClose={() => setAddToSetOpen(false)}
          actions={
            <>
              <button className="btn btn-outline" onClick={() => setAddToSetOpen(false)}>
                取消
              </button>
              <button className="btn btn-gold" onClick={addSelectedToSet} disabled={!targetSet}>
                确认添加
              </button>
            </>
          }
        >
          <div className="zg-modal-desc">已选 {selected.size} 道题目，请选择目标题组：</div>
          <div className="zg-set-picker">
            {sets.map((set) => (
              <button
                key={set.id}
                className="zg-set-option"
                data-active={targetSet === set.id}
                onClick={() => setTargetSet(set.id)}
                style={{
                  borderColor:
                    targetSet === set.id ? COLORS[set.color].solid : 'var(--line-strong)',
                  background: targetSet === set.id ? COLORS[set.color].bg : 'var(--surface)',
                }}
              >
                <span
                  className="zg-set-option-icon"
                  style={{
                    background: targetSet === set.id ? COLORS[set.color].solid : 'var(--surface-2)',
                    color: targetSet === set.id ? 'var(--surface)' : 'var(--ink-2)',
                  }}
                >
                  <SetGlyph icon={set.icon} size={16} />
                </span>
                <span>{set.name}</span>
              </button>
            ))}
            {sets.length === 0 && <div className="zg-set-empty">暂无题组，请先创建题组</div>}
          </div>
        </Modal>
      )}

      {tagging && (
        <TagManager
          tags={tags}
          selected={tagging.tags}
          onSave={async (ids) => {
            await saveQuestionTags(tagging, ids)
            setTagging(null)
          }}
          onClose={() => setTagging(null)}
        />
      )}
    </div>
  )
}
