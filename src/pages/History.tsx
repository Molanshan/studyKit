import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, Clock, Target, Trash2, Trophy } from 'lucide-react'
import { db } from '../lib/db'
import { useAppStore } from '../lib/store'
import { formatDateTime, formatDuration } from '../lib/utils'
import { EmptyState, Sheet } from '../components/ui'

export function History() {
  const navigate = useNavigate()
  const showToast = useAppStore((state) => state.showToast)
  const [confirmClear, setConfirmClear] = useState(false)

  const exams = useLiveQuery(
    () => db.examRecords.orderBy('finishedAt').reverse().toArray(),
    [],
    [],
  )

  const stats = useMemo(() => {
    if (exams.length === 0) return { average: 0, best: 0, totalSeconds: 0 }
    const sum = exams.reduce((total, exam) => total + exam.score, 0)
    return {
      average: Math.round(sum / exams.length),
      best: Math.max(...exams.map((exam) => exam.score)),
      totalSeconds: exams.reduce((total, exam) => total + exam.elapsedSec, 0),
    }
  }, [exams])

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">练习记录</p>
          <h1>{exams.length} 次练习</h1>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft size={18} />
        </button>
      </header>

      {exams.length === 0 ? (
        <EmptyState
          icon={<Clock size={24} />}
          title="还没有练习记录"
          description="完成一次模拟考试或自由练习后，成绩和用时都会记录在这里。"
          action={
            <button className="btn btn-primary" onClick={() => navigate('/practice')}>
              去练题
            </button>
          }
        />
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat">
              <strong>{stats.average}</strong>
              <span>平均得分</span>
            </div>
            <div className="stat">
              <strong>{stats.best}</strong>
              <span>最好成绩</span>
            </div>
            <div className="stat">
              <strong style={{ fontSize: 18 }}>{formatDuration(stats.totalSeconds)}</strong>
              <span>累计时长</span>
            </div>
          </div>

          <div className="stack">
            {exams.map((exam) => (
              <div key={exam.id} className="card" style={{ padding: '13px 15px' }}>
                <div className="row" style={{ gap: 12 }}>
                  <button
                    className="type-dot"
                    style={{
                      width: 44,
                      height: 44,
                      border: 'none',
                      background:
                        exam.score >= 60 ? 'var(--success-soft)' : 'var(--danger-soft)',
                      color: exam.score >= 60 ? 'var(--success)' : 'var(--danger)',
                      fontSize: 13,
                    }}
                    onClick={() => navigate(`/result/${exam.id}`)}
                    aria-label="查看成绩"
                  >
                    {Math.round(exam.score)}
                  </button>
                  <button
                    className="grow"
                    style={{ textAlign: 'left', background: 'none', border: 'none', minWidth: 0 }}
                    onClick={() => navigate(`/result/${exam.id}`)}
                  >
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
                      {exam.total} 题 · 得分 {Math.round(exam.score)}% ·{' '}
                      {formatDuration(exam.elapsedSec)} · {formatDateTime(exam.finishedAt)}
                    </div>
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="删除记录"
                    onClick={async () => {
                      await db.examRecords.delete(exam.id)
                      showToast('记录已删除')
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="查看详情"
                    onClick={() => navigate(`/result/${exam.id}`)}
                  >
                    <ChevronRight size={16} color="var(--ink-3)" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid-2">
            <button className="btn" onClick={() => navigate('/wrong')}>
              <Target size={16} />
              错题本
            </button>
            <button className="btn" onClick={() => setConfirmClear(true)}>
              <Trash2 size={16} />
              清空记录
            </button>
          </div>

          <div className="card" style={{ textAlign: 'center' }}>
            <Trophy size={18} color="var(--accent)" />
            <p className="tiny" style={{ marginTop: 6 }}>
              记录只保存在本机，导出备份时会一并保存。
            </p>
          </div>
        </>
      )}

      <Sheet
        open={confirmClear}
        title="清空练习记录？"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <button className="btn btn-block" onClick={() => setConfirmClear(false)}>
              取消
            </button>
            <button
              className="btn btn-danger btn-block"
              onClick={async () => {
                await db.examRecords.clear()
                setConfirmClear(false)
                showToast('练习记录已清空')
              }}
            >
              确认清空
            </button>
          </>
        }
      >
        <p className="muted" style={{ fontSize: 14 }}>
          只删除练习记录，题目、错题本和题集都会保留。
        </p>
      </Sheet>
    </div>
  )
}
