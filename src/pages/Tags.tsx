import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, Pencil, Plus, Tags as TagsIcon, Trash2 } from 'lucide-react'
import { createTag, db, deleteTag, updateTag } from '../lib/db'
import { COLORS, THEME_COLORS } from '../lib/constants'
import { useAppStore } from '../lib/store'
import { EmptyState, Sheet } from '../components/ui'
import type { Tag } from '../types'

export function Tags() {
  const navigate = useNavigate()
  const showToast = useAppStore((state) => state.showToast)

  const { tags, counts } = useLiveQuery(
    async () => {
      const list = await db.tags.toArray()
      const countMap = new Map<string, number>()
      await Promise.all(
        list.map(async (tag) => {
          countMap.set(tag.id, await db.questions.where('tags').equals(tag.id).count())
        }),
      )
      return { tags: list, counts: countMap }
    },
    [],
    { tags: [] as Tag[], counts: new Map<string, number>() },
  )

  const [name, setName] = useState('')
  const [color, setColor] = useState<Tag['color']>('mint')
  const [editing, setEditing] = useState<Tag | null>(null)
  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState<Tag['color']>('mint')
  const [deleting, setDeleting] = useState<Tag | null>(null)

  const submitCreate = async () => {
    const value = name.trim()
    if (!value) return
    await createTag(value, color)
    setName('')
    showToast('标签已创建', 'success')
  }

  const openEdit = (tag: Tag) => {
    setEditing(tag)
    setEditName(tag.name)
    setEditColor(tag.color)
  }

  const saveEdit = async () => {
    if (!editing) return
    const value = editName.trim()
    if (!value) return
    await updateTag(editing.id, { name: value, color: editColor })
    setEditing(null)
    showToast('标签已更新', 'success')
  }

  const confirmDelete = async () => {
    if (!deleting) return
    await deleteTag(deleting.id)
    setDeleting(null)
    showToast('标签已删除')
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">标签管理</p>
          <h1>{tags.length} 个标签</h1>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft size={18} />
        </button>
      </header>

      <div className="card">
        <div className="card-head">
          <h3>新建标签</h3>
          <span className="tiny">给题目做跨题集分类</span>
        </div>
        <div className="field">
          <label>名称</label>
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submitCreate()
            }}
            placeholder="例如：高频考点、易错、期末必考"
          />
        </div>
        <div className="field">
          <label>颜色</label>
          <div className="swatches">
            {THEME_COLORS.map((key) => (
              <button
                key={key}
                className="swatch"
                data-active={color === key}
                style={{ background: COLORS[key].solid }}
                onClick={() => setColor(key)}
                aria-label={COLORS[key].name}
              />
            ))}
          </div>
        </div>
        <button className="btn btn-primary btn-block" onClick={submitCreate} disabled={!name.trim()}>
          <Plus size={16} />
          创建标签
        </button>
      </div>

      {tags.length === 0 ? (
        <EmptyState
          icon={<TagsIcon size={24} />}
          title="还没有标签"
          description="标签适合标记跨题集的重点，比如「高频考点」「易错题」。"
        />
      ) : (
        <div className="card flush">
          <div className="list" style={{ padding: '0 16px' }}>
            {tags.map((tag) => {
              const palette = COLORS[tag.color] ?? COLORS.sky
              const count = counts.get(tag.id) ?? 0
              return (
                <div key={tag.id} className="list-row">
                  <span
                    className="type-dot"
                    style={{ background: palette.bg, color: palette.text, width: 38, height: 38 }}
                  >
                    <TagsIcon size={17} />
                  </span>
                  <button
                    className="grow"
                    style={{ textAlign: 'left', background: 'none', border: 'none' }}
                    onClick={() => navigate(`/library?tag=${tag.id}`)}
                  >
                    <div className="title" style={{ fontWeight: 600 }}>
                      {tag.name}
                    </div>
                    <div className="tiny">{count} 道题</div>
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="编辑标签"
                    onClick={() => openEdit(tag)}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="删除标签"
                    onClick={() => setDeleting(tag)}
                  >
                    <Trash2 size={15} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="查看题目"
                    onClick={() => navigate(`/library?tag=${tag.id}`)}
                  >
                    <ChevronRight size={16} color="var(--ink-3)" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="tiny" style={{ textAlign: 'center' }}>
        删除标签不会删除题目，只会把标签从题目上移除。
      </p>

      <Sheet
        open={!!editing}
        title="编辑标签"
        onClose={() => setEditing(null)}
        footer={
          <>
            <button className="btn btn-block" onClick={() => setEditing(null)}>
              取消
            </button>
            <button className="btn btn-primary btn-block" onClick={saveEdit} disabled={!editName.trim()}>
              保存
            </button>
          </>
        }
      >
        <div className="field">
          <label>名称</label>
          <input
            className="input"
            value={editName}
            onChange={(event) => setEditName(event.target.value)}
          />
        </div>
        <div className="field">
          <label>颜色</label>
          <div className="swatches">
            {THEME_COLORS.map((key) => (
              <button
                key={key}
                className="swatch"
                data-active={editColor === key}
                style={{ background: COLORS[key].solid }}
                onClick={() => setEditColor(key)}
                aria-label={COLORS[key].name}
              />
            ))}
          </div>
        </div>
      </Sheet>

      <Sheet
        open={!!deleting}
        title="删除标签？"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <button className="btn btn-block" onClick={() => setDeleting(null)}>
              取消
            </button>
            <button className="btn btn-danger btn-block" onClick={confirmDelete}>
              删除标签
            </button>
          </>
        }
      >
        <p className="muted" style={{ fontSize: 14 }}>
          标签「{deleting?.name}」会从 {counts.get(deleting?.id ?? '') ?? 0} 道题上移除，题目本身不受影响。
        </p>
      </Sheet>
    </div>
  )
}
