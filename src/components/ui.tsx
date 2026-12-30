import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  Atom,
  Bookmark,
  BookOpen,
  Brain,
  Calculator,
  Clock,
  FileText,
  FlaskConical,
  Folder,
  Globe2,
  Hash,
  Landmark,
  Languages,
  Layers,
  Leaf,
  Lightbulb,
  Monitor,
  Music,
  Palette,
  Star,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react'
import { COLORS, QUESTION_VIEWS, viewKeyOf } from '../lib/constants'
import type { QuestionType } from '../types'

const SET_ICONS: Record<string, LucideIcon> = {
  calculator: Calculator,
  languages: Languages,
  monitor: Monitor,
  atom: Atom,
  'book-open': BookOpen,
  'flask-conical': FlaskConical,
  'globe-2': Globe2,
  landmark: Landmark,
  palette: Palette,
  music: Music,
  leaf: Leaf,
  star: Star,
  folder: Folder,
  'file-text': FileText,
  brain: Brain,
  clock: Clock,
  target: Target,
  bookmark: Bookmark,
  lightbulb: Lightbulb,
  layers: Layers,
  hash: Hash,
}

export function SetGlyph({ icon, size = 18 }: { icon?: string; size?: number }) {
  const Icon = SET_ICONS[icon ?? 'book-open'] ?? BookOpen
  return <Icon size={size} />
}

export function TypeBadge({
  type,
  multiple = false,
  indeterminate = false,
}: {
  type: QuestionType
  multiple?: boolean
  indeterminate?: boolean
}) {
  const key = viewKeyOf({ type, multiple, indeterminate })
  const view = QUESTION_VIEWS.find((item) => item.key === key) ?? QUESTION_VIEWS[0]
  const color = COLORS[view.color]
  return (
    <span className="badge badge-type" style={{ background: color.bg, color: color.text }}>
      {view.shortLabel}
    </span>
  )
}

export function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div
      className="mask"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" />
        <div className="sheet-head">
          <h3>{title}</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>
        {children}
        {footer ? <div className="sheet-actions">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

/** 旧版二级页面顶部：返回 + 标题，右侧操作。 */
export function SubPageHeader({
  title,
  onBack,
  actions,
  bordered = false,
  sector,
}: {
  title: string
  onBack: () => void
  actions?: ReactNode
  bordered?: boolean
  sector?: string
}) {
  return (
    <header className={`zg-subhead ${bordered ? 'bordered' : ''}`}>
      <div className="zg-subhead-left">
        <button className="btn btn-ghost zg-back" onClick={onBack} aria-label="返回">
          <ArrowLeft size={20} />
        </button>
        <div className="zg-subhead-titles">
          <h1>{title}</h1>
          {sector ? <span className="sector-id zg-subhead-sector">{sector}</span> : null}
        </div>
      </div>
      {actions ? <div className="zg-subhead-actions">{actions}</div> : null}
    </header>
  )
}

/** 空态引导卡：图标 + 标题 + 说明 + 可选操作，避免整页大空白。 */
export function LegacyEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="zg-empty-guide">
      <span className="zg-empty-guide-icon">{icon}</span>
      <div className="zg-empty-guide-body">
        <div className="zg-empty-title">{title}</div>
        <div className="zg-empty-desc">{description}</div>
        {action ? <div className="zg-empty-guide-action">{action}</div> : null}
      </div>
    </div>
  )
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="zg-skeleton-list" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="zg-skeleton-card" key={index}>
          <span className="zg-skeleton-line" style={{ width: '34%' }} />
          <span
            className="zg-skeleton-line"
            style={{ width: `${74 - (index % 3) * 8}%` }}
          />
          <span className="zg-skeleton-line" style={{ width: '22%' }} />
        </div>
      ))}
    </div>
  )
}

export function SettingRow({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: ReactNode
}) {
  return (
    <div className="setting-row">
      <div>
        <div className="label">{label}</div>
        {description ? <div className="desc">{description}</div> : null}
      </div>
      {children}
    </div>
  )
}
