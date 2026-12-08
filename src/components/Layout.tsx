import { useLayoutEffect } from 'react'
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { BookOpen, ClipboardCheck, Home, UserRound } from 'lucide-react'

const NAV = [
  { to: '/', label: '首页', icon: Home },
  { to: '/library', label: '题库', icon: BookOpen },
  { to: '/practice', label: '练题', icon: ClipboardCheck },
  { to: '/me', label: '我的', icon: UserRound },
]

/** 仅在点击标签时临时开启 View Transitions，程序化跳转仍走页面自身动画。 */
let transitionTimer: number | undefined

function markTransition() {
  if (!('startViewTransition' in document)) return
  const root = document.documentElement
  root.classList.add('vt')
  if (transitionTimer) window.clearTimeout(transitionTimer)
  transitionTimer = window.setTimeout(() => {
    root.classList.remove('vt')
    transitionTimer = undefined
  }, 500)
}

const TAB_PATHS = NAV.map((item) => item.to)

/** 当前页面对应的底部标签序号，非标签页返回 -1。 */
function tabIndex(pathname: string): number {
  return TAB_PATHS.findIndex((to) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`),
  )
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
  const navType = useNavigationType()
  const active = tabIndex(pathname)

  // 切换前把滚动位置归零，避免过渡中途产生位置跳变
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    if (navType === 'POP') {
      document.documentElement.dataset.dir = 'back'
    }
  }, [pathname, navType])

  return (
    <div className="shell">
      <div className="bg-layer" aria-hidden />
      <main className="main">
        <Outlet />
      </main>

      {!hidesTabBar(pathname) && active >= 0 && (
        <nav className="bottom-nav">
          <span
            className="nav-indicator"
            style={{ transform: `translateX(${active * 100}%)` }}
          />
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                viewTransition
                data-active={tabIndex(item.to) === active}
                onClick={() => {
                  markTransition()
                  document.documentElement.dataset.dir =
                    tabIndex(item.to) > active ? 'forward' : 'back'
                }}
              >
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
