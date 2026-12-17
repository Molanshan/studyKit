import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * 构建后生成离线 Service Worker：预缓存全部产物，导航请求走网络优先，
 * 断网时回退到缓存。只在生产构建生效，开发服务器不注册 SW。
 */
function offlineServiceWorker(): Plugin {
  let outDir = ''
  return {
    name: 'tikit-offline-sw',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files: string[] = []
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name)
          if (entry.isDirectory()) walk(full)
          else if (entry.name !== 'sw.js') files.push(path.relative(outDir, full).split(path.sep).join('/'))
        }
      }
      walk(outDir)
      files.sort()

      const hash = createHash('sha1')
      for (const rel of files) {
        hash.update(rel)
        hash.update(fs.readFileSync(path.join(outDir, rel)))
      }
      const revision = hash.digest('hex').slice(0, 10)
      const precache = ['/', ...files.map((file) => `/${file}`)]

      const source = `const CACHE = 'tikit-${revision}'
const PRECACHE = ${JSON.stringify(precache)}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

const isStaticAsset = (url) =>
  url.pathname.startsWith('/assets/') ||
  url.pathname.startsWith('/icons/') ||
  url.pathname === '/favicon-32.png' ||
  url.pathname === '/favicon-16.png' ||
  url.pathname === '/logo.webp' ||
  url.pathname === '/manifest.webmanifest'

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('/index.html').then((hit) => hit || caches.match('/')),
      ),
    )
    return
  }

  if (!isStaticAsset(url)) return

  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        }),
    ),
  )
})
`

      fs.writeFileSync(path.join(outDir, 'sw.js'), source)
    },
  }
}

export default defineConfig({
  plugins: [react(), offlineServiceWorker()],
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: {
          pdf: ['pdfjs-dist'],
          vendor: ['react', 'react-dom', 'react-router-dom', 'dexie'],
        },
      },
    },
  },
})
