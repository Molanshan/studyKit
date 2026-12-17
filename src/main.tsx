import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 生产构建注册离线 Service Worker；开发服务器、Electron 与 Capacitor WebView 不注册。
if (
  import.meta.env.PROD &&
  !('Capacitor' in window) &&
  !/Electron/i.test(navigator.userAgent) &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 非安全上下文或浏览器不支持时静默降级为普通网页
    })
  })
}
