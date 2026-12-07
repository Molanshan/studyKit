import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ChevronRight, ClipboardCheck, FileText, Upload } from 'lucide-react'
import { db } from '../lib/db'
import { APP_NAME } from '../lib/constants'
import { DecoLeaf, DocIllustration } from '../components/Illustrations'
import type { DocumentRecord } from '../types'

const ENTRIES = [
  {
    icon: Upload,
    label: '添加题目',
    desc: '导入文档或手动添加',
    color: 'var(--color-mint-bg)',
    accent: 'var(--accent-solid)',
    to: '/import',
  },
  {
    icon: BookOpen,
    label: '题库浏览',
    desc: '查看和管理所有题目',
    color: 'var(--color-lavender-bg)',
    accent: 'var(--color-lavender-deep)',
    to: '/library',
  },
  {
    icon: ClipboardCheck,
    label: '练题',
    desc: '模拟考试和自由练习',
    color: 'var(--color-peach-bg)',
    accent: 'var(--color-peach-deep)',
    to: '/practice',
  },
] as const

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
  const navigate = useNavigate()

  const documents = useLiveQuery(
    () => db.documents.orderBy('createdAt').reverse().limit(5).toArray(),
    [],
    [],
  )
  const questionCount = useLiveQuery(() => db.questions.count(), [], 0)
  const examCount = useLiveQuery(() => db.examRecords.count(), [], 0)

  return (
    <div className="zg-home">
      <div className="zg-home-top">
        <DecoLeaf style={{ top: -20, right: -15, width: 90, height: 90 }} />
        <DecoLeaf
          style={{ top: 10, left: -30, width: 50, height: 50, transform: 'rotate(120deg)' }}
        />
        <div style={{ marginBottom: 28 }}>
          <div className="sector-id">SECTOR-HOME</div>
          <h1 className="zg-home-title">{APP_NAME}</h1>
          <p className="zg-home-sub">今天想复习什么呢</p>
        </div>

        <div className="zg-entries">
          {ENTRIES.map((entry) => {
            const Icon = entry.icon
            return (
              <button
                key={entry.to}
                className="zg-entry"
                onClick={() => navigate(entry.to)}
              >
                <div className="zg-entry-icon" style={{ background: entry.color }}>
                  <Icon size={22} color={entry.accent} />
                </div>
                <div className="zg-entry-text">
                  <div className="zg-entry-label">{entry.label}</div>
                  <div className="zg-entry-desc">{entry.desc}</div>
                </div>
              </button>
            )
          })}
        </div>

        <div className="zg-stats">
          <div>
            <div className="zg-stat-value">{questionCount ?? 0}</div>
            <div className="zg-stat-label">题目</div>
          </div>
          <div className="zg-stat-divider" />
          <div>
            <div className="zg-stat-value">{examCount ?? 0}</div>
            <div className="zg-stat-label">练题</div>
          </div>
        </div>
      </div>

      <div className="zg-home-list">
        <div className="zg-section-head">
          <h2>最近添加</h2>
          {documents.length > 0 && (
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/library')}>
              查看全部 <ChevronRight size={14} />
            </button>
          )}
        </div>

        {documents.length === 0 ? (
          <div className="zg-empty">
            <DocIllustration style={{ width: 100, height: 100 }} />
            <div className="zg-empty-title">还没有添加题目</div>
            <div className="zg-empty-desc">上传文档或手动添加复习题目</div>
          </div>
        ) : (
          <div className="zg-doc-list">
            {documents.map((doc) => (
              <div className="zg-doc" key={doc.id}>
                <div className="zg-doc-icon">
                  <FileText size={18} color="var(--color-sky-deep)" />
                </div>
                <div className="zg-doc-main">
                  <div className="zg-doc-title">{doc.title}</div>
                  <div className="zg-doc-meta">
                    {isoDate(doc.createdAt)} · {fileTypeOf(doc)}
                  </div>
                </div>
                <ChevronRight size={16} color="var(--ink-3)" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
