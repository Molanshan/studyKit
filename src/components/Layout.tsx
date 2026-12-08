import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { BookOpen, ClipboardCheck, Home, UserRound } from 'lucide-react'

const NAV = [
  { to: '/', label: '首页', icon: Home },
  { to: '/library', label: '题库', icon: BookOpen },
  { to: '/practice', label: '练题', icon: ClipboardCheck },
  { to: '/me', label: '我的', icon: UserRound },
]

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
  const prevActive = useRef(active)

  // 首次打开应用时让区块依次进入；只执行一次，切换标签不重复
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('boot')
    const timer = window.setTimeout(() => root.classList.remove('boot'), 700)
    return () => window.clearTimeout(timer)
  }, [])

  // 切换前把滚动位置归零，避免过渡中途产生位置跳变
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    if (navType === 'POP') {
      const root = document.documentElement
      root.dataset.dir = 'back'
      if (prevActive.current >= 0 && active >= 0) {
        root.style.setProperty(
          '--nav-slide-x',
          `${(active - prevActive.current) * 100}%`,
        )
      }
    }
    prevActive.current = active
  }, [pathname, navType, active])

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
                onClick={(event) => {
                  const target = tabIndex(item.to)
                  // 已经在当前标签时不再压入历史、也不再播放一次切换
                  if (target === active) {
                    event.preventDefault()
                    return
                  }
                  document.documentElement.dataset.dir =
                    target > active ? 'forward' : 'back'
                  // 指示条在过渡快照里按槽位差滑动
                  document.documentElement.style.setProperty(
                    '--nav-slide-x',
                    `${(target - active) * 100}%`,
                  )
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
