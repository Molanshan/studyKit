import { useEffect } from 'react'
import { HashRouter, Link, Route, Routes } from 'react-router-dom'
import { useAppStore } from './lib/store'
import { requestPersistentStorage } from './lib/db'
import { Layout } from './components/Layout'
import { Toast } from './components/Toast'
import { Home } from './pages/Home'
import { Library } from './pages/Library'
import { ImportPage } from './pages/ImportPage'
import { PracticeHub } from './pages/PracticeHub'
import { PracticeSession } from './pages/PracticeSession'
import { Result } from './pages/Result'
import { Wrong } from './pages/Wrong'
import { Favorites } from './pages/Favorites'
import { Tags } from './pages/Tags'
import { QuestionDetail } from './pages/QuestionDetail'
import { Me } from './pages/Me'
import { SettingsPage } from './pages/Settings'
import { DebugParser } from './pages/DebugParser'

function ThemeSync() {
  const settings = useAppStore((state) => state.settings)

  useEffect(() => {
    document.documentElement.style.setProperty('--stem-size', `${settings.fontSize}px`)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', '#F7F5EC')
  }, [settings.fontSize])

  useEffect(() => {
    void requestPersistentStorage()
  }, [])

  return null
}

function NotFound() {
  return (
    <div className="shell">
      <div className="bg-layer" aria-hidden />
      <main className="main">
        <div className="empty" style={{ paddingTop: 80 }}>
          <div className="empty-icon">404</div>
          <h3>页面不存在</h3>
          <p>链接可能已经失效，回首页继续刷题吧。</p>
          <Link
            className="btn btn-primary"
            to="/"
            viewTransition
            onClick={() => {
              if ('startViewTransition' in document) {
                document.documentElement.classList.add('vt')
                window.setTimeout(
                  () => document.documentElement.classList.remove('vt'),
                  500,
                )
              }
              document.documentElement.dataset.dir = 'back'
            }}
          >
            返回首页
          </Link>
        </div>
      </main>
    </div>
  )
}

export function App() {
  return (
    <HashRouter>
      <ThemeSync />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/practice" element={<PracticeHub />} />
          <Route path="/wrong" element={<Wrong />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/tags" element={<Tags />} />
          <Route path="/question/:id" element={<QuestionDetail />} />
          <Route path="/me" element={<Me />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/debug/parser" element={<DebugParser />} />
        </Route>
        <Route path="/practice/session" element={<PracticeSession />} />
        <Route path="/result/:id" element={<Result />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toast />
    </HashRouter>
  )
}
