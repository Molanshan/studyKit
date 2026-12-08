import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Highlighter,
  Pencil,
  Save,
  Tag as TagIcon,
  Trash2,
  Underline,
} from 'lucide-react'
import {
  countQuestionsBefore,
  db,
  deleteQuestions,
  getQuestionNeighbors,
  updateQuestion,
} from '../lib/db'
import { useAppStore } from '../lib/store'
import { useGo, useGoBack } from '../lib/go'
import { answerLetters } from '../lib/scoring'
import { DIFFICULTIES } from '../lib/constants'
import { SubPageHeader } from '../components/ui'
import { TagManager } from '../components/TagManager'
import { COLORS } from '../lib/constants'
import type { Question, QuestionAnnotation, Tag, ThemeColor } from '../types'

function tagClass(color: ThemeColor): string {
  return color === 'lilac' ? 'lavender' : color
}

const TYPE_COLOR: Record<Question['type'], ThemeColor> = {
  choice: 'sky',
  fill: 'mint',
  judge: 'peach',
  short: 'lemon',
  term: 'lilac',
}

function typeTagClass(question: Question): string {
  const color: ThemeColor =
    question.type === 'choice' && question.multiple ? 'lilac' : TYPE_COLOR[question.type]
  return tagClass(color)
}

const TYPE_LABEL: Record<Question['type'], string> = {
  choice: '选择题',
  fill: '填空题',
  judge: '判断题',
  short: '简答题',
  term: '名词解释',
}

