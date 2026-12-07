import { useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Camera,
  ChevronRight,
  Download,
  Heart,
  Tag,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react'
import {
  clearAllData,
  db,
  exportBackup,
  importBackup,
} from '../lib/db'
import { APP_NAME, APP_VERSION } from '../lib/constants'
import { downloadFile, readFileAsDataURL } from '../lib/utils'
import { useAppStore } from '../lib/store'
import { DecoLeaf } from '../components/Illustrations'
import { Modal } from '../components/Modal'
import type { BackupData } from '../types'

const AVATAR_LIMIT = 500 * 1024

interface RowProps {
  icon: ReactNode
  iconBg: string
  label: string
  desc?: string
  danger?: boolean
  onClick: () => void
}

function Row({ icon, iconBg, label, desc, danger, onClick }: RowProps) {
  return (
    <button className={`zg-profile-row ${danger ? 'danger' : ''}`} onClick={onClick}>
      <span className="zg-profile-icon" style={{ background: iconBg }}>
        {icon}
      </span>
      <span className="zg-profile-row-main">
        <span className="zg-profile-row-label">{label}</span>
        {desc ? <span className="zg-profile-row-desc">{desc}</span> : null}
      </span>
      <ChevronRight size={16} color="var(--ink-3)" />
    </button>
  )
}

export function Me() {
  const navigate = useNavigate()
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)

  const questionCount = useLiveQuery(() => db.questions.count(), [], 0)
  const examCount = useLiveQuery(() => db.examRecords.count(), [], 0)
  const wrongCount = useLiveQuery(() => db.wrongQuestions.count(), [], 0)
  const favoriteCount = useLiveQuery(
    () => db.questions.filter((question) => question.favorite).count(),
    [],
    0,
  )

  const [editingProfile, setEditingProfile] = useState(false)
  const [nickname, setNickname] = useState('')
  const [avatar, setAvatar] = useState('')
  const [clearing, setClearing] = useState(false)
  const [pendingBackup, setPendingBackup] = useState<BackupData | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const avatarRef = useRef<HTMLInputElement>(null)

  const displayName = settings.nickname?.trim() || '本地用户'
  const displayAvatar = settings.avatar || ''

  const openProfile = () => {
    setNickname(displayName)
    setAvatar(displayAvatar)
    setEditingProfile(true)
  }

  const pickAvatar = async (file: File | undefined) => {
    if (!file) return
    if (file.size > AVATAR_LIMIT) {
      window.alert('图片大小不能超过 500KB')
      return
    }
    setAvatar(await readFileAsDataURL(file))
  }

  const saveProfile = () => {
    updateSettings({ nickname: nickname.trim(), avatar })
    setEditingProfile(false)
  }

  const doExport = async () => {
    setBusy(true)
    try {
      const data = await exportBackup()
      const stamp = new Date()
      const name = `题Kit备份-${stamp.getFullYear()}${String(stamp.getMonth() + 1).padStart(2, '0')}${String(
        stamp.getDate(),
      ).padStart(2, '0')}.json`
      downloadFile(name, JSON.stringify(data))
      window.alert(`已导出 ${data.questions.length} 道题`)
    } catch {
      window.alert('导出失败')
    } finally {
      setBusy(false)
    }
  }

  const readBackup = async (file: File | undefined) => {
    if (!file) return
    try {
      const data = JSON.parse(await file.text()) as BackupData
      if (!data || typeof data !== 'object' || !Array.isArray(data.questions)) {
        throw new Error('不是有效的备份文件')
      }
      if (data.version !== 1) throw new Error('备份版本不兼容')
      setPendingBackup(data)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '读取备份失败')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const restore = async (mode: 'merge' | 'replace') => {
    if (!pendingBackup) return
    setBusy(true)
    try {
      await importBackup(pendingBackup, mode)
      setPendingBackup(null)
      window.alert(mode === 'replace' ? '备份已恢复' : '备份已合并')
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '恢复失败')
    } finally {
      setBusy(false)
    }
  }

  const clearCache = async () => {
    if (!window.confirm('确定清除浏览器缓存? 应用数据不会丢失。')) return
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
    }
    window.alert('缓存已清除')
  }

  const confirmClear = async () => {
    await clearAllData()
    setClearing(false)
  }

  return (
    <div className="zg-profile">
      <div className="zg-profile-top">
        <DecoLeaf style={{ top: -10, right: -15, width: 70, height: 70 }} />
        <div className="sector-id" style={{ display: 'block', marginBottom: 8 }}>
          SECTOR-ME
        </div>

        <button className="zg-profile-card" onClick={openProfile}>
          <span className="zg-avatar">
            {displayAvatar ? (
              <img src={displayAvatar} alt="头像" />
            ) : (
              <UserRound size={28} color="var(--accent-solid)" />
            )}
            <span className="zg-avatar-badge">
              <Camera size={10} color="var(--surface)" />
            </span>
          </span>
          <span className="zg-profile-main">
            <span className="zg-profile-name">{displayName}</span>
            <span className="zg-profile-meta">
              {questionCount ?? 0} 道题目 · {examCount ?? 0} 次考试
            </span>
          </span>
          <ChevronRight size={16} color="var(--ink-3)" />
        </button>

        <div className="zg-profile-list">
          <Row
            icon={<Tag size={18} color="var(--color-sky-deep)" />}
            iconBg="var(--color-sky-bg)"
            label="标签管理"
            desc="管理题目标签"
            onClick={() => navigate('/tags')}
          />
          <Row
            icon={<Heart size={18} color="var(--color-lavender-deep)" />}
            iconBg="var(--color-lavender-bg)"
            label="我的收藏"
            desc={`${favoriteCount ?? 0} 道题目`}
            onClick={() => navigate('/favorites')}
          />
          <Row
            icon={<AlertCircle size={18} color="var(--color-rose-deep)" />}
            iconBg="var(--color-rose-bg)"
            label="错题本"
            desc={`${wrongCount ?? 0} 道错题`}
            onClick={() => navigate('/wrong')}
          />
        </div>

        <div className="zg-profile-section">
          <div className="zg-profile-section-title">
            <span>数据管理</span>
            <span className="card-id">LOCAL-04</span>
          </div>
          <div className="zg-profile-list">
            <Row
              icon={<Download size={18} color="var(--accent-solid)" />}
              iconBg="var(--color-mint-bg)"
              label="导出备份"
              desc="保存为 JSON 文件，换设备不丢题库"
              onClick={doExport}
            />
            <Row
              icon={<Upload size={18} color="var(--color-sky-deep)" />}
              iconBg="var(--color-sky-bg)"
              label="恢复备份"
              desc="从 JSON 备份合并或覆盖当前数据"
              onClick={() => fileRef.current?.click()}
            />
            <Row
              icon={<Trash2 size={18} color="var(--color-sky-deep)" />}
              iconBg="var(--color-sky-bg)"
              label="清除缓存"
              desc="清除浏览器缓存，不影响数据"
              onClick={clearCache}
            />
            <Row
              icon={<Trash2 size={18} color="var(--color-rose-deep)" />}
              iconBg="var(--color-rose-bg)"
              label="清除全部数据"
              desc="删除所有题目、分组、考试记录"
              danger
              onClick={() => setClearing(true)}
            />
          </div>
        </div>

        <div className="zg-profile-footer">{APP_NAME} v{APP_VERSION}</div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => void readBackup(event.target.files?.[0])}
      />

      {editingProfile && (
        <Modal
          title="编辑资料"
          onClose={() => setEditingProfile(false)}
          actions={
            <>
              <button className="btn btn-outline" onClick={() => setEditingProfile(false)}>
                取消
              </button>
              <button className="btn btn-gold" onClick={saveProfile}>
                保存
              </button>
            </>
          }
        >
          <div className="zg-field-label">昵称</div>
          <input
            className="input"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="本地用户"
          />

          <div className="zg-field-label" style={{ marginTop: 14 }}>
            头像
          </div>
          <div className="zg-avatar-edit">
            <span className="zg-avatar zg-avatar-preview">
              {avatar ? (
                <img src={avatar} alt="头像预览" />
              ) : (
                <UserRound size={28} color="var(--accent-solid)" />
              )}
            </span>
            <div>
              <button className="btn btn-sm btn-outline" onClick={() => avatarRef.current?.click()}>
                点击上传图片
              </button>
              <div className="zg-avatar-hint">支持 JPG/PNG, 不超过 500KB</div>
              {avatar && (
                <button className="btn btn-ghost btn-sm" onClick={() => setAvatar('')}>
                  删除头像
                </button>
              )}
            </div>
          </div>
          <input
            ref={avatarRef}
            type="file"
            accept="image/png,image/jpeg"
            hidden
            onChange={(event) => void pickAvatar(event.target.files?.[0])}
          />
        </Modal>
      )}

      {pendingBackup && (
        <Modal
          title="恢复备份"
          onClose={() => setPendingBackup(null)}
          actions={
            <>
              <button className="btn btn-outline" onClick={() => setPendingBackup(null)}>
                取消
              </button>
              <button className="btn btn-primary" disabled={busy} onClick={() => void restore('merge')}>
                合并
              </button>
              <button className="btn btn-gold" disabled={busy} onClick={() => void restore('replace')}>
                覆盖
              </button>
            </>
          }
        >
          <p className="zg-modal-text">
            备份包含 {pendingBackup.questions.length} 道题目，共{' '}
            {(pendingBackup.questionSets ?? []).length} 个题组。
            <br />
            合并会保留现有数据；覆盖会先清空当前题库。
          </p>
        </Modal>
      )}

      {clearing && (
        <Modal
          title="确认清除?"
          onClose={() => setClearing(false)}
          actions={
            <>
              <button className="btn btn-outline" onClick={() => setClearing(false)}>
                取消
              </button>
              <button className="btn btn-danger" onClick={() => void confirmClear()}>
                确认删除
              </button>
            </>
          }
        >
          <p className="zg-modal-text">
            这将永久删除所有题目、分组、考试记录和错题本数据，此操作不可撤销。
          </p>
        </Modal>
      )}
    </div>
  )
}
