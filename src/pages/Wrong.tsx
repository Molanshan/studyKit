import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { CircleCheckBig } from 'lucide-react'
import { db, markMastered } from '../lib/db'
import { TYPE_META } from '../lib/constants'
import { truncate } from '../lib/utils'
import { LegacyEmptyState, ListSkeleton, SubPageHeader } from '../components/ui'
import type { Question, WrongQuestion } from '../types'

interface WrongRow {
  wrong: WrongQuestion
  question: Question
}

export function Wrong() {
  const navigate = useNavigate()

  const rows = useLiveQuery(
    async () => {
      const list = await db.wrongQuestions.toArray()
      const questions = await db.questions.bulkGet(list.map((item) => item.questionId))
      const map = new Map<string, Question>()
      for (const question of questions) {
        if (question) map.set(question.id, question)
      }
      return list
        .map((wrong) => ({ wrong, question: map.get(wrong.questionId) }))
        .filter((row): row is WrongRow => !!row.question)
        .sort((a, b) => b.wrong.wrongCount - a.wrong.wrongCount)
    },
    [],
    undefined,
  )

  const toggleMastered = async (row: WrongRow) => {
    await markMastered(row.question.id, !row.wrong.masteredAt)
  }

  return (
    <div className="page" style={{ gap: 0 }}>
      <SubPageHeader title="错题本" onBack={() => navigate(-1)} bordered sector="SECTOR-WRG" />

      {rows === undefined ? (
        <ListSkeleton rows={4} />
      ) : rows.length === 0 ? (
        <LegacyEmptyState
          icon={<CircleCheckBig size={24} color="var(--success)" strokeWidth={1.6} />}
          title="没有错题"
          description="练题时答错的客观题会自动收进这里"
          action={
            <button className="btn btn-sm btn-primary" onClick={() => navigate('/practice')}>
              去练题
            </button>
          }
        />
      ) : (
        <div className="zg-list-stack">
          {rows.map(({ wrong, question }) => {
            const mastered = !!wrong.masteredAt
            return (
              <div
                className="card zg-list-card"
                key={wrong.id}
                style={{ opacity: mastered ? 0.5 : 1 }}
              >
                <div className="tag-row">
                  <span className={`tag tag-${TYPE_META[question.type].color} type-chip`}>
                    {TYPE_META[question.type].label}
                  </span>
                  <span className="tag tag-rose">错 {wrong.wrongCount} 次</span>
                  {mastered && <span className="tag tag-mint">已掌握</span>}
                </div>
                <div className="question-text">{truncate(question.content, 80)}</div>
                <div className="zg-card-actions">
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => navigate(`/question/${question.id}`)}
                  >
                    查看详情
                  </button>
                  <button className="btn btn-sm btn-outline" onClick={() => void toggleMastered({ wrong, question })}>
                    {mastered ? '取消掌握' : '标记已掌握'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