function AutoTextarea({
  value,
  onChange,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  value: string
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight}px`
  }, [value])
  return <textarea ref={ref} value={value} onChange={onChange} {...props} />
}

function renderContent(content: string, annotations: QuestionAnnotation[]) {
  if (!content) return null
  const list = [...annotations]
    .filter((item) => item.start >= 0 && item.end <= content.length && item.end > item.start)
    .sort((a, b) => a.start - b.start)
  const nodes: ReactNode[] = []
  let cursor = 0
  list.forEach((annotation, index) => {
    if (annotation.start < cursor) return
    if (annotation.start > cursor) {
      nodes.push(<span key={`text-${index}`}>{content.slice(cursor, annotation.start)}</span>)
    }
    const text = content.slice(annotation.start, annotation.end)
    nodes.push(
      annotation.type === 'highlight' ? (
        <span
          key={`mark-${index}`}
          style={{ background: 'rgba(212, 188, 96, 0.4)', borderRadius: 2, padding: '0 1px' }}
        >
          {text}
        </span>
      ) : (
        <span
          key={`mark-${index}`}
          style={{
            textDecoration: 'underline',
            textUnderlineOffset: 3,
            textDecorationColor: 'var(--color-lavender-deep)',
          }}
        >
          {text}
        </span>
      ),
    )
    cursor = annotation.end
  })
  if (cursor < content.length) nodes.push(<span key="tail">{content.slice(cursor)}</span>)
  return nodes
}

export function QuestionDetail() {
  const { id } = useParams<{ id: string }>()
  const go = useGo()
  const goBack = useGoBack()
  const showToast = useAppStore((state) => state.showToast)

  const question = useLiveQuery(
    () => (id ? db.questions.get(id).then((value) => value ?? null) : null),
    [id],
    undefined,
  )
  const tags = useLiveQuery(() => db.tags.toArray(), [], [] as Tag[])
  const total = useLiveQuery(() => db.questions.count(), [], 0)
  const position = useLiveQuery(
    () =>
      question && typeof question.order === 'number'
        ? countQuestionsBefore(question.order)
        : Promise.resolve(0),
    [question?.id, question?.order],
    0,
  )
  const neighbors = useLiveQuery(
    () =>
      question && typeof question.order === 'number'
        ? getQuestionNeighbors(question.order)
        : Promise.resolve({ previous: null, next: null }),
    [question?.id, question?.order],
    { previous: null as Question | null, next: null as Question | null },
  )

  const [editing, setEditing] = useState(false)
  const [content, setContent] = useState('')
  const [answer, setAnswer] = useState('')
  const [explanation, setExplanation] = useState('')
  const [difficulty, setDifficulty] = useState(3)
  const [options, setOptions] = useState<Question['options']>([])
  const [tagIds, setTagIds] = useState<string[]>([])
  const [tagOpen, setTagOpen] = useState(false)
  const [selection, setSelection] = useState<{
    x: number
    y: number
    start: number
    end: number
  } | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setEditing(false)
    setSelection(null)
  }, [id])

  useEffect(() => {
    if (!question || editing) return
    setContent(question.content)
    setAnswer(question.answer)
    setExplanation(question.explanation)
    setDifficulty(question.difficulty ?? 3)
    setOptions(question.options)
    setTagIds(question.tags)
  }, [question?.id, question?.updatedAt, editing])

  useEffect(() => {
    const dismiss = () => setSelection(null)
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('.annotation-popover')) return
      setSelection(null)
    }
    window.addEventListener('scroll', dismiss, true)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('scroll', dismiss, true)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [])

  const selectedTags = useMemo(
    () => tags.filter((tag) => tagIds.includes(tag.id)),
    [tags, tagIds],
  )

  if (question === undefined) {
    return (
      <div className="page">
        <p className="muted" style={{ paddingTop: 60, textAlign: 'center' }}>
          正在读取题目…
        </p>
      </div>
    )
  }

  if (question === null) {
    return (
      <div className="page">
        <SubPageHeader title="题目详情" onBack={goBack} sector="SECTOR-Q" />
        <div className="zg-empty-state">
          <div className="zg-empty-title">题目不存在</div>
          <div className="zg-empty-desc">它可能已经被删除了。</div>
        </div>
      </div>
    )
  }

  const annotations = question.annotations ?? []
  const correctLetters = answerLetters(question.answer)

  const beginEdit = () => {
    setContent(question.content)
    setAnswer(question.answer)
    setExplanation(question.explanation)
    setDifficulty(question.difficulty ?? 3)
    setOptions(question.options)
    setTagIds(question.tags)
    setEditing(true)
  }

  const save = async () => {
    const contentChanged = content.trim() !== question.content
    await updateQuestion(question.id, {
      content: content.trim(),
      answer: answer.trim(),
      explanation: explanation.trim(),
      difficulty,
      options,
      tags: tagIds,
      blankCount:
        question.type === 'fill'
          ? Math.max(answer.split('|').filter(Boolean).length, 1)
          : question.blankCount,
      ...(contentChanged ? { annotations: [] } : {}),
    })
    setEditing(false)
    showToast('题目已更新', 'success')
  }

  const remove = async () => {
    if (!window.confirm('确定删除这道题目?')) return
    await deleteQuestions([question.id])
    goBack()
  }

  const toggleFavorite = async () => {
    await updateQuestion(question.id, { favorite: !question.favorite })
  }

  const handleSelection = () => {
    const element = contentRef.current
    const selected = window.getSelection()
    if (!element || !selected || selected.isCollapsed || selected.rangeCount === 0) {
      setSelection(null)
      return
    }
    const range = selected.getRangeAt(0)
    if (!element.contains(range.commonAncestorContainer)) {
      setSelection(null)
      return
    }
    const raw = range.toString()
    if (!raw.trim()) return
    const prefix = range.cloneRange()
    prefix.selectNodeContents(element)
    prefix.setEnd(range.startContainer, range.startOffset)
    const start = Math.max(0, Math.min(content.length, prefix.toString().length))
    const end = Math.max(start, Math.min(content.length, start + raw.length))
    if (end <= start) return
    const rect = range.getBoundingClientRect()
    setSelection({
      x: rect.left + rect.width / 2,
      y: Math.max(52, rect.top - 8),
      start,
      end,
    })
  }

  const applyAnnotation = async (type: QuestionAnnotation['type']) => {
    if (!selection) return
    const current = question.annotations ?? []
    const same = current.find(
      (annotation) => annotation.start === selection.start && annotation.end === selection.end,
    )
    let next: QuestionAnnotation[]
    if (same?.type === type) {
      next = current.filter((annotation) => annotation !== same)
    } else if (same) {
      next = current.map((annotation) =>
        annotation === same ? { ...annotation, type } : annotation,
      )
    } else {
      next = [...current, { start: selection.start, end: selection.end, type }]
    }
    await updateQuestion(question.id, { annotations: next })
    setSelection(null)
    window.getSelection()?.removeAllRanges()
  }

  const jumpTo = (target: Question | null) => {
    if (target) go(`/question/${target.id}`, { replace: true })
  }

  const currentNo = position + 1

  return (
    <div className="page" style={{ gap: 16, paddingBottom: total > 1 ? 72 : 0 }}>
      <SubPageHeader
        title="题目详情"
        onBack={goBack}
        sector="SECTOR-Q"
        actions={
          <>
            <button className="btn btn-ghost" onClick={() => void toggleFavorite()} aria-label="收藏">
              <Heart
                size={18}
                fill={question.favorite ? 'var(--color-rose)' : 'none'}
                color={question.favorite ? 'var(--color-rose)' : 'var(--ink-3)'}
              />
            </button>
            {editing ? (
              <>
                <button
                  className="btn btn-sm btn-outline"
                  style={{ padding: '6px 12px' }}
                  onClick={() => setEditing(false)}
                >
                  取消
                </button>
                <button
                  className="btn btn-sm btn-gold"
                  style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 4 }}
                  onClick={() => void save()}
                >
                  <Save size={14} /> 保存
                </button>
              </>
            ) : (
              <button
                className="btn btn-ghost"
                style={{ color: 'var(--accent-text)' }}
                onClick={beginEdit}
                aria-label="编辑"
              >
                <Pencil size={18} />
              </button>
            )}
            <button
              className="btn btn-ghost"
              style={{ color: 'var(--color-rose-deep)' }}
              onClick={() => void remove()}
              aria-label="删除"
            >
              <Trash2 size={18} />
            </button>
          </>
        }
      />

      <div style={{ display: 'flex', gap: 6 }}>
        <span className={`tag tag-${typeTagClass(question)} type-chip`}>
          {question.type === 'choice' && question.multiple
            ? '多选题'
            : TYPE_LABEL[question.type]}
        </span>
        {editing ? (
          <select
            className="input"
            value={difficulty}
            onChange={(event) => setDifficulty(Number(event.target.value))}
            style={{
              width: 'auto',
              padding: '3px 10px',
              fontSize: 12,
              borderRadius: 6,
            }}
          >
            {DIFFICULTIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="tag tag-sky">
            {DIFFICULTIES.find((item) => item.value === (question.difficulty ?? 3))?.label ?? '中等'}
          </span>
        )}
      </div>

      <div className="card" style={{ padding: 16, position: 'relative' }}>
        {editing ? (
          <>
            <div className="zg-field-label" style={{ fontSize: 13, marginBottom: 8 }}>
              题目内容
            </div>
            <AutoTextarea
              className="input"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={4}
              style={{ overflow: 'hidden', resize: 'none' }}
            />
          </>
        ) : (
          <div
            ref={contentRef}
            onMouseUp={handleSelection}
            onTouchEnd={handleSelection}
            style={{
              fontSize: 15,
              lineHeight: 1.8,
              color: 'var(--ink)',
              cursor: 'text',
              userSelect: 'text',
              minHeight: 60,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {renderContent(question.content, annotations)}
          </div>
        )}

        {selection && !editing && (
          <div
            className="annotation-popover"
            style={{ left: selection.x, top: selection.y }}
            role="toolbar"
            aria-label="文字标注"
          >
            <button
              className="btn btn-sm btn-ghost"
              style={{ background: 'rgba(212, 188, 96, 0.2)' }}
              onClick={() => void applyAnnotation('highlight')}
            >
              <Highlighter size={12} /> 记号笔
            </button>
            <button
              className="btn btn-sm btn-ghost"
              style={{ textDecoration: 'underline' }}
              onClick={() => void applyAnnotation('underline')}
            >
              <Underline size={12} /> 下划线
            </button>
          </div>
        )}
      </div>

      {annotations.length > 0 && (
        <div className="card" style={{ padding: 12 }}>
          <div className="zg-field-label" style={{ fontSize: 13, marginBottom: 6 }}>
            标注记录 ({annotations.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {annotations.map((annotation, index) => (
              <div
                key={`${annotation.start}-${annotation.end}-${index}`}
                style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}
              >
                <span
                  style={{
                    color:
                      annotation.type === 'highlight'
                        ? 'var(--color-sky-deep)'
                        : 'var(--color-lavender-deep)',
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {annotation.type === 'highlight' ? '记号笔' : '下划线'}
                </span>
                <span
                  style={{
                    flex: 1,
                    color: 'var(--ink-3)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  “{question.content.slice(annotation.start, annotation.end)}”
                </span>
                <button
                  className="btn btn-ghost zg-icon-only"
                  onClick={() =>
                    void updateQuestion(question.id, {
                      annotations: annotations.filter((item) => item !== annotation),
                    })
                  }
                  aria-label="删除标注"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {question.type === 'choice' && options.length > 0 && !editing && (
        <div className="card" style={{ padding: 12 }}>
          <div className="zg-field-label" style={{ fontSize: 13, marginBottom: 8 }}>
            选项
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {options.map((option, index) => {
              const active = correctLetters.includes(option.label.toUpperCase())
              return (
                <div
                  key={`${option.label}-${index}`}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    background: active ? 'var(--color-mint-bg)' : 'var(--bg-secondary)',
                    fontSize: 13,
                    lineHeight: 1.5,
                  }}
                >
                  {option.label}. {option.content}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {editing && question.type === 'choice' && options.length > 0 && (
        <div>
          <label className="zg-field-label" style={{ fontSize: 13 }}>
            选项
          </label>
          {options.map((option, index) => (
            <div key={`${option.label}-${index}`} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <span
                style={{
                  width: 32,
                  flex: '0 0 32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--ink-3)',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {option.label}
              </span>
              <input
                className="input"
                value={option.content}
                onChange={(event) =>
                  setOptions((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, content: event.target.value } : item,
                    ),
                  )
                }
              />
            </div>
          ))}
        </div>
      )}

      <div>
        <label className="zg-field-label" style={{ fontSize: 13 }}>
          正确答案
        </label>
        {editing ? (
          question.type === 'judge' ? (
            <div style={{ display: 'flex', gap: 8 }}>
              {['对', '错'].map((value) => (
                <button
                  key={value}
                  className={`btn btn-sm ${answer === value ? 'btn-primary' : 'btn-outline'}`}
                  style={{ flex: 1 }}
                  onClick={() => setAnswer(value)}
                >
                  {value === '对' ? '√ 正确' : '× 错误'}
                </button>
              ))}
            </div>
          ) : question.type === 'choice' ? (
            <input
              className="input"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="输入正确选项字母 (如 A)"
            />
          ) : (
            <AutoTextarea
              className="input"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              rows={2}
              placeholder="输入正确答案..."
              style={{ overflow: 'hidden', resize: 'none' }}
            />
          )
        ) : (
          <div
            className="card"
            style={{
              padding: 12,
              fontSize: 15,
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {answer || '未设置答案'}
          </div>
        )}
      </div>

      <div>
        <label className="zg-field-label" style={{ fontSize: 13 }}>
          解析
        </label>
        {editing ? (
          <AutoTextarea
            className="input"
            value={explanation}
            onChange={(event) => setExplanation(event.target.value)}
            rows={3}
            placeholder="输入解析..."
            style={{ overflow: 'hidden', resize: 'none' }}
          />
        ) : explanation ? (
          <div
            className="card"
            style={{
              padding: 12,
              fontSize: 15,
              lineHeight: 1.6,
              color: 'var(--ink-2)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {explanation}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>暂无解析</div>
        )}
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <label className="zg-field-label" style={{ fontSize: 13, marginBottom: 0 }}>
            标签
          </label>
          {!editing && (
            <button
              className="btn btn-ghost zg-icon-only"
              style={{ color: 'var(--accent-text)' }}
              onClick={() => setTagOpen(true)}
              aria-label="管理标签"
            >
              <TagIcon size={14} />
            </button>
          )}
        </div>
        {editing ? (
          tags.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
              暂无标签,{' '}
              <span
                style={{ color: 'var(--accent-text)', cursor: 'pointer' }}
                onClick={() => go('/tags')}
              >
                去创建
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {tags.map((tag) => {
                const on = tagIds.includes(tag.id)
                return (
                  <button
                    key={tag.id}
                    className={`btn btn-sm ${on ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() =>
                      setTagIds((current) =>
                        on ? current.filter((id) => id !== tag.id) : [...current, tag.id],
                      )
                    }
                  >
                    {tag.name}
                  </button>
                )
              })}
            </div>
          )
        ) : selectedTags.length > 0 ? (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {selectedTags.map((tag) => (
              <span
                key={tag.id}
                className={`tag tag-${tagClass(tag.color)}`}
                style={{
                  background: COLORS[tag.color]?.bg,
                  color: COLORS[tag.color]?.text,
                }}
              >
                {tag.name}
              </span>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
            暂无标签，点击右侧图标添加
          </div>
        )}
      </div>

      {total > 1 && (
        <div className="zg-question-nav">
          <button
            className="btn btn-ghost"
            onClick={() => jumpTo(neighbors.previous)}
            disabled={!neighbors.previous}
            style={{ opacity: neighbors.previous ? 1 : 0.5 }}
          >
            <ChevronLeft size={18} /> 上一题
          </button>
          <span>
            {currentNo} / {total}
          </span>
          <button
            className="btn btn-ghost"
            onClick={() => jumpTo(neighbors.next)}
            disabled={!neighbors.next}
            style={{ opacity: neighbors.next ? 1 : 0.5 }}
          >
            下一题 <ChevronRight size={18} />
          </button>
        </div>
      )}

      {tagOpen && (
        <TagManager
          tags={tags}
          selected={tagIds}
          onSave={async (ids) => {
            await updateQuestion(question.id, { tags: ids })
            setTagIds(ids)
            setTagOpen(false)
          }}
          onClose={() => setTagOpen(false)}
        />
      )}
    </div>
  )
}
