import { useState } from 'react'
import { db } from '../lib/db'
import { COLORS } from '../lib/constants'
import { Modal } from './Modal'
import type { Tag, ThemeColor } from '../types'

function tagClass(color: ThemeColor): string {
  return color === 'lilac' ? 'lavender' : color
}

export function TagManager({
  tags,
  selected,
  onSave,
  onClose,
}: {
  tags: Tag[]
  selected: string[]
  onSave: (ids: string[]) => void
  onClose: () => void
}) {
  const [ids, setIds] = useState(selected)
  const [newTag, setNewTag] = useState('')

  const createTag = async () => {
    const name = newTag.trim()
    if (!name) return
    const tag: Tag = {
      id: `tag_${crypto.randomUUID()}`,
      name,
      color: 'sky',
      createdAt: Date.now(),
    }
    await db.tags.add(tag)
    setIds((current) => [...current, tag.id])
    setNewTag('')
  }

  return (
    <Modal
      title="管理标签"
      onClose={onClose}
      actions={
        <>
          <button className="btn btn-outline" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-gold" onClick={() => onSave(ids)}>
            保存
          </button>
        </>
      }
    >
      <div className="zg-tag-picker">
        {tags.map((tag) => {
          const on = ids.includes(tag.id)
          const palette = COLORS[tag.color] ?? COLORS.sky
          return (
            <button
              key={tag.id}
              className={`tag tag-${tagClass(tag.color)}`}
              style={{
                background: on ? palette.bg : undefined,
                color: on ? palette.text : undefined,
                opacity: on ? 1 : 0.45,
                border: on ? `1px solid ${palette.text}` : '1px solid transparent',
              }}
              onClick={() =>
                setIds((current) =>
                  on ? current.filter((id) => id !== tag.id) : [...current, tag.id],
                )
              }
            >
              {tag.name}
            </button>
          )
        })}
        {tags.length === 0 && <div className="zg-set-empty">暂无标签</div>}
      </div>
      <div className="zg-tag-new">
        <input
          className="input"
          placeholder="新建标签"
          value={newTag}
          onChange={(event) => setNewTag(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void createTag()
          }}
        />
        <button className="btn btn-sm btn-outline" onClick={() => void createTag()}>
          添加
        </button>
      </div>
    </Modal>
  )
}
