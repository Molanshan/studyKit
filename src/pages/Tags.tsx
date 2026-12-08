import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { Pencil, Plus, Tag as TagIcon, Trash2 } from 'lucide-react'
import { createTag, db, deleteTag, updateTag } from '../lib/db'
import { COLORS, THEME_COLORS } from '../lib/constants'
import { useAppStore } from '../lib/store'
import { LegacyEmptyState, ListSkeleton, SubPageHeader } from '../components/ui'
import { Modal } from '../components/Modal'
import type { Tag, ThemeColor } from '../types'

export function Tags() {
  const navigate = useNavigate()
  const showToast = useAppStore((state) => state.showToast)

  const tagData = useLiveQuery(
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
    undefined,
  )

  const tags = tagData?.tags ?? []
  const counts = tagData?.counts ?? new Map<string, number>()
  const tagsLoading = tagData === undefined

  const [editing, setEditing] = useState<Tag | null>(null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState<ThemeColor>('sky')

  const ordered = useMemo(() => [...tags].sort((a, b) => a.createdAt - b.createdAt), [tags])

  const openCreate = () => {
    setEditing(null)
    setName('')
    setColor('sky')
    setOpen(true)
  }

  const openEdit = (tag: Tag) => {
    setEditing(tag)
    setName(tag.name)
    setColor(tag.color)
    setOpen(true)
  }

  const save = async () => {
    const value = name.trim()
    if (!value) return
    if (editing) {
      await updateTag(editing.id, { name: value, color })
      showToast('标签已更新', 'success')
    } else {
      await createTag(value, color)
      showToast('标签已创建', 'success')
    }
    setOpen(false)
  }

  const remove = async (tag: Tag) => {
    if (!window.confirm('确定删除此标签?')) return
    await deleteTag(tag.id)
    showToast('标签已删除')
  }

  return (
    <div className="page" style={{ gap: 0 }}>
      <SubPageHeader
        title="标签管理"
        onBack={() => navigate(-1)}
        sector="SECTOR-TAG"
        actions={
          ordered.length > 0 ? (
            <button className="btn btn-sm btn-primary" onClick={openCreate}>
              <Plus size={14} /> 新建
            </button>
          ) : undefined
        }
      />

      {tagsLoading ? (
        <ListSkeleton rows={4} />
      ) : ordered.length === 0 ? (
        <LegacyEmptyState
          icon={<TagIcon size={24} color="var(--accent-text)" strokeWidth={1.6} />}
          title="暂无标签"
          description="创建标签来给题目分类"
          action={
            <button className="btn btn-sm btn-primary" onClick={openCreate}>
              <Plus size={13} /> 新建标签
            </button>
          }
        />
      ) : (
        <div className="zg-list-stack">
          {ordered.map((tag) => {
            const palette = COLORS[tag.color] ?? COLORS.sky
            return (
              <div className="card zg-tag-item" key={tag.id} style={{ padding: '12px 16px' }}>
                <span
                  className="zg-tag-icon"
                  style={{ background: palette.bg, color: palette.text }}
                >
                  <TagIcon size={14} />
                </span>
                <div className="zg-tag-main">
                  <div className="zg-tag-name">{tag.name}</div>
                  <div className="zg-tag-count">{counts.get(tag.id) ?? 0} 道题目</div>
                </div>
                <button
                  className="btn btn-ghost zg-icon-only"
                  aria-label="编辑标签"
                  onClick={() => openEdit(tag)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="btn btn-ghost zg-icon-only"
                  aria-label="删除标签"
                  style={{ color: 'var(--color-rose-deep)' }}
                  onClick={() => void remove(tag)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {open && (
        <Modal
          title={editing ? '编辑标签' : '新建标签'}
          onClose={() => setOpen(false)}
          actions={
            <>
              <button className="btn btn-outline" onClick={() => setOpen(false)}>
                取消
              </button>
              <button className="btn btn-gold" onClick={() => void save()} disabled={!name.trim()}>
                保存
              </button>
            </>
          }
        >
          <input
            className="input"
            placeholder="标签名称"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
          <div style={{ marginTop: 12 }}>
            <label className="zg-field-label" style={{ marginBottom: 8 }}>
              颜色
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {THEME_COLORS.map((key) => {
                const palette = COLORS[key]
                return (
                  <button
                    key={key}
                    aria-label={palette.name}
                    onClick={() => setColor(key)}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 6,
                      background: palette.bg,
                      border:
                        color === key ? `2px solid ${palette.text}` : '2px solid transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: palette.text,
                    }}
                  >
                    <TagIcon size={14} />
                  </button>
                )
              })}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
