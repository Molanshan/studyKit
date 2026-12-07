import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  Clock,
  FolderInput,
  Trash2,
} from 'lucide-react'
import { db, saveSession } from '../lib/db'
import { TYPE_META } from '../lib/constants'
import { createId, shuffle } from '../lib/utils'
import type { ExamMode, PracticeSession, Question, QuestionType } from '../types'

type HubMode = 'exam' | 'training'
type SourceKind = 'all' | 'set' | 'wrong' | 'favorite'

interface Source {
  kind: SourceKind
  value?: string
}

const TYPE_ORDER: QuestionType[] = ['choice', 'fill', 'judge', 'term', 'short']

const TYPE_COLORS: Record<QuestionType, string> = {
  choice: '#8a9a72',
  fill: '#7a9a64',
  judge: '#d8a878',
  term: '#d4bc60',
  short: '#a89a78',
}

const TIME_PRESETS = [10, 15, 30, 60]

function parseSource(raw: string | null, setIds: Set<string>): Source {
  if (!raw || raw === 'all') return { kind: 'all' }
  if (raw === 'wrong' || raw === 'favorite') return { kind: raw }
  return setIds.has(raw) ? { kind: 'set', value: raw } : { kind: 'all' }
}

export function PracticeHub() {
  const navigate = useNavigate()
  const [params] = useSearchParams()

  const questions = useLiveQuery(() => db.questions.toArray(), [], [] as Question[])
  const sets = useLiveQuery(() => db.questionSets.orderBy('sortOrder').toArray(), [], [])
  const wrongList = useLiveQuery(() => db.wrongQuestions.toArray(), [], [])
  const exams = useLiveQuery(
    () => db.examRecords.orderBy('finishedAt').reverse().limit(5).toArray(),
    [],
    [],
  )

  const setIds = useMemo(() => new Set(sets.map((set) => set.id)), [sets])
  const [mode, setMode] = useState<HubMode>('exam')
  const [source, setSource] = useState<Source>(() => parseSource(params.get('source'), setIds))
  const [sourceOpen, setSourceOpen] = useState(false)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [selectedType, setSelectedType] = useState(0)
  const [timeLimit, setTimeLimit] = useState(30)
  const [customTime, setCustomTime] = useState(false)
  const [customHours, setCustomHours] = useState(0)
  const [customMinutes, setCustomMinutes] = useState(0)

  useEffect(() => {
    const next = parseSource(params.get('source'), setIds)
    setSource((previous) =>
      previous.kind === next.kind && previous.value === next.value ? previous : next,
    )
    // 只在 URL 来源变化时同步，避免 sets 载入后覆盖用户选择。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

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
      case 'set':
        return questions.filter((question) => question.setIds.includes(source.value ?? ''))
      default:
        return questions
    }
  }, [questions, source, activeWrongIds])

  const available = useMemo(() => {
    const map = new Map<QuestionType, number>()
    for (const type of TYPE_ORDER) map.set(type, 0)
    for (const question of pool) map.set(question.type, (map.get(question.type) ?? 0) + 1)
    return map
  }, [pool])

  const poolByType = useMemo(() => {
    const map = new Map<QuestionType, Question[]>()
    for (const question of pool) {
      const list = map.get(question.type)
      if (list) list.push(question)
      else map.set(question.type, [question])
    }
    return map
  }, [pool])

  useEffect(() => {
    setCounts({})
    setSelectedType(0)
  }, [source.kind, source.value])

  const activeTypes = TYPE_ORDER.filter((type) => (available.get(type) ?? 0) > 0)
  const currentNode = activeTypes[Math.min(selectedType, activeTypes.length - 1)]
  const total = TYPE_ORDER.reduce((sum, type) => sum + (counts[type] ?? 0), 0)
  const sourceLabel =
    source.kind === 'all'
      ? '全部题目'
      : source.kind === 'wrong'
        ? '错题本'
        : source.kind === 'favorite'
          ? '我的收藏'
          : (sets.find((set) => set.id === source.value)?.name ?? '题组')

  const setCount = (type: QuestionType, value: number) => {
    const max = available.get(type) ?? 0
    const safe = Math.floor(Number.isFinite(value) ? value : 0)
    setCounts((previous) => ({ ...previous, [type]: Math.max(0, Math.min(max, safe)) }))
  }

  const start = async () => {
    if (total === 0) return
    const picked: string[] = []
    for (const type of TYPE_ORDER) {
      const want = counts[type] ?? 0
      if (want <= 0) continue
      const list = shuffle(poolByType.get(type) ?? [])
      picked.push(...list.slice(0, want).map((question) => question.id))
    }
    if (picked.length === 0) return
    const session: PracticeSession = {
      id: createId('session_'),
      title: `${mode === 'exam' ? '模拟考试' : '练习'} · ${sourceLabel}`,
      sourceLabel:
        source.kind === 'set' ? `set:${source.value}` : source.kind,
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

  const deleteRecord = async (id: string) => {
    if (!window.confirm('确定删除此记录?')) return
    await db.examRecords.delete(id)
  }

  return (
    <div className="zg-practice">
      <div className="zg-practice-title">
        <BookOpen size={22} color="var(--accent-solid)" />
        <h1>练题</h1>
        <span className="sector-id">SECTOR-PRA</span>
      </div>

      <div className="zg-segmented">
        <button data-active={mode === 'exam'} onClick={() => setMode('exam')}>
          <Clock size={14} /> 模拟考试
        </button>
        <button data-active={mode === 'training'} onClick={() => setMode('training')}>
          <BookOpen size={14} /> 练习
        </button>
      </div>

      <div className="zg-practice-hero">
        <ExamIllustration />
        <div>
          <div className="zg-practice-hero-title">
            {mode === 'exam' ? '模拟考试模式' : '自由练习模式'}
          </div>
          <div className="zg-practice-hero-desc">
            {mode === 'exam'
              ? `限时答题, 共有 ${questions.length} 道题目可供考试`
              : `不限时间, 做完即可提交, 共有 ${questions.length} 道题目`}
          </div>
        </div>
      </div>

      <div className="zg-practice-stack">
        <div className="card zg-source-card">
          <div className="zg-label-row">
            <span className="zg-card-label">
              <FolderInput size={12} /> 题库来源
            </span>
          </div>
          <div className="zg-source-wrap">
            <button className="zg-source-button" onClick={() => setSourceOpen((value) => !value)}>
              <span>
                <FolderInput size={14} color={source.kind === 'all' ? undefined : 'var(--accent-solid)'} />
                {sourceLabel}
              </span>
              <ChevronDown
                size={14}
                style={{
                  transform: sourceOpen ? 'rotate(180deg)' : 'rotate(0)',
                  transition: 'transform 0.2s',
                }}
              />
            </button>
            {sourceOpen && (
              <div className="card zg-source-menu">
                <button
                  className="zg-source-option"
                  data-active={source.kind === 'all'}
                  onClick={() => {
                    setSource({ kind: 'all' })
                    setSourceOpen(false)
                  }}
                >
                  <span>全部题目</span>
                  <span className="zg-source-count">{questions.length}</span>
                </button>
                {sets.map((set) => (
                  <button
                    key={set.id}
                    className="zg-source-option"
                    data-active={source.kind === 'set' && source.value === set.id}
                    onClick={() => {
                      setSource({ kind: 'set', value: set.id })
                      setSourceOpen(false)
                    }}
                  >
                    <span>
                      <i style={{ background: TYPE_COLORS.choice }} />
                      {set.name}
                    </span>
                    <span className="zg-source-count">
                      {questions.filter((question) => question.setIds.includes(set.id)).length}
                    </span>
                  </button>
                ))}
                {sets.length === 0 && <div className="zg-source-empty">暂无题库, 请先在题库管理中创建</div>}
              </div>
            )}
          </div>
        </div>

        <div className="card zg-count-card">
          <div className="zg-count-head">
            <span className="zg-card-label">题目数量</span>
            <span className="zg-count-total">共 {total} 题</span>
          </div>
          <TypeRing
            types={activeTypes}
            counts={counts}
            available={available}
            selected={Math.min(selectedType, Math.max(0, activeTypes.length - 1))}
            onSelect={setSelectedType}
            onChange={setCount}
          />
        </div>

        {mode === 'exam' && (
          <div className="card zg-time-card">
            <span className="zg-card-label zg-card-label-block">
              <Clock size={12} /> 时间限制
            </span>
            <div className="zg-time-options">
              {TIME_PRESETS.map((minutes) => (
                <button
                  key={minutes}
                  className={`btn btn-sm ${timeLimit === minutes && !customTime ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => {
                    setTimeLimit(minutes)
                    setCustomTime(false)
                  }}
                >
                  {minutes}分钟
                </button>
              ))}
              <button
                className={`btn btn-sm ${customTime ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  if (!customTime) {
                    setCustomHours(Math.floor(timeLimit / 60))
                    setCustomMinutes(timeLimit % 60)
                  }
                  setCustomTime((value) => !value)
                }}
              >
                自定义
              </button>
            </div>
            {customTime && (
              <div className="zg-time-wheel">
                <Wheel
                  value={customHours}
                  min={0}
                  max={4}
                  onChange={(value) => {
                    setCustomHours(value)
                    setTimeLimit(value * 60 + customMinutes)
                  }}
                />
                <span className="zg-time-colon">:</span>
                <Wheel
                  value={customMinutes}
                  min={0}
                  max={59}
                  step={5}
                  onChange={(value) => {
                    setCustomMinutes(value)
                    setTimeLimit(customHours * 60 + value)
                  }}
                />
              </div>
            )}
            <div className="zg-time-hint">
              {Math.floor(timeLimit / 60) > 0
                ? `${Math.floor(timeLimit / 60)} 小时 ${timeLimit % 60} 分钟`
                : `${timeLimit % 60} 分钟`}
            </div>
          </div>
        )}

        <button className="btn btn-gold btn-lg zg-start" onClick={start} disabled={total === 0}>
          {mode === 'exam' ? '开始考试' : '开始练习'}
        </button>

        {total === 0 && (
          <p className="zg-start-hint">
            <AlertCircle size={14} /> 请先添加题目并选择数量
          </p>
        )}
      </div>

      {exams.length > 0 && (
        <div className="zg-history">
          <div className="zg-history-head">
            <h2>最近记录</h2>
            <span className="zg-history-count">{exams.length} 条</span>
          </div>
          {exams.map((exam) => {
            const correct = exam.objectiveCorrect + exam.subjectiveCorrect
            return (
              <div
                key={exam.id}
                className="card zg-history-item"
                onClick={() => navigate(`/result/${exam.id}`)}
              >
                <div className="zg-history-main">
                  <div className="zg-history-title">{exam.title}</div>
                  <div className="zg-history-meta">
                    得分 {correct}/{exam.total} · {exam.score}%
                  </div>
                </div>
                <div
                  className="zg-history-score"
                  style={{ color: exam.score >= 60 ? 'var(--accent-text)' : 'var(--danger)' }}
                >
                  {exam.score}%
                </div>
                <button
                  className="btn btn-ghost zg-icon-btn"
                  onClick={(event) => {
                    event.stopPropagation()
                    void deleteRecord(exam.id)
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ExamIllustration() {
  return (
    <svg width="80" height="80" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <rect
        x="25"
        y="20"
        width="60"
        height="80"
        rx="6"
        fill="#E8E2D8"
        stroke="#A89A78"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="55" cy="55" r="20" fill="none" stroke="#A8842E" strokeWidth="2" />
      <path
        d="M55 42v13l9 5"
        stroke="#A8842E"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M85 25l8-8" stroke="#D8C0A0" strokeWidth="2" strokeLinecap="round" />
      <circle cx="96" cy="14" r="4" fill="#F0E6D8" stroke="#D8A878" strokeWidth="1.5" />
    </svg>
  )
}

function TypeRing({
  types,
  counts,
  available,
  selected,
  onSelect,
  onChange,
}: {
  types: QuestionType[]
  counts: Record<string, number>
  available: Map<QuestionType, number>
  selected: number
  onSelect: (index: number) => void
  onChange: (type: QuestionType, value: number) => void
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)
  const dragIndex = useRef(-1)
  const startAngle = useRef(0)
  const startCount = useRef(0)
  const accumulated = useRef(0)
  const stateRef = useRef({ types, counts, available, onChange })

  stateRef.current = { types, counts, available, onChange }

  const angleOf = (clientX: number, clientY: number) => {
    if (!svgRef.current) return 0
    const rect = svgRef.current.getBoundingClientRect()
    const dx = clientX - rect.left - 110
    const dy = clientY - rect.top - 110
    return ((180 / Math.PI) * Math.atan2(dy, dx) + 90 + 360) % 360
  }

  const onPointerDown = (event: ReactPointerEvent, index: number) => {
    event.preventDefault()
    event.stopPropagation()
    onSelect(index)
    dragging.current = true
    dragIndex.current = index
    startAngle.current = angleOf(event.clientX, event.clientY)
    startCount.current = counts[types[index]] ?? 0
    accumulated.current = 0
  }

  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (!dragging.current || dragIndex.current < 0) return
      event.preventDefault()
      const current = angleOf(event.clientX, event.clientY)
      let delta = current - startAngle.current
      if (delta > 180) delta -= 360
      if (delta < -180) delta += 360
      accumulated.current += delta
      startAngle.current = current
      const { types: list, available: avail, onChange: change, counts: currentCounts } =
        stateRef.current
      const index = dragIndex.current
      const max = avail.get(list[index]) ?? 0
      const step = Math.round((accumulated.current / 360) * max)
      change(list[index], Math.max(0, Math.min(max, (currentCounts[list[index]] ?? 0) + step)))
    }
    const up = () => {
      dragging.current = false
      dragIndex.current = -1
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [])

  const rings = types.map((type, index) => {
    const radius = 96 - index * 16
    const circumference = 2 * Math.PI * radius
    const max = available.get(type) ?? 0
    const ratio = max > 0 ? (counts[type] ?? 0) / max : 0
    return {
      radius,
      circumference,
      progress: ratio,
      offset: circumference * (1 - ratio),
    }
  })

  const activeType = types[selected]
  const activeColor = activeType ? TYPE_COLORS[activeType] : '#7a9a64'

  if (types.length === 0) {
    return (
      <div className="zg-ring-empty">
        <div className="zg-ring-empty-value">0</div>
        <div className="zg-ring-empty-desc">还没有可练习的题目</div>
      </div>
    )
  }

  return (
    <div className="zg-ring-wrap">
      <div className="zg-ring">
        <svg
          ref={svgRef}
          width="220"
          height="220"
          style={{ transform: 'rotate(-90deg)', touchAction: 'none' }}
        >
          {rings.map((ring, index) => (
            <g
              key={types[index]}
              style={{ cursor: 'grab' }}
              onPointerDown={(event) => onPointerDown(event, index)}
            >
              <circle
                cx="110"
                cy="110"
                r={ring.radius}
                fill="none"
                stroke={selected === index ? 'var(--ink-3)' : 'var(--line-strong)'}
                strokeWidth={selected === index ? 12 : 10}
                opacity={selected === index ? 0.25 : 0.2}
              />
              <circle
                cx="110"
                cy="110"
                r={ring.radius}
                fill="none"
                stroke={TYPE_COLORS[types[index]]}
                strokeWidth="10"
                strokeDasharray={ring.circumference}
                strokeDashoffset={ring.offset}
                strokeLinecap="round"
                opacity={ring.progress > 0 ? 1 : 0}
              />
            </g>
          ))}
        </svg>
        {types.map((type, index) => {
          const angle = (index / types.length) * Math.PI * 2 - Math.PI / 2
          const max = available.get(type) ?? 0
          return (
            <div
              key={type}
              className="zg-ring-label"
              style={{
                left: 110 + Math.cos(angle) * 116,
                top: 110 + Math.sin(angle) * 116,
                opacity: max > 0 ? 1 : 0.3,
              }}
              onClick={() => onSelect(index)}
            >
              <span style={{ background: TYPE_COLORS[type] }} />
              <span style={{ color: selected === index ? TYPE_COLORS[type] : undefined }}>
                {counts[type] ?? 0}/{max}
              </span>
            </div>
          )
        })}
        <button
          className="zg-ring-center"
          style={{ borderColor: activeColor }}
          onClick={() => {
            const max = available.get(activeType) ?? 0
            const value = window.prompt(`输入数量 (0-${max})`, String(counts[activeType] ?? 0))
            if (value === null) return
            const parsed = parseInt(value, 10)
            if (!Number.isNaN(parsed)) onChange(activeType, Math.max(0, Math.min(max, parsed)))
          }}
        >
          <span style={{ color: activeColor }}>{String(counts[activeType] ?? 0)}</span>
        </button>
      </div>
      <div className="zg-ring-caption" style={{ background: `${activeColor}12` }}>
        <span style={{ background: activeColor }} />
        <span style={{ color: activeColor }}>{TYPE_META[activeType].label}</span>
        <span>
          {counts[activeType] ?? 0}/{available.get(activeType) ?? 0}
        </span>
      </div>
    </div>
  )
}

function Wheel({
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const options = useMemo(() => {
    const list: number[] = []
    for (let current = min; current <= max; current += step) list.push(current)
    return list
  }, [min, max, step])

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = Math.round((value - min) / step) * 48
    // 只在首次挂载时定位，避免用户滚动时被拉回。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      ref={ref}
      className="zg-wheel"
      onScroll={() => {
        if (!ref.current) return
        const index = Math.round(ref.current.scrollTop / 48)
        const next = options[Math.min(index, options.length - 1)]
        if (next !== undefined && next !== value) onChange(next)
      }}
    >
      <div style={{ padding: '48px 0' }}>
        {options.map((option) => (
          <div
            key={option}
            className="zg-wheel-item"
            data-active={option === value}
            onClick={() => {
              onChange(option)
              if (ref.current) ref.current.scrollTop = options.indexOf(option) * 48
            }}
          >
            {String(option).padStart(2, '0')}
          </div>
        ))}
      </div>
    </div>
  )
}
