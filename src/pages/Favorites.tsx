import { useDeferredValue, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, Heart, Play, Search, Star } from 'lucide-react'
import { db, saveSession, toggleFavorite } from '../lib/db'
import { buildSearchIndex, filterQuestions } from '../lib/questionQuery'
import { useAppStore } from '../lib/store'
import { createId, truncate } from '../lib/utils'
import { EmptyState, TypeBadge } from '../components/ui'
import type { PracticeSession, Question } from '../types'

export function Favorites() {
  const navigate = useNavigate()
  const showToast = useAppStore((state) => state.showToast)
  const [query, setQuery] = useState('')

  const questions = useLiveQuery(
    () => db.questions.toCollection().filter((question) => question.favorite).toArray(),
    [],
    [] as Question[],
  )
  const deferredQuery = useDeferredValue(query)

  const sorted = useMemo(
    () => [...questions].sort((a, b) => b.updatedAt - a.updatedAt),
    [questions],
  )
  const searchIndex = useMemo(() => buildSearchIndex(sorted), [sorted])
  const favorites = useMemo(
    () => filterQuestions(sorted, { query: deferredQuery }, searchIndex),
    [sorted, deferredQuery, searchIndex],
  )

  const startPractice = async () => {
    if (favorites.length === 0) return
    const session: PracticeSession = {
      id: createId('session_'),
      title: '练习 · 我的收藏',
      sourceLabel: 'favorite',
      mode: 'practice',
      questionIds: favorites.map((question) => question.id),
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

  const removeFavorite = async (id: string) => {
    await toggleFavorite(id)
    showToast('已取消收藏')
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">收藏夹</p>
          <h1>{favorites.length} 道收藏</h1>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft size={18} />
        </button>
      </header>

      <div className="search">
        <Search size={16} />
        <input
          className="input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索收藏的题目"
        />
      </div>

      {favorites.length === 0 ? (
        <EmptyState
          icon={<Heart size={24} />}
          title={query.trim() ? '没有匹配的收藏' : '还没有收藏题目'}
          description={
            query.trim()
              ? '换个关键词试试。'
              : '刷题时点一下右上角的星标，重点题就会集中到这里。'
          }
          action={
            query.trim() ? (
              <button className="btn" onClick={() => setQuery('')}>
                清除搜索
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => navigate('/library')}>
                去题库看看
              </button>
            )
          }
        />
      ) : (
        <>
          <button className="btn btn-primary btn-block" onClick={startPractice}>
            <Play size={16} />
            练习全部收藏（{favorites.length} 题）
          </button>

          <div className="card flush">
            <div className="list" style={{ padding: '0 16px' }}>
              {favorites.map((question) => (
                <div key={question.id} className="list-row" style={{ cursor: 'pointer' }}>
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="取消收藏"
                    onClick={() => void removeFavorite(question.id)}
                  >
                    <Star size={16} fill="currentColor" color="var(--warning)" />
                  </button>
                  <button
                    className="grow"
                    style={{ textAlign: 'left', background: 'none', border: 'none' }}
                    onClick={() => navigate(`/question/${question.id}`)}
                  >
                    <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                      <TypeBadge type={question.type} multiple={question.multiple} />
                      {question.status === 'draft' && <span className="badge warn">待补答案</span>}
                    </div>
                    <div className="title" style={{ fontWeight: 600 }}>
                      {truncate(question.content, 80)}
                    </div>
                  </button>
                  <ChevronRight size={16} color="var(--ink-3)" />
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
