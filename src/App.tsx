import { useEffect } from 'react'
import { Link, RouterProvider, createHashRouter } from 'react-router-dom'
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
    if (meta) meta.setAttribute('content', '#f8f7f2')
  }, [settings.fontSize])

  useEffect(() => {
    void requestPersistentStorage()
  }, [])

  // View Transitions 只开启一次，之后一直保留，避免切换结束后重新触发进入动画
  useEffect(() => {
    if ('startViewTransition' in document) {
      document.documentElement.classList.add('vt')
    }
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

const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/library', element: <Library /> },
      { path: '/import', element: <ImportPage /> },
      { path: '/practice', element: <PracticeHub /> },
      { path: '/wrong', element: <Wrong /> },
      { path: '/favorites', element: <Favorites /> },
      { path: '/tags', element: <Tags /> },
      { path: '/question/:id', element: <QuestionDetail /> },
      { path: '/me', element: <Me /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/debug/parser', element: <DebugParser /> },
    ],
  },
  { path: '/practice/session', element: <PracticeSession /> },
  { path: '/result/:id', element: <Result /> },
  { path: '*', element: <NotFound /> },
])

export function App() {
  return (
    <>
      <ThemeSync />
      <RouterProvider router={router} />
      <Toast />
    </>
  )
}
