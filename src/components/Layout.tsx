import { Link, Outlet, useLocation } from 'react-router-dom'
import { BookOpen, ClipboardCheck, Home, UserRound } from 'lucide-react'

const NAV = [
  { to: '/', label: '首页', icon: Home },
  { to: '/library', label: '题库', icon: BookOpen },
  { to: '/practice', label: '练题', icon: ClipboardCheck },
  { to: '/me', label: '我的', icon: UserRound },
]

function isActive(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}

/** 旧版在导入页、题目详情、考试流程中隐藏底部导航。 */
function hidesTabBar(pathname: string): boolean {
  return (
    pathname.startsWith('/import') ||
    pathname.includes('/question/') ||
    pathname.startsWith('/practice/session') ||
    pathname.startsWith('/result')
  )
}

export function Layout() {
  const { pathname } = useLocation()

  return (
    <div className="shell">
      <main className="main">
        <Outlet />
      </main>

      {!hidesTabBar(pathname) && (
        <nav className="bottom-nav">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <Link key={item.to} to={item.to} data-active={isActive(pathname, item.to)}>
                <span className="nav-icon">
                  <Icon size={22} strokeWidth={1.8} />
                </span>
                <span className="nav-label">{item.label}</span>
              </Link>
            )
          })}
        </nav>
      )}
    </div>
  )
}
