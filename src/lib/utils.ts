/** 把数组切成固定大小的块，避免一次性把超大 id 列表交给 IndexedDB。 */
export function chunkArray<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error('chunkArray: size must be a positive number')
  }
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

export function createId(prefix = ''): string {
  const value =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}${value}`
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** 题干去重用的规范化 key：忽略大小写、空白、标点与全角/半角差异。 */
export function questionKeyOf(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[，。！？、；：,.!?;:()\[\]【】（）“”"'’‘]/g, '')
    .trim()
}

export function splitAnswerLetters(value: string): string[] {
  const cleaned = value.toUpperCase().replace(/[^A-F]/g, '')
  return Array.from(new Set(cleaned.split(''))).sort()
}

export function truncate(text: string, length = 80): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > length ? `${clean.slice(0, length)}…` : clean
}

/** 一键复制：优先使用 Clipboard API，失败时回退到旧式选区复制。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 某些 WebView / 非安全上下文会拒绝 Clipboard API，继续走回退方案。
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-1000px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    return copied
  } catch {
    return false
  }
}

interface NativeDownloadBridge {
  saveDownload?: (fileName: string, base64Data: string) => string | Promise<string>
}

function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

/**
 * 触发文件下载。Android 原生壳里 blob 下载不生效，改走原生写入「下载」目录；
 * 返回保存位置（原生壳）或 null（浏览器 / 桌面端直接下载）。
 */
export async function downloadFile(
  filename: string,
  content: string,
  type = 'application/json',
): Promise<string | null> {
  const bridge = window as unknown as {
    TiKitDesktop?: NativeDownloadBridge
    TiKitNative?: NativeDownloadBridge
  }
  const native = bridge.TiKitDesktop?.saveDownload ? bridge.TiKitDesktop : bridge.TiKitNative
  if (native?.saveDownload) {
    const result = await native.saveDownload(filename, encodeBase64(content))
    if (result.startsWith('ok:')) return result.slice(3)
    throw new Error(result.startsWith('error:') ? result.slice(6) : '保存失败')
  }

  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // 立即 revoke 在部分 Chromium 版本会截断下载，延后释放
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return null
}

export function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}
