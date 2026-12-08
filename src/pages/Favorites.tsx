import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { db, toggleFavorite } from '../lib/db'
import { TYPE_META } from '../lib/constants'
import { truncate } from '../lib/utils'
import { LegacyEmptyState, ListSkeleton, SubPageHeader } from '../components/ui'

export function Favorites() {
  const navigate = useNavigate()

  const questions = useLiveQuery(
    () =>
      db.questions
        .filter((question) => !!question.favorite)
        .toArray()
        .then((list) => list.sort((a, b) => b.updatedAt - a.updatedAt)),
    [],
    undefined,
  )

  const removeFavorite = async (id: string) => {
    await toggleFavorite(id)
  }

  return (
    <div className="page" style={{ gap: 0 }}>
      <SubPageHeader title="收藏夹" onBack={() => navigate(-1)} bordered sector="SECTOR-FAV" />

      {questions === undefined ? (
        <ListSkeleton rows={4} />
      ) : questions.length === 0 ? (
        <LegacyEmptyState
          icon={<Heart size={24} color="var(--vitality-text)" strokeWidth={1.6} />}
          title="收藏夹为空"
          description="浏览题目时点击心形图标即可收藏"
          action={
            <button className="btn btn-sm btn-primary" onClick={() => navigate('/library')}>
              去题库看看
            </button>
          }
        />
      ) : (
        <div className="zg-list-stack">
          {questions.map((question) => (
            <div className="card zg-list-card" key={question.id}>
              <div className="tag-row">
                <span className={`tag tag-${TYPE_META[question.type].color} type-chip`}>
                  {TYPE_META[question.type].label}
                </span>
              </div>
              <div className="question-text">{truncate(question.content, 80)}</div>
              <div className="zg-card-actions">
                <button
                  className="btn btn-sm btn-outline"
                  onClick={() => navigate(`/question/${question.id}`)}
                >
                  查看详情
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => void removeFavorite(question.id)}>
                  取消收藏
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
