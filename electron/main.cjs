const { app, BrowserWindow, Menu, ipcMain, protocol, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const APP_SCHEME = 'app'
const APP_HOST = 'tikit'
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`
const DIST_DIR = path.join(__dirname, '..', 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
])

if (process.env.TIKIT_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.TIKIT_DEBUG_PORT)
}

// 题库数据保存在固定的 userData 目录，升级应用不会丢
app.setPath('userData', path.join(app.getPath('appData'), 'TiKit'))

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const url = new URL(request.url)
      let rel = decodeURIComponent(url.pathname)
      if (!rel || rel === '/') rel = '/index.html'

      const filePath = path.normalize(path.join(DIST_DIR, rel))
      const insideDist = filePath === DIST_DIR || filePath.startsWith(DIST_DIR + path.sep)
      if (!insideDist) return new Response('Forbidden', { status: 403 })

      let target = filePath
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        // 单页应用回退到 index.html
        target = path.join(DIST_DIR, 'index.html')
      }

      const data = fs.readFileSync(target)
      const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream'
      return new Response(data, {
        status: 200,
        headers: {
          'content-type': type,
          'cache-control': 'no-cache',
        },
      })
    } catch {
      return new Response('Not Found', { status: 404 })
    }
  })
}

function registerIpc() {
  ipcMain.handle('tikit:save-download', async (_event, fileName, base64Data) => {
    try {
      const baseName = path.basename(String(fileName || '题Kit备份.json')).replace(/[\\/:*?"<>|]/g, '_')
      const dir = app.getPath('downloads')
      fs.mkdirSync(dir, { recursive: true })

      // 同名文件不覆盖：题Kit备份-20261217.json -> 题Kit备份-20261217(2).json
      const ext = path.extname(baseName)
      const stem = baseName.slice(0, baseName.length - ext.length)
      let target = path.join(dir, baseName)
      for (let index = 2; fs.existsSync(target); index += 1) {
        target = path.join(dir, `${stem}(${index})${ext}`)
      }

      fs.writeFileSync(target, Buffer.from(String(base64Data || ''), 'base64'))
      return `ok:${target}`
    } catch (error) {
      return `error:${error && error.message ? error.message : '写入失败'}`
    }
  })
}

function createWindow() {
  const win = new BrowserWindow({
    width: 480,
    height: 860,
    useContentSize: true,
    minWidth: 360,
    minHeight: 600,
    show: false,
    title: '题Kit',
    backgroundColor: '#f8f7f2',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })

  win.once('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_ORIGIN)) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    }
  })

  win.loadURL(`${APP_ORIGIN}/index.html`)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    registerAppProtocol()
    registerIpc()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
