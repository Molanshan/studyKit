import { useLiveQuery } from 'dexie-react-hooks'
import { useGo } from '../lib/go'
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Play,
  Upload,
} from 'lucide-react'
import { db, latestSession } from '../lib/db'
import { APP_NAME } from '../lib/constants'
import type { DocumentRecord } from '../types'

function isoDate(timestamp: number): string {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function fileTypeOf(doc: DocumentRecord): string {
  const match = doc.fileName?.match(/\.([a-z0-9]+)$/i)
  if (match) return match[1].toUpperCase()
  return doc.sourceType.toUpperCase()
}

export function Home() {
  const go = useGo()

  const documents = useLiveQuery(
    () => db.documents.orderBy('createdAt').reverse().limit(5).toArray(),
    [],
    [],
  )
  const questionCount = useLiveQuery(() => db.questions.count(), [], 0)
  const examCount = useLiveQuery(() => db.examRecords.count(), [], 0)
  const wrongCount = useLiveQuery(() => db.wrongQuestions.count(), [], 0)
  const session = useLiveQuery(() => latestSession(), [], undefined)

  const total = session?.questionIds.length ?? 0
  const answered = session
    ? session.questionIds.filter((id) => {
        const value = session.answers[id]
        return Boolean(value && value.trim()) || session.selfGrades[id] != null
      }).length
    : 0
  const progress = total > 0 ? Math.round((answered / total) * 100) : 0
  const currentNo = total > 0 ? Math.min((session?.currentIndex ?? 0) + 1, total) : 0
  const hasQuestions = (questionCount ?? 0) > 0

  return (
    <div className="zg-home">
      <header className="home-head">
        <div>
          <div className="sector-id">SECTOR-HOME</div>
          <h1 className="zg-home-title">{APP_NAME}</h1>
          <p className="zg-home-sub">今天想复习什么呢</p>
        </div>
        <div className="home-head-stats">
          <span>
            <strong>{questionCount ?? 0}</strong> 题
          </span>
          <span>
            <strong>{examCount ?? 0}</strong> 次练题
          </span>
        </div>
      </header>

      {session && total > 0 ? (
        <section className="home-hero">
          <div className="home-hero-label">CONTINUE // 上次未完成</div>
          <h2 className="home-hero-title">{session.title}</h2>
          <p className="home-hero-desc">
            练到第 {currentNo} 题 / 共 {total} 题
          </p>
          <div className="progress home-hero-progress">
            <span style={{ width: `${progress}%` }} />
          </div>
          <div className="home-hero-foot">
            <span className="home-hero-percent">{progress}%</span>
            <button
              className="home-hero-cta"
              onClick={() => go(`/practice/session?id=${session.id}`)}
            >
              继续练题 <Play size={12} fill="currentColor" />
            </button>
          </div>
        </section>
      ) : (
        <section className="home-hero home-hero-guide">
          <div className="home-hero-label">START // 今日推荐</div>
          <h2 className="home-hero-title">
            {hasQuestions ? '来一组模拟考试' : '先添加第一份复习资料'}
          </h2>
          <p className="home-hero-desc">
            {hasQuestions
              ? `现有 ${questionCount ?? 0} 道题，随时开始`
              : '导入 Word / TXT 或直接粘贴题目'}
          </p>
          <button
            className="home-hero-cta"
            onClick={() => go(hasQuestions ? '/practice' : '/import')}
          >
            {hasQuestions ? '开始练题' : '去添加题目'} <Play size={12} fill="currentColor" />
          </button>
        </section>
      )}

      <div className="home-entries">
        <button className="home-entry-main" onClick={() => go('/practice')}>
          <span className="home-entry-code">ENTRY // 01</span>
          <span className="home-entry-icon">
            <ClipboardCheck size={24} />
          </span>
          <span className="home-entry-main-text">
            <span className="home-entry-label">练题</span>
            <span className="home-entry-desc">模拟考试和自由练习</span>
          </span>
          <ChevronRight className="home-entry-arrow" size={17} />
        </button>

        <div className="home-entry-side">
          <button className="home-entry-side-card" onClick={() => go('/library')}>
            <span className="home-entry-code">02</span>
            <span className="home-entry-icon home-entry-icon-sm">
              <BookOpen size={20} />
            </span>
            <span className="home-entry-main-text">
              <span className="home-entry-label">题库</span>
              <span className="home-entry-desc">浏览与管理</span>
            </span>
          </button>
          {hasQuestions && (
            <button className="home-entry-side-card" onClick={() => go('/import')}>
              <span className="home-entry-code">03</span>
              <span className="home-entry-icon home-entry-icon-sm">
                <Upload size={20} />
              </span>
              <span className="home-entry-main-text">
                <span className="home-entry-label">添加</span>
                <span className="home-entry-desc">文档或粘贴</span>
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="home-stat-strip">
        <div className="home-stat">
          <span className="home-stat-num">{questionCount ?? 0}</span>
          <span className="home-stat-label">题目</span>
        </div>
        <div className="home-stat">
          <span className="home-stat-num">{examCount ?? 0}</span>
          <span className="home-stat-label">练题</span>
        </div>
        <div className="home-stat">
          <span className="home-stat-num">{wrongCount ?? 0}</span>
          <span className="home-stat-label">错题</span>
        </div>
        <button className="home-stat-more" onClick={() => go('/me')}>
          全部统计 <ChevronRight size={12} />
        </button>
      </div>

      <section className="home-recent">
        <div className="home-recent-head">
          <h2>最近添加</h2>
          <button className="home-recent-all" onClick={() => go('/library')}>
            全部 <ChevronRight size={13} />
          </button>
        </div>

        {documents.length === 0 ? (
          hasQuestions ? (
            <button className="home-recent-empty" onClick={() => go('/import')}>
              <span>
                <span className="home-recent-empty-title">还没有题库</span>
                <span className="home-recent-empty-desc">导入第一份复习资料开始</span>
              </span>
              <ArrowRight size={18} />
            </button>
          ) : (
            <div className="home-recent-empty is-static">
              <span className="home-recent-empty-desc">导入第一份复习资料开始</span>
            </div>
          )
        ) : (
          <div className="home-recent-list">
            {documents.map((doc) => (
              <div className="home-recent-card" key={doc.id}>
                <span className="home-recent-icon">
                  <FileText size={15} color="var(--color-sky-deep)" />
                </span>
                <span className="home-recent-title">{doc.title}</span>
                <span className="home-recent-meta">
                  {isoDate(doc.createdAt)} · {fileTypeOf(doc)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
