import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Home, Lightbulb, RotateCcw } from 'lucide-react'
import { db, getQuestionsByIds } from '../lib/db'
import { QUESTION_VIEWS, questionViewOf, viewKeyOf } from '../lib/constants'
import { answerLetters } from '../lib/scoring'
import { normalizeJudge } from '../lib/parser/classify'
import { formatTime } from '../lib/utils'
import { ResultIllustration } from '../components/Illustrations'
import { useGo } from '../lib/go'
import type { ExamRecord, Question, QuestionType } from '../types'

const TYPE_ORDER: QuestionType[] = ['choice', 'fill', 'judge', 'term', 'short']

function isSubjective(question: Question): boolean {
  return question.type === 'short' || question.type === 'term'
}

function isAnswered(record: ExamRecord, question: Question): boolean {
  return (record.answers[question.id] ?? '').trim() !== ''
}

function isCorrect(record: ExamRecord, question: Question): boolean {
  if (isSubjective(question)) return false
  return (record.scores[question.id] ?? 0) >= 1
}

function tagStyle(background: string, color: string) {
  return { background, color }
}

export function Result() {
  const { id } = useParams<{ id: string }>()
  const go = useGo()
  const [selected, setSelected] = useState<number | null>(null)

  useEffect(() => {
    setSelected(null)
  }, [id])

  const record = useLiveQuery(
    async () => (id ? ((await db.examRecords.get(id)) ?? null) : null),
    [id],
  )
  const questions = useLiveQuery(
    async () => (record ? getQuestionsByIds(record.questionIds) : []),
    [record?.id],
    [] as Question[],
  )

  const ordered = useMemo(() => {
    if (!record) return [] as Question[]
    const byId = new Map(questions.map((question) => [question.id, question]))
    return record.questionIds
      .map((questionId) => byId.get(questionId))
      .filter((question): question is Question => !!question)
      .sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type))
  }, [record, questions])

  const groups = useMemo(
    () =>
      QUESTION_VIEWS.map((view) => ({
        key: view.key,
        label: view.label,
        items: ordered
          .map((question, questionIndex) => ({ question, questionIndex }))
          .filter(({ question }) => viewKeyOf(question) === view.key),
      })).filter((group) => group.items.length > 0),
    [ordered],
  )

  if (record === undefined) {
    return <div className="practice-shell zg-result-shell"><div className="zg-result-loading">加载中...</div></div>
  }

  if (!record) {
    return (
      <div className="practice-shell zg-result-shell">
        <div className="zg-result-loading">
          <p>考试记录不存在</p>
          <button className="btn btn-primary" onClick={() => go('/')}>
            返回首页
          </button>
        </div>
      </div>
    )
  }

  if (record.total > 0 && ordered.length === 0) {
    return <div className="practice-shell zg-result-shell"><div className="zg-result-loading">加载中...</div></div>
  }

  const correctCount = record.correctIds?.length ?? record.objectiveCorrect ?? 0
  const percentage = record.total > 0 ? Math.round((correctCount / record.total) * 100) : 0
  const pass = percentage >= 60
  const selectedQuestion = selected === null ? null : ordered[selected]

  return (
    <div className="practice-shell zg-result-shell">
      <div className="zg-result-scroll">
        <div className="zg-result-hero">
          <ResultIllustration style={{ width: 80, height: 80, margin: '0 auto 12px' }} />
          <div className="sector-id">SECTOR-RES</div>
          <h1 className="gold-title zg-result-title">考试完成</h1>
          <p className="zg-result-subtitle">
            {percentage === 0
              ? '菜就多练!'
              : pass
                ? '干得不错, 继续加油!'
                : '再接再厉, 下次一定更好!'}
          </p>
        </div>

        <div className="card-gold zg-result-score">
          <div
            className="zg-result-percent"
            style={{ color: pass ? 'var(--accent-text)' : 'var(--danger)' }}
          >
            {percentage}%
          </div>
          <div className="zg-result-correct">
            {correctCount} / {record.total} 题正确
          </div>
          <div className="zg-result-stats">
            <div>
              <strong>{formatTime(record.elapsedSec)}</strong>
              <span>用时</span>
            </div>
            <div>
              <strong>{record.total}</strong>
              <span>总题数</span>
            </div>
            <div>
              <strong>{correctCount}</strong>
              <span>正确</span>
            </div>
          </div>
        </div>

        <section className="zg-result-section">
          <div className="zg-result-section-head">
            <h2>答题卡</h2>
            <div className="zg-result-legend">
              <span><i style={{ background: 'var(--color-mint-deep)' }} />正确</span>
              <span><i style={{ background: 'var(--color-rose-deep)' }} />错误</span>
              <span><i style={{ background: 'var(--color-sky)' }} />已作答</span>
              <span><i className="empty" />未答</span>
            </div>
          </div>

          <div className="zg-result-groups">
            {groups.map((group) => (
              <div key={group.key}>
                <div className="zg-result-group-label">{group.label}</div>
                <div className="zg-result-grid">
                  {group.items.map(({ question, questionIndex }) => {
                    const subjective = isSubjective(question)
                    const answered = isAnswered(record, question)
                    const correct = answered && isCorrect(record, question)
                    const state = !answered
                      ? 'empty'
                      : subjective
                        ? 'answered'
                        : correct
                          ? 'correct'
                          : 'wrong'
                    return (
                      <button
                        key={question.id}
                        className="zg-result-cell"
                        data-state={state}
                        data-selected={selected === questionIndex}
                        onClick={() =>
                          setSelected((previous) =>
                            previous === questionIndex ? null : questionIndex,
                          )
                        }
                      >
                        {questionIndex + 1}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {selectedQuestion && selected !== null && (
          <ResultDetail
            record={record}
            question={selectedQuestion}
            index={selected}
            total={ordered.length}
            onSelect={setSelected}
          />
        )}
      </div>

      <footer className="zg-result-foot">
        <button className="btn btn-outline" onClick={() => go('/')}>
          <Home size={16} /> 返回首页
        </button>
        <button className="btn btn-gold" onClick={() => go('/practice')}>
          <RotateCcw size={16} /> 再来一次
        </button>
      </footer>
    </div>
  )
}

function ResultDetail({
  record,
  question,
  index,
  total,
  onSelect,
}: {
  record: ExamRecord
  question: Question
  index: number
  total: number
  onSelect: (index: number) => void
}) {
  const subjective = isSubjective(question)
  const answer = record.answers[question.id] ?? ''
  const answered = answer.trim() !== ''
  const correct = answered && isCorrect(record, question)
  const border = subjective
    ? 'var(--color-sky)'
    : correct
      ? 'var(--color-mint-deep)'
      : 'var(--color-rose-deep)'

  const status = subjective
    ? answered
      ? { label: '已作答', ...tagStyle('var(--color-sky-bg)', 'var(--color-sky-deep)') }
      : { label: '未作答', ...tagStyle('var(--bg-secondary)', 'var(--text-tertiary)') }
    : correct
      ? { label: '正确', ...tagStyle('var(--color-mint-bg)', 'var(--color-mint-deep)') }
      : { label: '错误', ...tagStyle('var(--color-rose-bg)', 'var(--color-rose-deep)') }

  const correctLetters = answerLetters(question.answer)
  const chosenLetters = answerLetters(answer)
  const expectedJudge = normalizeJudge(question.answer)
  const chosenJudge = normalizeJudge(answer)
  const expectedSymbol = expectedJudge === '对' ? '√' : expectedJudge === '错' ? '×' : ''
  const chosenSymbol = chosenJudge === '对' ? '√' : chosenJudge === '错' ? '×' : ''

  return (
    <div className="card zg-result-detail" style={{ borderLeftColor: border }}>
      <div className="zg-result-detail-tags">
        <span className="tag tag-sky">第 {index + 1} 题</span>
        <span className="tag tag-mint type-chip">{questionViewOf(question).label}</span>
        <span className="tag" style={{ background: status.background, color: status.color }}>
          {status.label}
        </span>
      </div>

      <div className="zg-result-detail-content">{question.content}</div>

      {question.type === 'choice' && question.options.length > 0 && (
        <div className="zg-result-options">
          {question.options.map((option) => {
            const label = option.label.toUpperCase()
            const isRight = correctLetters.includes(label)
            const isChosen = chosenLetters.includes(label)
            const state = isRight ? 'correct' : isChosen ? 'wrong' : 'plain'
            return (
              <div key={option.label} className="zg-result-option" data-state={state}>
                <span className="zg-result-option-key">{label}</span>
                <span>{option.content}</span>
                {isRight && <em>✓ 正确</em>}
                {!isRight && isChosen && <em>✗ 你的答案</em>}
              </div>
            )
          })}
        </div>
      )}

      {question.type === 'judge' && (
        <div className="zg-result-judge">
          {(['√', '×'] as const).map((value) => {
            const isRight = expectedSymbol === value
            const isChosen = chosenSymbol === value
            const state = isRight ? 'correct' : isChosen ? 'wrong' : 'plain'
            return (
              <div key={value} className="zg-result-judge-item" data-state={state}>
                {value === '√' ? '√ 正确' : '× 错误'}
                {isRight && <span>✓ 正确答案</span>}
                {!isRight && isChosen && <span>✗ 你的答案</span>}
              </div>
            )
          })}
        </div>
      )}

      {question.type === 'fill' && (
        <div className="zg-result-answer-lines">
          <div>
            正确答案:{' '}
            <strong style={{ color: 'var(--color-mint-deep)' }}>{question.answer || '未设置'}</strong>
          </div>
          {answered && (
            <div>
              你的答案:{' '}
              <strong
                style={{
                  color: correct ? 'var(--color-mint-deep)' : 'var(--color-rose-deep)',
                }}
              >
                {answer}
              </strong>
            </div>
          )}
        </div>
      )}

      {subjective && (
        <div className="zg-result-answer-lines">
          <div>
            参考答案:
            <div className="zg-result-long-answer">{question.answer || '未设置'}</div>
          </div>
          {answered && (
            <div>
              你的答案:
              <div className="zg-result-user-answer">{answer}</div>
            </div>
          )}
        </div>
      )}

      {question.explanation && (subjective ? answered : !correct) && (
        <div className="zg-result-explain">
          <div className="zg-result-explain-head">
            <Lightbulb size={12} /> 解析
          </div>
          <div>{question.explanation}</div>
        </div>
      )}

      <div className="zg-result-detail-nav">
        <button
          className="btn btn-ghost"
          disabled={index === 0}
          onClick={() => onSelect(index - 1)}
        >
          <ChevronLeft size={14} /> 上一题
        </button>
        <button
          className="btn btn-ghost"
          disabled={index >= total - 1}
          onClick={() => onSelect(index + 1)}
        >
          下一题 <ChevronRight size={14} />
        </button>
      </div>
    </div>
  )
}
