import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Pencil,
  Play,
  Star,
  Trash2,
  Underline,
  Undo2,
  X,
} from 'lucide-react'
import {
  countQuestionsBefore,
  db,
  deleteQuestions,
  getQuestionNeighbors,
  markMastered,
  removeWrong,
  saveSession,
  toggleFavorite,
  updateQuestion,
} from '../lib/db'
import { useAppStore } from '../lib/store'
import { createId, formatDateTime } from '../lib/utils'
import { EmptyState, Sheet } from '../components/ui'
import { QuestionEditor, toEditable, type EditableQuestion } from '../components/QuestionEditor'
import { QuestionView } from '../components/QuestionView'
import type { PracticeSession, Question, QuestionAnnotation, QuestionSet, Tag } from '../types'

export function QuestionDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const showToast = useAppStore((state) => state.showToast)

  const question = useLiveQuery(
    () => (id ? db.questions.get(id).then((value) => value ?? null) : null),
    [id],
    undefined,
  )
  const sets = useLiveQuery(() => db.questionSets.toArray(), [], [] as QuestionSet[])
  const tags = useLiveQuery(() => db.tags.toArray(), [], [] as Tag[])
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
  const wrong = useLiveQuery(
    async () => (id ? (await db.wrongQuestions.where('questionId').equals(id).first()) ?? null : null),
    [id],
  )

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<EditableQuestion | null>(null)
  const [draftSetIds, setDraftSetIds] = useState<string[]>([])
  const [draftTagIds, setDraftTagIds] = useState<string[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [note, setNote] = useState('')
  const [selection, setSelection] = useState<{
    x: number
    y: number
    start: number
    end: number
  } | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setEditing(false)
    setConfirmDelete(false)
    setSelection(null)
  }, [id])

  useEffect(() => {
    setNote(question?.note ?? '')
  }, [question?.id, question?.note])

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

  const activeWrong = useMemo(
    () => (wrong && !wrong.masteredAt ? wrong : null),
    [wrong],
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
        <EmptyState
          icon={<BookCheck size={24} />}
          title="题目不存在"
          description="它可能已经被删除了。"
          action={
            <button className="btn btn-primary" onClick={() => navigate('/library')}>
              返回题库
            </button>
          }
        />
      </div>
    )
  }

  const previousQuestion = neighbors.previous
  const nextQuestion = neighbors.next

  const openEditor = () => {
    setDraft(toEditable(question))
    setDraftSetIds(question.setIds)
    setDraftTagIds(question.tags)
    setEditing(true)
  }

  const saveEdit = async () => {
    if (!draft) return
    const blankCount =
      draft.type === 'fill' ? Math.max(draft.answer.split('|').filter(Boolean).length, 1) : 0
    const contentChanged = draft.content.trim() !== question.content
    await updateQuestion(question.id, {
      type: draft.type,
      multiple: draft.multiple,
      content: draft.content.trim(),
      options: draft.options.filter((option) => option.content.trim()),
      answer: draft.answer.trim(),
      explanation: draft.explanation.trim(),
      blankCount,
      difficulty: draft.difficulty,
      setIds: draftSetIds,
      tags: draftTagIds,
      // 题干变化后旧标注的字符偏移会失效，直接清空
      ...(contentChanged ? { annotations: [] } : {}),
    })
    setEditing(false)
    showToast('题目已更新', 'success')
  }

  const practiceOne = async () => {
    const session: PracticeSession = {
      id: createId('session_'),
      title: '练习 · 单题',
      sourceLabel: 'single',
      mode: 'practice',
      questionIds: [question.id],
      answers: {},
      selfGrades: {},
      currentIndex: 0,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      durationSec: 0,
    }
    await saveSession(session)
    navigate(`/practice/session?id=${session.id}`)
  }

  const handleSelection = () => {
    const el = contentRef.current
    const selected = window.getSelection()
    if (!el || !selected || selected.isCollapsed || selected.rangeCount === 0) {
      setSelection(null)
      return
    }
    const range = selected.getRangeAt(0)
    if (!el.contains(range.commonAncestorContainer)) {
      setSelection(null)
      return
    }
    const raw = range.toString()
    if (!raw.trim()) {
      setSelection(null)
      return
    }
    const prefix = range.cloneRange()
    prefix.selectNodeContents(el)
    prefix.setEnd(range.startContainer, range.startOffset)
    const start = Math.max(0, Math.min(question.content.length, prefix.toString().length))
    const end = Math.max(start, Math.min(question.content.length, start + raw.length))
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
    showToast(same?.type === type ? '已取消标注' : '标注已保存', 'success')
  }

  const removeAnnotation = async (annotation: QuestionAnnotation) => {
    await updateQuestion(question.id, {
      annotations: (question.annotations ?? []).filter((item) => item !== annotation),
    })
    showToast('标注已删除')
  }

  const annotations = question.annotations ?? []

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">题目详情</p>
          <h1>第 {position + 1} 题</h1>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft size={18} />
        </button>
      </header>

      <div className="card" onMouseUp={handleSelection} onTouchEnd={handleSelection}>
        <QuestionView question={question} sets={sets} tags={tags} contentRef={contentRef} />

        {wrong && (
          <div className="alert" style={{ marginTop: 14 }}>
            <BookCheck size={16} />
            <span>
              累计答错 {wrong.wrongCount} 次
              {wrong.lastWrongAt ? ` · 最近 ${formatDateTime(wrong.lastWrongAt)}` : ''}
              {wrong.masteredAt ? ' · 已标记掌握' : ''}
            </span>
          </div>
        )}

        <p className="tiny" style={{ marginTop: 12 }}>
          选中题干文字，可添加记号笔或下划线。
        </p>
      </div>

      {selection && (
        <div
          className="annotation-popover"
          style={{ left: selection.x, top: selection.y }}
          role="toolbar"
          aria-label="文字标注"
        >
          <button className="btn btn-ghost btn-sm" onClick={() => void applyAnnotation('highlight')}>
            <Highlighter size={13} />
            记号笔
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => void applyAnnotation('underline')}>
            <Underline size={13} />
            下划线
          </button>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setSelection(null)}
            aria-label="取消标注"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {annotations.length > 0 && (
        <div className="card">
          <div className="card-head">
            <h3>标注记录</h3>
            <span className="tiny">{annotations.length} 处</span>
          </div>
          <div className="annotation-list">
            {annotations.map((annotation, index) => (
              <div
                className="annotation-item"
                key={`${annotation.start}-${annotation.end}-${annotation.type}-${index}`}
              >
                <span className={`annotation-kind ${annotation.type}`}>
                  {annotation.type === 'highlight' ? '记号笔' : '下划线'}
                </span>
                <span className="annotation-text">
                  “{question.content.slice(annotation.start, annotation.end)}”
                </span>
                <button
                  className="btn btn-ghost btn-icon"
                  aria-label="删除标注"
                  onClick={() => void removeAnnotation(annotation)}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <h3>笔记与标注</h3>
          <span className="tiny">只保存在本机</span>
        </div>
        <textarea
          className="textarea"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="记录易错点、记忆口诀，或老师强调的重点"
        />
        <button
          className="btn btn-soft btn-sm"
          style={{ marginTop: 10 }}
          disabled={note === (question.note ?? '')}
          onClick={async () => {
            await updateQuestion(question.id, { note: note.trim() })
            showToast('笔记已保存', 'success')
          }}
        >
          保存笔记
        </button>
      </div>

      <div className="grid-2">
        <button
          className="btn btn-primary"
          onClick={async () => {
            await toggleFavorite(question.id)
            showToast(question.favorite ? '已取消收藏' : '已收藏')
          }}
        >
          <Star size={16} fill={question.favorite ? 'currentColor' : 'none'} />
          {question.favorite ? '取消收藏' : '收藏'}
        </button>
        <button className="btn" onClick={practiceOne}>
          <Play size={16} />
          练习这题
        </button>
      </div>

      {wrong && (
        <div className="grid-2">
          <button
            className="btn btn-soft"
            onClick={async () => {
              await markMastered(question.id, !activeWrong)
              showToast(activeWrong ? '已标记掌握' : '已移回待复习', 'success')
            }}
          >
            {activeWrong ? <Check size={16} /> : <Undo2 size={16} />}
            {activeWrong ? '标记已掌握' : '移回待复习'}
          </button>
          <button
            className="btn btn-ghost"
            style={{ color: 'var(--danger)' }}
            onClick={async () => {
              await removeWrong(question.id)
              showToast('已从错题本移除')
            }}
          >
            <Trash2 size={16} />
            移出错题本
          </button>
        </div>
      )}

      <div className="grid-2">
        <button className="btn" onClick={openEditor}>
          <Pencil size={16} />
          编辑题目
        </button>
        <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
          <Trash2 size={16} />
          删除题目
        </button>
      </div>

      <div className="grid-2">
        <button
          className="btn"
          disabled={!previousQuestion}
          onClick={() => previousQuestion && navigate(`/question/${previousQuestion.id}`)}
        >
          <ChevronLeft size={16} />
          上一题
        </button>
        <button
          className="btn"
          disabled={!nextQuestion}
          onClick={() => nextQuestion && navigate(`/question/${nextQuestion.id}`)}
        >
          下一题
          <ChevronRight size={16} />
        </button>
      </div>

      <Sheet
        open={editing && !!draft}
        title="编辑题目"
        onClose={() => setEditing(false)}
        footer={
          <>
            <button className="btn btn-block" onClick={() => setEditing(false)}>
              取消
            </button>
            <button className="btn btn-primary btn-block" onClick={saveEdit} disabled={!draft?.content.trim()}>
              保存
            </button>
          </>
        }
      >
        {draft && (
          <>
            <QuestionEditor value={draft} onChange={setDraft} />
            <div className="field" style={{ marginTop: 14 }}>
              <label>所属题集</label>
              {sets.length === 0 ? (
                <span className="tiny">还没有题集，去题库新建一个吧。</span>
              ) : (
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  {sets.map((set) => {
                    const active = draftSetIds.includes(set.id)
                    return (
                      <button
                        key={set.id}
                        className="chip"
                        data-active={active}
                        onClick={() =>
                          setDraftSetIds((ids) =>
                            active ? ids.filter((item) => item !== set.id) : [...ids, set.id],
                          )
                        }
                      >
                        {active && <Check size={13} />}
                        {set.name}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="field" style={{ marginTop: 14 }}>
              <label>标签</label>
              {tags.length === 0 ? (
                <span className="tiny">还没有标签，去「我的 → 标签管理」创建。</span>
              ) : (
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  {tags.map((tag) => {
                    const active = draftTagIds.includes(tag.id)
                    return (
                      <button
                        key={tag.id}
                        className="chip"
                        data-active={active}
                        onClick={() =>
                          setDraftTagIds((ids) =>
                            active ? ids.filter((item) => item !== tag.id) : [...ids, tag.id],
                          )
                        }
                      >
                        {active && <Check size={13} />}
                        {tag.name}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </Sheet>

      <Sheet
        open={confirmDelete}
        title="删除这道题？"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <button className="btn btn-block" onClick={() => setConfirmDelete(false)}>
              取消
            </button>
            <button
              className="btn btn-danger btn-block"
              onClick={async () => {
                await deleteQuestions([question.id])
                showToast('题目已删除')
                navigate('/library', { replace: true })
              }}
            >
              确认删除
            </button>
          </>
        }
      >
        <p className="muted" style={{ fontSize: 14 }}>
          删除后无法恢复，建议先确认已经导出备份。
        </p>
      </Sheet>
    </div>
  )
}
