import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
} from 'lucide-react'
import { db, clearSession, finishExam, getQuestionsByIds, saveSession } from '../lib/db'
import { useAppStore } from '../lib/store'
import { answerLetters, gradeQuestion } from '../lib/scoring'
import { TYPE_META } from '../lib/constants'
import type { ExamRecord, Question, QuestionType } from '../types'

/** 旧版答题卡按「选择 → 填空 → 判断 → 名词解释 → 简答」分组。 */
const TYPE_ORDER: QuestionType[] = ['choice', 'fill', 'judge', 'term', 'short']

function clock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(safe / 60)
  const rest = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export function PracticeSession() {
  const [params] = useSearchParams()
  const sessionId = params.get('id')
  const navigate = useNavigate()
  const settings = useAppStore((state) => state.settings)

  const session = useLiveQuery(
    async () => (sessionId ? ((await db.sessions.get(sessionId)) ?? null) : null),
    [sessionId],
  )
  const questions = useLiveQuery(
    async () => (session ? getQuestionsByIds(session.questionIds) : []),
    [session?.id],
    [] as Question[],
  )

  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [index, setIndex] = useState(0)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [now, setNow] = useState(Date.now())

  const sessionRef = useRef(session)

  useEffect(() => {
    sessionRef.current = session
  }, [session])

  useEffect(() => {
    if (!session || loadedId === session.id) return
    setLoadedId(session.id)
    setAnswers(session.answers ?? {})
    setIndex(Math.min(session.currentIndex ?? 0, Math.max(session.questionIds.length - 1, 0)))
  }, [session, loadedId])

  useEffect(() => {
    if (!session || loadedId !== session.id) return
    const timer = setTimeout(() => {
      const current = sessionRef.current
      if (!current) return
      void saveSession({
        ...current,
        answers,
        selfGrades: {},
        currentIndex: index,
        updatedAt: Date.now(),
      })
    }, 300)
    return () => clearTimeout(timer)
  }, [answers, index, session?.id, loadedId])

  useEffect(() => {
    if (!session || session.mode !== 'mock' || session.durationSec <= 0) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [session?.id, session?.mode, session?.durationSec])

  const total = questions.length
  const current = questions[index]
  const mode = session?.mode ?? 'practice'
  const remainingSec =
    session && session.mode === 'mock' && session.durationSec > 0
      ? Math.max(0, Math.round((session.startedAt + session.durationSec * 1000 - now) / 1000))
      : null

  const answeredCount = useMemo(
    () => questions.filter((question) => (answers[question.id] ?? '').trim() !== '').length,
    [questions, answers],
  )

  const groups = useMemo(
    () =>
      TYPE_ORDER.map((type) => ({
        type,
        items: questions
          .map((question, questionIndex) => ({ question, questionIndex }))
          .filter(({ question }) => question.type === type),
      })).filter((group) => group.items.length > 0),
    [questions],
  )

  const finish = useCallback(async () => {
    if (finishing) return
    const active = sessionRef.current
    if (!active || questions.length === 0) return
    setFinishing(true)

    const finishedAt = Date.now()
    const elapsedSec = Math.max(1, Math.round((finishedAt - active.startedAt) / 1000))
    const scores: Record<string, number> = {}
    const wrongBlanks: Record<string, number[]> = {}
    const correctIds: string[] = []
    const wrongIds: string[] = []
    const subjectiveIds: string[] = []
    let objectiveCorrect = 0

    for (const question of questions) {
      const answer = answers[question.id] ?? ''
      const subjective = question.type === 'short' || question.type === 'term'
      if (subjective) subjectiveIds.push(question.id)
      const result = gradeQuestion(question, answer, null, settings)
      scores[question.id] = result.score
      if (subjective) continue
      if (result.score >= 1) {
        correctIds.push(question.id)
        objectiveCorrect += 1
      } else if (answer.trim()) {
        wrongIds.push(question.id)
        if (result.wrongBlanks.length) wrongBlanks[question.id] = result.wrongBlanks
      }
    }

    const record: ExamRecord = {
      id: `exam_${finishedAt}_${Math.random().toString(36).slice(2, 7)}`,
      mode: active.mode,
      title: active.title,
      sourceLabel: active.sourceLabel,
      questionIds: questions.map((question) => question.id),
      answers,
      correctIds,
      wrongIds,
      subjectiveIds,
      selfGrades: {},
      scores,
      durationSec: active.durationSec,
      elapsedSec,
      total: questions.length,
      objectiveCorrect,
      subjectiveCorrect: 0,
      score: questions.length ? Math.round((objectiveCorrect / questions.length) * 100) : 0,
      finishedAt,
    }

    try {
      await finishExam({ record, wrongBlanks })
      await clearSession(active.id)
      navigate(`/result/${record.id}`, { replace: true })
    } catch (error) {
      console.error('提交练习失败:', error)
      setFinishing(false)
      window.alert('提交失败，请重试')
    }
  }, [answers, finishing, navigate, questions, settings])

  useEffect(() => {
    if (remainingSec === null || remainingSec > 0) return
    if (finishing || !session || questions.length === 0) return
    void finish()
  }, [remainingSec, finishing, session, questions.length, finish])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1))
      if (event.key === 'ArrowRight') {
        setIndex((value) => Math.min(questions.length - 1, value + 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [questions.length])

  const chooseOption = (label: string) => {
    if (!current) return
    setAnswers((previous) => {
      const selected = answerLetters(previous[current.id] ?? '')
      if (current.multiple) {
        const next = selected.includes(label)
          ? selected.filter((item) => item !== label)
          : [...selected, label].sort()
        return { ...previous, [current.id]: next.join('') }
      }
      return { ...previous, [current.id]: label }
    })
  }

  const setAnswer = (value: string) => {
    if (!current) return
    setAnswers((previous) => ({ ...previous, [current.id]: value }))
  }

  const requestExit = () => {
    const message = mode === 'mock' ? '确定退出考试? 成绩将被记录' : '确定退出练习?'
    if (!window.confirm(message)) return
    void finish()
  }

  if (!sessionId || session === undefined) {
    return (
      <div className="practice-shell zg-exam-shell">
        <div className="zg-exam-loading">加载中...</div>
      </div>
    )
  }

  if (!session || !current) {
    return (
      <div className="practice-shell zg-exam-shell">
        <div className="zg-exam-loading">
          <p>考试记录不存在</p>
          <button className="btn btn-primary" onClick={() => navigate('/practice')}>
            返回
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="practice-shell zg-exam-shell">
      <header className="zg-exam-top">
        <button className="btn btn-ghost zg-exam-back" onClick={requestExit} aria-label="退出">
          <ArrowLeft size={20} />
        </button>

        {mode === 'mock' && remainingSec !== null && (
          <div className={`zg-exam-timer ${remainingSec < 60 ? 'danger' : ''}`}>
            {clock(remainingSec)}
          </div>
        )}

        <button className="btn btn-ghost zg-exam-card-btn" onClick={() => setSheetOpen(true)}>
          <LayoutGrid size={16} />
          <span>答题卡</span>
          <em>
            {answeredCount}/{total}
          </em>
        </button>
      </header>

      <div className="zg-exam-scroll">
        <div className="card zg-exam-card">
          <div className="zg-exam-tags">
            <span className="tag tag-sky">第 {index + 1} 题</span>
            <span className="tag tag-mint type-chip">{TYPE_META[current.type].label}</span>
          </div>

          <div className="zg-exam-content">{current.content}</div>

          {current.type === 'choice' && (
            <div className="zg-exam-options">
              {current.options.map((option) => {
                const selected = answerLetters(answers[current.id] ?? '').includes(
                  option.label.toUpperCase(),
                )
                return (
                  <button
                    key={option.label}
                    className="zg-exam-option"
                    data-selected={selected}
                    onClick={() => chooseOption(option.label)}
                  >
                    {option.label.toUpperCase()}. {option.content}
                  </button>
                )
              })}
            </div>
          )}

          {current.type === 'judge' && (
            <div className="zg-exam-judge">
              {(['√', '×'] as const).map((value) => (
                <button
                  key={value}
                  className={`btn btn-lg ${answers[current.id] === value ? 'btn-sky' : 'btn-outline'}`}
                  onClick={() => setAnswer(value)}
                >
                  {value === '√' ? '√ 正确' : '× 错误'}
                </button>
              ))}
            </div>
          )}

          {(current.type === 'fill' ||
            current.type === 'short' ||
            current.type === 'term') && (
            <textarea
              className="input zg-exam-textarea"
              placeholder={current.type === 'fill' ? '填写答案...' : '输入你的回答...'}
              value={answers[current.id] ?? ''}
              onChange={(event) => setAnswer(event.target.value)}
              rows={current.type === 'fill' ? 2 : 4}
            />
          )}
        </div>
      </div>

      <footer className="zg-exam-foot">
        <button
          className="btn btn-ghost zg-exam-circle"
          onClick={() => setIndex((value) => Math.max(0, value - 1))}
          disabled={index === 0}
        >
          <ChevronLeft size={20} />
        </button>

        {index < total - 1 ? (
          <button
            className="btn btn-ghost zg-exam-circle"
            onClick={() => setIndex((value) => Math.min(total - 1, value + 1))}
          >
            <ChevronRight size={20} />
          </button>
        ) : (
          <button className="btn btn-gold zg-exam-submit" onClick={() => void finish()} disabled={finishing}>
            <Check size={16} />
            {finishing ? '提交中…' : '提交'}
          </button>
        )}
      </footer>

      {sheetOpen && (
        <div className="zg-exam-sheet-mask" onClick={() => setSheetOpen(false)}>
          <div className="zg-exam-sheet" onClick={(event) => event.stopPropagation()}>
            <div className="zg-exam-sheet-head">
              <span>答题卡</span>
              <em>
                {answeredCount}/{total} 已答
              </em>
            </div>

            <div className="zg-exam-sheet-groups">
              {groups.map((group) => (
                <div key={group.type}>
                  <div className="zg-exam-sheet-label">{TYPE_META[group.type].label}</div>
                  <div className="zg-exam-sheet-grid">
                    {group.items.map(({ question, questionIndex }) => {
                      const active = questionIndex === index
                      const answered = (answers[question.id] ?? '').trim() !== ''
                      return (
                        <button
                          key={question.id}
                          className="zg-exam-sheet-cell"
                          data-state={active ? 'current' : answered ? 'answered' : 'empty'}
                          onClick={() => {
                            setIndex(questionIndex)
                            setSheetOpen(false)
                          }}
                        >
                          {questionIndex + 1}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
