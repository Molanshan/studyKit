import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CircleHelp,
  ClipboardPaste,
  FileText,
  Link2,
  Pencil,
  Plus,
  Upload,
} from 'lucide-react'
import { extractTextFromFile, isSupportedFile } from '../lib/parser/extract'
import { parseText } from '../lib/parser/parse'
import { createQuestion, importQuestions } from '../lib/db'
import { useAppStore } from '../lib/store'
import { TYPE_META } from '../lib/constants'
import { truncate } from '../lib/utils'
import { Sheet } from '../components/ui'
import { Modal } from '../components/Modal'
import { UploadIllustration } from '../components/Illustrations'
import { QuestionEditor, toEditable, type EditableQuestion } from '../components/QuestionEditor'
import type { ImportDraft, ParseResult, QuestionType } from '../types'

type Step = 'source' | 'review'
type Tab = 'upload' | 'manual'
type SourceType = 'file' | 'paste' | 'url'

const MANUAL_TYPES: Array<{ value: QuestionType; label: string }> = [
  { value: 'choice', label: '选择题' },
  { value: 'fill', label: '填空题' },
  { value: 'judge', label: '判断题' },
  { value: 'term', label: '名词解释' },
  { value: 'short', label: '简答题' },
]

const HELP_BLOCKS = [
  {
    title: '选择题格式',
    text: '1. 以下哪个是正确的？\nA. 选项一\nB. 选项二\nC. 选项三\nD. 选项四\n答案：A\n解析：可写可不写',
  },
  {
    title: '填空题格式',
    text: '1. 中华人民共和国成立于____年。\n答案：1949\n\n多空用竖线分隔：\n2. ____是____的首都。\n答案：北京|中国',
  },
  {
    title: '判断题格式',
    text: '1. 地球是围绕太阳公转的。（√）\n答案：对\n\n也可以在题干后直接写（对）或（错）。',
  },
  {
    title: '名词解释格式',
    text: '1. MVC模式\n答案：Model-View-Controller，一种把业务逻辑、界面与数据分离的架构模式。',
  },
  {
    title: '简答题格式',
    text: '1. 简述光合作用的意义。\n答案：把光能转化为化学能，为生物提供有机物和氧气。',
  },
  {
    title: '提示与说明',
    text: '每题之间建议空一行；答案和解析各占一行；题号支持 1. / 1、/ 第1题 等写法。\n不确定的内容会标成待确认，不会静默丢弃。',
  },
]

