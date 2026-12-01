import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BookX,
  CheckCircle2,
  ChevronRight,
  Clock,
  FolderInput,
  Heart,
  Minus,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { db, saveSession } from '../lib/db'
import { EXAM_DURATIONS, QUESTION_VIEWS } from '../lib/constants'
import { countBySet, countByType, countFavorites, viewKeyOf } from '../lib/questionQuery'
import { useAppStore } from '../lib/store'
import { createId, formatDateTime, shuffle } from '../lib/utils'
import { EmptyState, TypeBadge } from '../components/ui'
import type { ExamMode, PracticeSession, Question } from '../types'

type HubMode = 'exam' | 'training'
type PoolKind = 'all' | 'wrong' | 'favorite' | 'type' | 'set'

interface PoolSource {
  kind: PoolKind
  value?: string
}

function parseSource(raw: string | null): PoolSource {
  if (!raw || raw === 'all') return { kind: 'all' }
  if (raw === 'wrong') return { kind: 'wrong' }
  if (raw === 'favorite') return { kind: 'favorite' }
  if (raw.startsWith('set:')) return { kind: 'set', value: raw.slice(4) }
  if (raw.startsWith('type:')) return { kind: 'type', value: raw.slice(5) }
  return { kind: 'all' }
}

export function PracticeHub() {
  const [params] = useSearchParams()
  const sourceParam = params.get('source')
  const navigate = useNavigate()
  const showToast = useAppStore((state) => state.showToast)

  const questions = useLiveQuery(() => db.questions.toArray(), [], [] as Question[])
  const sets = useLiveQuery(() => db.questionSets.toArray(), [], [])
  const wrongList = useLiveQuery(() => db.wrongQuestions.toArray(), [], [])
  const exams = useLiveQuery(
    () => db.examRecords.orderBy('finishedAt').reverse().toArray(),
    [],
    [],
  )

  const [mode, setMode] = useState<HubMode>('exam')
  const [source, setSource] = useState<PoolSource>(() => parseSource(sourceParam))
  const [timeLimit, setTimeLimit] = useState(30)
  const [counts, setCounts] = useState<Record<string, number>>({})

  useEffect(() => {
    const next = parseSource(sourceParam)
    setSource((previous) =>
      previous.kind === next.kind && previous.value === next.value ? previous : next,
    )
  }, [sourceParam])

  const activeWrongIds = useMemo(
    () => new Set(wrongList.filter((item) => !item.masteredAt).map((item) => item.questionId)),
    [wrongList],
  )

  const pool = useMemo(() => {
    switch (source.kind) {
      case 'wrong':
        return questions.filter((question) => activeWrongIds.has(question.id))
      case 'favorite':
        return questions.filter((question) => question.favorite)
      case 'type':
        return questions.filter((question) => viewKeyOf(question) === source.value)
      case 'set':
        return questions.filter((question) => question.setIds.includes(source.value!))
      default:
        return questions
    }
  }, [questions, source, activeWrongIds])

  const available = useMemo(() => {
    const counts = countByType(pool)
    for (const view of QUESTION_VIEWS) {
      if (!counts.has(view.key)) counts.set(view.key, 0)
    }
    return counts
  }, [pool])

  const poolByView = useMemo(() => {
    const grouped = new Map<string, Question[]>()
    for (const question of pool) {
      const key = viewKeyOf(question)
      const list = grouped.get(key)
      if (list) list.push(question)
      else grouped.set(key, [question])
    }
    return grouped
  }, [pool])

  const questionCountBySet = useMemo(() => countBySet(questions), [questions])
  const favoriteCount = useMemo(() => countFavorites(questions), [questions])

  // 切换题库来源时默认全选，用户再按题型增减
  useEffect(() => {
    setCounts(Object.fromEntries(available))
  }, [available])

  const total = QUESTION_VIEWS.reduce((sum, view) => sum + (counts[view.key] ?? 0), 0)
  const activeWrong = activeWrongIds.size

  const sourceLabel = useMemo(() => {
    switch (source.kind) {
      case 'wrong':
        return '错题本'
      case 'favorite':
        return '我的收藏'
      case 'type':
        return QUESTION_VIEWS.find((view) => view.key === source.value)?.label ?? '指定题型'
      case 'set':
        return sets.find((set) => set.id === source.value)?.name ?? '题集'
      default:
        return '全部题目'
    }
  }, [source, sets])

  const sourceValue =
    source.kind === 'set'
      ? source.value ?? 'all'
      : source.kind === 'type'
        ? `type:${source.value}`
        : source.kind

  const setCount = (key: string, value: number) => {
    const max = available.get(key) ?? 0
    const safe = Math.floor(Number.isFinite(value) ? value : 0)
    setCounts((previous) => ({ ...previous, [key]: Math.max(0, Math.min(max, safe)) }))
  }

  const start = async () => {
    if (total === 0) {
      showToast('先选择至少一道题', 'error')
      return
    }
    const picked: string[] = []
    for (const view of QUESTION_VIEWS) {
      const want = counts[view.key] ?? 0
      if (want <= 0) continue
      const list = shuffle(poolByView.get(view.key) ?? [])
      picked.push(...list.slice(0, want).map((question) => question.id))
    }
    const session: PracticeSession = {
      id: createId('session_'),
      title: `${mode === 'exam' ? '模拟考试' : '练习'} · ${sourceLabel}`,
      sourceLabel: source.kind === 'set' ? `set:${source.value}` : source.kind,
      mode: (mode === 'exam' ? 'mock' : 'practice') as ExamMode,
      questionIds: picked,
      answers: {},
      selfGrades: {},
      currentIndex: 0,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      durationSec: mode === 'exam' ? timeLimit * 60 : 0,
    }
    await saveSession(session)
    navigate(`/practice/session?id=${session.id}`)
  }

  if (questions.length === 0) {
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <p className="eyebrow">练题</p>
            <h1>开始一次练习</h1>
          </div>
        </header>
        <EmptyState
          icon={<Play size={24} />}
          title="题库还是空的"
          description="先导入一份复习题，或载入示例题库，再回来开始模拟考试。"
          action={
            <button className="btn btn-primary" onClick={() => navigate('/import')}>
              去导入题目
            </button>
          }
        />
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">练题</p>
          <h1>今天怎么练</h1>
        </div>
        <span className="badge">{questions.length} 道题</span>
      </header>

      <div className="segmented">
        <button data-active={mode === 'exam'} onClick={() => setMode('exam')}>
          <Clock size={14} style={{ marginRight: 5 }} />
          模拟考试
        </button>
        <button data-active={mode === 'training'} onClick={() => setMode('training')}>
          <Play size={14} style={{ marginRight: 5 }} />
          自由练习
        </button>
      </div>

      <div className="card" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-line)' }}>
        <div className="row" style={{ gap: 12 }}>
          <div className="empty-icon" style={{ width: 46, height: 46, flex: '0 0 46px' }}>
            {mode === 'exam' ? <Clock size={21} /> : <Play size={21} />}
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--accent-ink)' }}>
              {mode === 'exam' ? '模拟考试模式' : '自由练习模式'}
            </div>
            <div className="tiny" style={{ marginTop: 2 }}>
              {mode === 'exam'
                ? `限时答题，交卷后统一判分，共 ${pool.length} 道题可选`
                : `不限时间，边答边看解析，共 ${pool.length} 道题可选`}
            </div>
          </div>
        </div>
      </div>

      {source.kind !== 'all' && source.kind !== 'set' && (
        <div className="row-between" style={{ padding: '0 4px' }}>
          <span className="tiny">
            当前来源：<strong>{sourceLabel}</strong> · {pool.length} 题
          </span>
          <button className="btn btn-ghost btn-sm" onClick={() => setSource({ kind: 'all' })}>
            <X size={13} />
            恢复全部
          </button>
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <h3>题库来源</h3>
          <span className="tiny">{pool.length} 题</span>
        </div>
        <div className="select-wrap">
          <FolderInput size={16} />
          <select
            className="select"
            value={sourceValue}
            onChange={(event) => {
              const value = event.target.value
              if (value === 'all') {
                setSource({ kind: 'all' })
              } else if (value === 'wrong') {
                setSource({ kind: 'wrong' })
              } else if (value === 'favorite') {
                setSource({ kind: 'favorite' })
              } else if (value.startsWith('type:')) {
                setSource({ kind: 'type', value: value.slice(5) })
              } else {
                setSource({ kind: 'set', value })
              }
            }}
          >
            <option value="all">全部题目（{questions.length}）</option>
            <option value="wrong">错题本（{activeWrong}）</option>
            <option value="favorite">我的收藏（{favoriteCount}）</option>
            {source.kind === 'type' && (
              <option value={`type:${source.value}`}>
                {sourceLabel}（{pool.length}）
              </option>
            )}
            {sets.map((set) => (
              <option key={set.id} value={set.id}>
                {set.name}（{questionCountBySet.get(set.id) ?? 0}）
              </option>
            ))}
          </select>
        </div>
      </div>

      {pool.length === 0 ? (
        <EmptyState
          icon={<BookX size={24} />}
          title={`${sourceLabel}里还没有题目`}
          description="换一个题库来源，或先去题库里添加题目。"
          action={
            <button className="btn btn-primary" onClick={() => setSource({ kind: 'all' })}>
              查看全部题目
            </button>
          }
        />
      ) : (
        <>
          <div className="card">
            <div className="card-head">
              <h3>题目数量</h3>
              <span className="tiny" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                共 {total} 题
              </span>
            </div>
            <div className="stack" style={{ gap: 4 }}>
              {QUESTION_VIEWS.map((view) => {
                const max = available.get(view.key) ?? 0
                if (max === 0) return null
                const value = counts[view.key] ?? 0
                return (
                  <div className="count-row" key={view.key}>
                    <TypeBadge type={view.type} multiple={view.multiple} />
                    <span className="count-label">{view.label}</span>
                    <span className="tiny">最多 {max}</span>
                    <div className="stepper">
                      <button
                        onClick={() => setCount(view.key, value - 1)}
                        disabled={value <= 0}
                        aria-label={`减少${view.label}`}
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={max}
                        value={value}
                        onChange={(event) => setCount(view.key, Number(event.target.value))}
                        aria-label={`${view.label}数量`}
                      />
                      <button
                        onClick={() => setCount(view.key, value + 1)}
                        disabled={value >= max}
                        aria-label={`增加${view.label}`}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="row" style={{ gap: 8, marginTop: 12 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setCounts(Object.fromEntries(available))}>
                全选
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setCounts(Object.fromEntries(QUESTION_VIEWS.map((view) => [view.key, 0])))}
              >
                清空
              </button>
            </div>
          </div>

          {mode === 'exam' && (
            <div className="card">
              <div className="card-head">
                <h3>时间限制</h3>
                <span className="tiny">{timeLimit} 分钟</span>
              </div>
              <div className="chip-row">
                {EXAM_DURATIONS.map((value) => (
                  <button
                    key={value}
                    className="chip"
                    data-active={timeLimit === value}
                    onClick={() => setTimeLimit(value)}
                  >
                    {value} 分钟
                  </button>
                ))}
              </div>
              <div className="row" style={{ gap: 8, marginTop: 10 }}>
                <span className="tiny">自定义</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={180}
                  value={timeLimit}
                  onChange={(event) =>
                    setTimeLimit(
                      Math.max(1, Math.min(180, Math.floor(Number(event.target.value) || 1))),
                    )
                  }
                  style={{ width: 96 }}
                  aria-label="自定义考试时长（分钟）"
                />
                <span className="tiny">分钟</span>
              </div>
            </div>
          )}

          <button className="btn btn-primary btn-block" onClick={start} disabled={total === 0}>
            <Play size={16} />
            {mode === 'exam' ? '开始考试' : '开始练习'}
          </button>
        </>
      )}

      <div className="grid-2">
        <button className="card" style={{ textAlign: 'left' }} onClick={() => navigate('/wrong')}>
          <BookX size={19} color="var(--accent)" />
          <div style={{ fontWeight: 700, marginTop: 8, fontSize: 14 }}>错题本</div>
          <div className="tiny">{activeWrong} 道待复习</div>
        </button>
        <button className="card" style={{ textAlign: 'left' }} onClick={() => navigate('/favorites')}>
          <Heart size={19} color="var(--accent)" />
          <div style={{ fontWeight: 700, marginTop: 8, fontSize: 14 }}>我的收藏</div>
          <div className="tiny">{favoriteCount} 道题目</div>
        </button>
      </div>

      {exams.length > 0 && (
        <div className="stack">
          <div className="section-title">
            <h2>最近记录</h2>
            <button className="tiny" style={{ background: 'none', border: 'none' }} onClick={() => navigate('/history')}>
              查看全部（{exams.length}）
            </button>
          </div>
          {exams.slice(0, 5).map((exam) => (
            <div
              key={exam.id}
              className="card"
              style={{ padding: '13px 15px', cursor: 'pointer' }}
              onClick={() => navigate(`/result/${exam.id}`)}
            >
              <div className="row" style={{ gap: 12 }}>
                <div
                  className="type-dot"
                  style={{
                    width: 42,
                    height: 42,
                    background: exam.score >= 60 ? 'var(--success-soft)' : 'var(--danger-soft)',
                    color: exam.score >= 60 ? 'var(--success)' : 'var(--danger)',
                    fontSize: 13,
                  }}
                >
                  {Math.round(exam.score)}
                </div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 14,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {exam.title}
                  </div>
                  <div className="tiny">
                    {exam.total} 题 · 得分 {Math.round(exam.score)}% · {formatDateTime(exam.finishedAt)}
                  </div>
                </div>
                <button
                  className="btn btn-ghost btn-icon"
                  aria-label="删除记录"
                  onClick={async (event) => {
                    event.stopPropagation()
                    await db.examRecords.delete(exam.id)
                  }}
                >
                  <Trash2 size={15} />
                </button>
                <ChevronRight size={16} color="var(--ink-3)" />
              </div>
            </div>
          ))}
        </div>
      )}

      <button className="card" style={{ textAlign: 'left' }} onClick={() => navigate('/library')}>
        <div className="row-between">
          <div className="row" style={{ gap: 10 }}>
            <CheckCircle2 size={18} color="var(--accent)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>题库管理</div>
              <div className="tiny">查看、编辑题目和题集</div>
            </div>
          </div>
          <ArrowRight size={16} color="var(--ink-3)" />
        </div>
      </button>
    </div>
  )
}
