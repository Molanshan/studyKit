import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { CHOICE_VIEW_KEYS, QUESTION_VIEWS } from '../lib/constants'

const CHOICE_SET = new Set<string>(CHOICE_VIEW_KEYS)
const CHOICE_VIEWS = QUESTION_VIEWS.filter((view) => CHOICE_SET.has(view.key))
const OTHER_VIEWS = QUESTION_VIEWS.filter((view) => !CHOICE_SET.has(view.key))

export interface TypeFilterTabsProps {
  /** 当前筛选：'all' | 'choice' | 题型视图 key */
  value: string
  onChange: (key: string) => void
  /** 各题型数量，用于悬浮面板（可选显示在标签上） */
  counts?: Partial<Record<string, number>>
  /** 顶部标签是否显示数量；悬浮面板始终显示数量 */
  showCounts?: boolean
  /** 是否显示「全部」标签 */
  showAll?: boolean
  allCount?: number
  /** 数量为 0 的题型不展示（导入预览使用） */
  hideEmpty?: boolean
  wrapperClassName?: string
  rowClassName?: string
}

/**
 * 题型筛选标签：单选 / 多选 / 不定项合并为一个「选择题」标签，
 * 点击展开成三个子标签，点选后进入对应筛选。移动端以点击为准，不依赖悬浮。
 */
export function TypeFilterTabs({
  value,
  onChange,
  counts,
  showCounts = false,
  showAll = false,
  allCount,
  hideEmpty = false,
  wrapperClassName = '',
  rowClassName = '',
}: TypeFilterTabsProps) {
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState(0)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const groupRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const openFlyout = () => {
    const wrapper = wrapperRef.current
    const group = groupRef.current
    if (wrapper && group) {
      const offset = group.getBoundingClientRect().left - wrapper.getBoundingClientRect().left
      setAnchor(Math.max(0, offset))
    }
    setOpen(true)
  }

  const activeChoice = CHOICE_SET.has(value)
  const activeView = activeChoice ? QUESTION_VIEWS.find((view) => view.key === value) : undefined
  const choiceCount = CHOICE_VIEW_KEYS.reduce((sum, key) => sum + (counts?.[key] ?? 0), 0)
  // 选中子题型时，标签上显示该子题型的数量；否则显示全部选择题数量。
  const chipCount = activeChoice ? (counts?.[value] ?? 0) : choiceCount
  const showChoiceGroup = !hideEmpty || choiceCount > 0
  const otherViews = hideEmpty
    ? OTHER_VIEWS.filter((view) => (counts?.[view.key] ?? 0) > 0)
    : OTHER_VIEWS

  const handleChoiceClick = () => {
    if (open) {
      setOpen(false)
      return
    }
    if (!activeChoice && value !== 'choice') onChange('choice')
    openFlyout()
  }

  return (
    <div
      ref={wrapperRef}
      className={`zg-type-tabs-wrap ${wrapperClassName}`.trim()}
    >
      <div className={`zg-type-tabs ${rowClassName}`.trim()}>
        {showAll && (
          <button
            className={`btn btn-sm ${value === 'all' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              onChange('all')
              setOpen(false)
            }}
          >
            全部
            {showCounts && allCount !== undefined && (
              <span className="zg-type-count">{allCount}</span>
            )}
          </button>
        )}

        {showChoiceGroup && (
          <div ref={groupRef} className="zg-type-group">
            <button
              className={`btn btn-sm ${activeChoice || value === 'choice' ? 'btn-primary' : 'btn-ghost'}`}
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={handleChoiceClick}
            >
              选择题
              {activeView && (
                <span className="zg-type-sub">· {activeView.shortLabel}</span>
              )}
              {showCounts && chipCount > 0 && (
                <span className="zg-type-count">{chipCount}</span>
              )}
              <ChevronDown
                size={12}
                className={`zg-type-caret ${open ? 'is-open' : ''}`}
              />
            </button>
          </div>
        )}

        {otherViews.map((view) => (
          <button
            key={view.key}
            className={`btn btn-sm ${value === view.key ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              onChange(view.key)
              setOpen(false)
            }}
          >
            {view.label}
            {showCounts && <span className="zg-type-count">{counts?.[view.key] ?? 0}</span>}
          </button>
        ))}
      </div>

      {showChoiceGroup && (
        <div
          className={`zg-type-flyout ${open ? 'open' : ''}`}
          style={{ left: anchor }}
          role="menu"
        >
          <div className="zg-type-flyout-panel">
            {CHOICE_VIEWS.map((view) => (
              <button
                key={view.key}
                role="menuitem"
                className={`zg-type-flyout-item ${value === view.key ? 'active' : ''}`}
                onClick={() => {
                  onChange(view.key)
                  setOpen(false)
                }}
              >
                <span>{view.label}</span>
                {counts && <span className="zg-type-count">{counts[view.key] ?? 0}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