function extensionOf(url: string): string | null {
  try {
    const path = new URL(url).pathname.toLowerCase()
    if (path.endsWith('.docx')) return 'docx'
    if (path.endsWith('.pdf')) return 'pdf'
    if (path.endsWith('.txt') || path.endsWith('.text')) return 'txt'
    if (path.endsWith('.md') || path.endsWith('.markdown')) return 'md'
    return null
  } catch {
    return null
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 15_000)
  try {
    return await fetch(url, { signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

async function fetchDocument(url: string): Promise<{ text: string; name: string }> {
  const candidates = [
    url,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    `https://corsproxy.io/?${encodeURIComponent(url)}`,
  ]
  let response: Response | null = null
  for (const candidate of candidates) {
    try {
      const result = await fetchWithTimeout(candidate)
      if (result.ok) {
        response = result
        break
      }
    } catch {
      // 尝试下一个代理
    }
  }
  if (!response) throw new Error('跨域访问被拒绝，请先下载文件再从本地上传')

  const contentType = response.headers.get('content-type') ?? ''
  const ext = extensionOf(url)
  const name = decodeURIComponent(new URL(url).pathname.split('/').pop() || '网络文档')
  if (ext === 'docx' || ext === 'pdf') {
    const file = new File([await response.arrayBuffer()], name, {
      type: contentType || 'application/octet-stream',
    })
    const extracted = await extractTextFromFile(file)
    return { text: extracted.text, name }
  }
  if (ext === 'txt' || ext === 'md' || contentType.includes('text/plain')) {
    return { text: await response.text(), name }
  }
  if (contentType.includes('text/html') || ext === null) {
    const html = await response.text()
    const text = stripHtml(html)
    if (text.length < 30) throw new Error('链接没有可读取的文档内容，可能需要先导出')
    return { text, name }
  }
  throw new Error('无法识别链接中的文件类型')
}

export function ImportPage() {
  const navigate = useNavigate()
  const showToast = useAppStore((state) => state.showToast)

  const [step, setStep] = useState<Step>('source')
  const [tab, setTab] = useState<Tab>('upload')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const [url, setUrl] = useState('')
  const [urlNotice, setUrlNotice] = useState<{ title: string; detail: string } | null>(null)

  const [manualType, setManualType] = useState<QuestionType>('choice')
  const [manualContent, setManualContent] = useState('')
  const [manualOptions, setManualOptions] = useState(['', '', '', ''])
  const [manualAnswer, setManualAnswer] = useState('')
  const [manualExplanation, setManualExplanation] = useState('')
  const [manualDifficulty, setManualDifficulty] = useState(3)
  const [savingManual, setSavingManual] = useState(false)

  const [result, setResult] = useState<ParseResult | null>(null)
  const [drafts, setDrafts] = useState<ImportDraft[]>([])
  const [fileName, setFileName] = useState<string | undefined>()
  const [sourceType, setSourceType] = useState<SourceType>('file')
  const [title, setTitle] = useState('')
  const [editing, setEditing] = useState<ImportDraft | null>(null)
  const [editDraft, setEditDraft] = useState<EditableQuestion | null>(null)
  const [importing, setImporting] = useState(false)

  const openReview = (parsed: ParseResult, source: SourceType, name?: string) => {
    const fallbackTitle = name ? name.replace(/\.[^.]+$/, '') : '粘贴导入'
    const finalTitle = parsed.title || fallbackTitle
    setResult(parsed)
    setTitle(finalTitle)
    setFileName(name)
    setSourceType(source)
    setDrafts(
      parsed.questions.map((question, index) => ({
        ...question,
        tempId: `draft_${Date.now()}_${index}`,
        included: true,
      })),
    )
    setStep('review')
  }

  const handleFile = async (file: File) => {
    if (!isSupportedFile(file)) {
      setError('暂不支持这个格式，请使用 docx、txt、md 或文本型 PDF')
      return
    }
    setLoading(true)
    setError('')
    try {
      const extracted = await extractTextFromFile(file)
      const parsed = parseText(extracted.text)
      if (extracted.warnings.length) showToast(extracted.warnings[0])
      openReview(parsed, 'file', file.name)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '解析失败，请换一个文件试试')
    } finally {
      setLoading(false)
    }
  }

  const handlePaste = () => {
    if (!pasteText.trim()) {
      setError('先粘贴一些题目内容')
      return
    }
    setError('')
    openReview(parseText(pasteText), 'paste')
    setPasteOpen(false)
    setPasteText('')
  }

  const handleUrl = async () => {
    const value = url.trim()
    if (!value) return
    setLoading(true)
    setUrlNotice(null)
    setError('')
    try {
      const fetched = await fetchDocument(value)
      openReview(parseText(fetched.text), 'url', fetched.name)
      setUrl('')
    } catch (caught) {
      setUrlNotice({
        title: '获取失败',
        detail:
          caught instanceof Error
            ? caught.message
            : '该链接无法直接读取，请先导出为 .docx / .txt 文件，再从本地上传。',
      })
    } finally {
      setLoading(false)
    }
  }

  const saveManual = async () => {
    if (!manualContent.trim()) return
    setSavingManual(true)
    try {
      const blankCount =
        manualType === 'fill' ? Math.max(manualAnswer.split('|').filter(Boolean).length, 1) : 0
      await createQuestion({
        type: manualType,
        multiple: false,
        content: manualContent.trim(),
        options:
          manualType === 'choice'
            ? manualOptions
                .map((content, index) => ({
                  label: String.fromCharCode(65 + index),
                  content: content.trim(),
                }))
                .filter((option) => option.content)
            : [],
        answer: manualAnswer.trim(),
        explanation: manualExplanation.trim(),
        blankCount,
        difficulty: manualDifficulty,
      })
      showToast('题目已保存', 'success')
      setManualContent('')
      setManualOptions(['', '', '', ''])
      setManualAnswer('')
      setManualExplanation('')
      setManualDifficulty(3)
      navigate(-1)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '保存失败')
    } finally {
      setSavingManual(false)
    }
  }

  const stats = useMemo(() => {
    let attention = 0
    for (const draft of drafts) {
      if (draft.confidence < 0.75 || draft.issues.length > 0) attention += 1
    }
    return { attention }
  }, [drafts])

  const patchDraft = (tempId: string, patch: Partial<ImportDraft>) => {
    setDrafts((items) => items.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item)))
  }

  const saveEdit = () => {
    if (!editing || !editDraft) return
    const blankCount =
      editDraft.type === 'fill' ? Math.max(editDraft.answer.split('|').filter(Boolean).length, 1) : 0
    patchDraft(editing.tempId, {
      type: editDraft.type,
      multiple: editDraft.multiple,
      content: editDraft.content.trim(),
      options: editDraft.options.filter((option) => option.content.trim()),
      answer: editDraft.answer.trim(),
      explanation: editDraft.explanation.trim(),
      blankCount,
      confidence: 1,
      issues: [],
    })
    setEditing(null)
    setEditDraft(null)
    showToast('已修正')
  }

  const convertUnparsed = (text: string, index: number) => {
    const draft: ImportDraft = {
      tempId: `unparsed_${Date.now()}_${index}`,
      type: 'short',
      multiple: false,
      content: text,
      options: [],
      answer: '',
      explanation: '',
      blankCount: 0,
      confidence: 0.5,
      issues: [
        { field: 'general', severity: 'warning', message: '由「未识别片段」转为题目，请补充答案' },
      ],
      raw: text,
      line: 0,
      included: true,
    }
    setDrafts((items) => [...items, draft])
    setResult((current) =>
      current ? { ...current, unparsed: current.unparsed.filter((_, i) => i !== index) } : current,
    )
    setEditing(draft)
    setEditDraft(toEditable(draft))
  }

  const doImport = async () => {
    if (drafts.length === 0) return
    setImporting(true)
    try {
      await importQuestions(drafts, {
        title: title.trim() || '未命名题库',
        fileName,
        sourceType,
        source: fileName,
      })
      showToast(`已导入 ${drafts.length} 道题`, 'success')
      navigate('/library', { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '导入失败')
    } finally {
      setImporting(false)
    }
  }

  if (step === 'source') {
    return (
      <div className="page zg-upload-page" style={{ gap: 0 }}>
        <header className="zg-subhead">
          <div className="zg-subhead-left">
            <button className="btn btn-ghost zg-back" onClick={() => navigate(-1)} aria-label="返回">
              <ArrowLeft size={20} />
            </button>
            <h1>添加题目</h1>
            <span className="sector-id zg-subhead-sector">SECTOR-IMP</span>
          </div>
          <button
            className="btn btn-ghost"
            onClick={() => setHelpOpen(true)}
            aria-label="格式教程"
            style={{
              width: 34,
              height: 34,
              borderRadius: 6,
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--bg-secondary)',
              color: 'var(--text-tertiary)',
            }}
          >
            <CircleHelp size={20} strokeWidth={1.8} />
          </button>
        </header>

        <div className="zg-segmented" style={{ margin: '0 0 16px' }}>
          <button data-active={tab === 'upload'} onClick={() => setTab('upload')}>
            上传文档
          </button>
          <button data-active={tab === 'manual'} onClick={() => setTab('manual')}>
            手动添加
          </button>
        </div>

        {error && (
          <div className="alert error" style={{ marginBottom: 16 }}>
            <AlertTriangle size={17} />
            <span>{error}</span>
          </div>
        )}

        {tab === 'upload' ? (
          <div className="zg-upload-body">
            <div
              className="zg-dropzone"
              data-over={dragOver}
              onDragOver={(event) => {
                event.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragOver(false)
                const file = event.dataTransfer.files?.[0]
                if (file) void handleFile(file)
              }}
              onClick={() => fileInput.current?.click()}
            >
              <UploadIllustration style={{ width: 100, height: 100 }} />
              <div style={{ textAlign: 'center' }}>
                <div className="zg-dropzone-title">
                  {loading ? '正在解析…' : '点击或拖拽文件到这里'}
                </div>
                <div className="zg-dropzone-desc">支持 Word (.docx)、PDF、TXT 格式</div>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept=".docx,.txt,.md,.markdown,.pdf"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void handleFile(file)
                  event.target.value = ''
                }}
              />
            </div>

            <div className="zg-divider-text">
              <span />
              <em>或者通过链接导入</em>
              <span />
            </div>

            <div className="card zg-link-card">
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ flex: 1, position: 'relative' }}>
                  <Link2
                    size={14}
                    style={{
                      position: 'absolute',
                      left: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--ink-3)',
                    }}
                  />
                  <input
                    className="input"
                    type="url"
                    placeholder="粘贴文档链接 (.docx / .pdf / .txt)"
                    value={url}
                    onChange={(event) => {
                      setUrl(event.target.value)
                      setUrlNotice(null)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handleUrl()
                    }}
                    style={{ paddingLeft: 34, width: '100%' }}
                    disabled={loading}
                  />
                </div>
                <button
                  className="btn btn-primary"
                  onClick={() => void handleUrl()}
                  disabled={loading || !url.trim()}
                  style={{ padding: '8px 16px', whiteSpace: 'nowrap', fontSize: 13 }}
                >
                  获取
                </button>
              </div>
              <div className="zg-link-hint">
                适用于公开可访问的 .docx / .pdf / .txt 文件直链。飞书、腾讯文档、语雀等在线文档请先导出再上传。
              </div>
            </div>

            {urlNotice && (
              <div className="card zg-link-notice">
                <AlertTriangle size={18} style={{ color: 'var(--color-peach-deep)', flexShrink: 0 }} />
                <div>
                  <div className="zg-link-notice-title">{urlNotice.title}</div>
                  <div className="zg-link-notice-detail">{urlNotice.detail}</div>
                </div>
              </div>
            )}

            <div className="zg-file-cards">
              {[
                { icon: FileText, label: 'Word', desc: '.docx', bg: 'var(--color-sky-bg)', color: 'var(--color-sky-deep)' },
                { icon: FileText, label: 'PDF', desc: '.pdf', bg: 'var(--color-rose-bg)', color: 'var(--color-rose-deep)' },
                { icon: FileText, label: 'TXT', desc: '.txt', bg: 'var(--color-mint-bg)', color: 'var(--color-mint-deep)' },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <div className="card zg-file-card" key={item.label}>
                    <span className="zg-format-icon" style={{ background: item.bg, color: item.color }}>
                      <Icon size={16} />
                    </span>
                    <div className="zg-file-label">{item.label}</div>
                    <div className="zg-file-desc">{item.desc}</div>
                  </div>
                )
              })}
            </div>

            <button
              className="btn btn-ghost btn-sm"
              style={{ alignSelf: 'center' }}
              onClick={() => setPasteOpen(true)}
            >
              <ClipboardPaste size={14} />
              粘贴文档内容
            </button>
          </div>
        ) : (
          <div className="zg-upload-body zg-manual-form">
            <div>
              <label className="zg-field-label">题目类型</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {MANUAL_TYPES.map((item) => (
                  <button
                    key={item.value}
                    className={`btn btn-sm ${manualType === item.value ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setManualType(item.value)
                      setManualAnswer('')
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="zg-field-label">
                {manualType === 'term' ? '概念名称' : '题目内容'}
              </label>
              <textarea
                className="input"
                value={manualContent}
                onChange={(event) => setManualContent(event.target.value)}
                rows={manualType === 'term' ? 1 : 3}
                placeholder={
                  manualType === 'term'
                    ? '输入概念名称（如：Servlet、MVC模式）...'
                    : '输入题目内容...'
                }
                style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6 }}
              />
            </div>

            {manualType === 'choice' && (
              <div>
                <label className="zg-field-label">选项</label>
                {manualOptions.map((option, index) => (
                  <div key={index} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <span
                      style={{
                        width: 32,
                        flex: '0 0 32px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--ink-3)',
                        fontWeight: 600,
                        fontSize: 13,
                      }}
                    >
                      {String.fromCharCode(65 + index)}
                    </span>
                    <input
                      className="input"
                      value={option}
                      onChange={(event) =>
                        setManualOptions((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? event.target.value : item,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="zg-field-label">
                {manualType === 'term' ? '解释内容' : '正确答案'}
              </label>
              {manualType === 'judge' ? (
                <div style={{ display: 'flex', gap: 8 }}>
                  {['对', '错'].map((value) => (
                    <button
                      key={value}
                      className={`btn btn-sm ${manualAnswer === value ? 'btn-primary' : 'btn-outline'}`}
                      style={{ flex: 1 }}
                      onClick={() => setManualAnswer(value)}
                    >
                      {value === '对' ? '√ 正确' : '× 错误'}
                    </button>
                  ))}
                </div>
              ) : manualType === 'choice' ? (
                <input
                  className="input"
                  value={manualAnswer}
                  onChange={(event) => setManualAnswer(event.target.value)}
                  placeholder="输入正确选项字母 (如 A)"
                />
              ) : manualType === 'term' ? (
                <textarea
                  className="input"
                  value={manualAnswer}
                  onChange={(event) => setManualAnswer(event.target.value)}
                  rows={4}
                  placeholder="输入该概念的详细解释内容..."
                />
              ) : (
                <textarea
                  className="input"
                  value={manualAnswer}
                  onChange={(event) => setManualAnswer(event.target.value)}
                  rows={2}
                  placeholder="输入正确答案..."
                />
              )}
            </div>

            <div>
              <label className="zg-field-label">解析 (可选)</label>
              <textarea
                className="input"
                value={manualExplanation}
                onChange={(event) => setManualExplanation(event.target.value)}
                rows={2}
                placeholder="输入解析..."
              />
            </div>

            <div>
              <label className="zg-field-label">难度</label>
              <select
                className="input"
                value={manualDifficulty}
                onChange={(event) => setManualDifficulty(Number(event.target.value))}
              >
                <option value={1}>简单</option>
                <option value={2}>较易</option>
                <option value={3}>中等</option>
                <option value={4}>较难</option>
                <option value={5}>困难</option>
              </select>
            </div>

            <button
              className="btn btn-gold btn-lg"
              onClick={() => void saveManual()}
              disabled={!manualContent.trim() || savingManual}
            >
              <Plus size={18} /> 保存题目
            </button>
          </div>
        )}

        {helpOpen && (
          <Modal title="题目格式要求与教程" onClose={() => setHelpOpen(false)}>
            <div className="zg-help-list">
              {HELP_BLOCKS.map((block) => (
                <div key={block.title}>
                  <div className="zg-help-title">{block.title}</div>
                  <pre className="zg-help-code">{block.text}</pre>
                </div>
              ))}
            </div>
          </Modal>
        )}

        {pasteOpen && (
          <Modal
            title="粘贴文档内容"
            onClose={() => setPasteOpen(false)}
            actions={
              <>
                <button className="btn btn-outline" onClick={() => setPasteOpen(false)}>
                  取消
                </button>
                <button className="btn btn-gold" onClick={handlePaste} disabled={!pasteText.trim()}>
                  解析内容
                </button>
              </>
            }
          >
            <textarea
              className="input"
              placeholder="在文档页面 Ctrl+A 全选 -> Ctrl+C 复制，然后在此处 Ctrl+V 粘贴..."
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              style={{
                width: '100%',
                minHeight: 150,
                resize: 'vertical',
                fontFamily: 'inherit',
                lineHeight: 1.6,
              }}
            />
          </Modal>
        )}

        <input
          type="file"
          accept=".docx,.txt,.md,.markdown,.pdf"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void handleFile(file)
            event.target.value = ''
          }}
        />
      </div>
    )
  }

  return (
    <div className="page zg-upload-page" style={{ gap: 16 }}>
      <header className="zg-subhead">
        <div className="zg-subhead-left">
          <button
            className="btn btn-ghost zg-back"
            onClick={() => setStep('source')}
            aria-label="返回"
          >
            <ArrowLeft size={20} />
          </button>
          <h1>添加题目</h1>
          <span className="sector-id zg-subhead-sector">SECTOR-IMP</span>
        </div>
      </header>

      {error && (
        <div className="alert error">
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      )}

      {result && result.unparsed.length > 0 && (
        <div className="card" style={{ padding: 16 }}>
          <div className="zg-field-label" style={{ marginBottom: 8 }}>
            未识别片段 ({result.unparsed.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {result.unparsed.slice(0, 6).map((text, index) => (
              <div key={`${text}_${index}`} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <span style={{ flex: 1, fontSize: 12, color: 'var(--ink-3)' }}>
                  {truncate(text, 70)}
                </span>
                <button className="btn btn-ghost btn-sm" onClick={() => convertUnparsed(text, index)}>
                  转为题目
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>识别到 {drafts.length} 道题目</div>
            <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 2 }}>
              来源: {fileName ?? '粘贴内容'}
              {stats.attention > 0 ? ` · ${stats.attention} 道待确认` : ''}
            </div>
          </div>
          <button
            className="btn btn-ghost"
            style={{ padding: '6px 12px', color: 'var(--ink-3)', fontSize: 13 }}
            onClick={() => {
              setDrafts([])
              setResult(null)
              setStep('source')
            }}
          >
            取消
          </button>
        </div>

        <div className="zg-parsed-list">
          {drafts.map((draft, index) => (
            <div className="zg-parsed-row" key={draft.tempId}>
              <span className="zg-parsed-index">{index + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="zg-parsed-content">{draft.content}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                  <span className={`tag tag-${TYPE_META[draft.type].color} type-chip`}>
                    {TYPE_META[draft.type].label}
                  </span>
                  {draft.explanation && <span className="tag tag-lavender">有解析</span>}
                  {(draft.confidence < 0.75 || draft.issues.length > 0) && (
                    <span className="tag tag-rose">待确认</span>
                  )}
                </div>
              </div>
              <button
                className="btn btn-ghost zg-icon-only"
                onClick={() => {
                  setEditing(draft)
                  setEditDraft(toEditable(draft))
                }}
                aria-label="编辑"
              >
                <Pencil size={14} />
              </button>
            </div>
          ))}
        </div>

        <button
          className="btn btn-gold btn-lg"
          style={{ width: '100%', marginTop: 12 }}
          onClick={() => void doImport()}
          disabled={drafts.length === 0 || importing}
        >
          <Upload size={16} />{' '}
          {importing ? '正在保存…' : `确认保存 ${drafts.length} 道题目`}
        </button>
      </div>

      <Sheet
        open={!!editing && !!editDraft}
        title="修正题目"
        onClose={() => {
          setEditing(null)
          setEditDraft(null)
        }}
        footer={
          <>
            <button
              className="btn btn-block"
              onClick={() => {
                if (!editing) return
                setDrafts((items) => items.filter((item) => item.tempId !== editing.tempId))
                setEditing(null)
                setEditDraft(null)
              }}
            >
              不导入这题
            </button>
            <button className="btn btn-primary btn-block" onClick={saveEdit}>
              保存修正
            </button>
          </>
        }
      >
        {editDraft && <QuestionEditor value={editDraft} onChange={setEditDraft} />}
        {editing && editing.issues.length > 0 && (
          <div className="alert" style={{ marginTop: 14 }}>
            <AlertTriangle size={16} />
            <div>
              {editing.issues.map((issue) => (
                <div key={issue.message}>{issue.message}</div>
              ))}
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
