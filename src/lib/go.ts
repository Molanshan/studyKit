import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

const TABS = ['/', '/library', '/practice', '/me']

/** 当前页面对应的底部标签序号，非标签页返回 -1。 */
function tabIndex(pathname: string): number {
  return TABS.findIndex((to) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`),
  )
}

interface GoOptions {
  replace?: boolean
}

/**
 * 程序化跳转也带上 View Transition，并给出前进/后退方向。
 * 底部标签按编号判断方向，其他页面默认视为前进。
 */
export function useGo() {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  return useCallback(
    (to: string, options: GoOptions = {}) => {
      const from = tabIndex(pathname)
      const target = tabIndex(to)
      document.documentElement.dataset.dir =
        from >= 0 && target >= 0 && target < from ? 'back' : 'forward'
      if (from >= 0 && target >= 0) {
        document.documentElement.style.setProperty(
          '--nav-slide-x',
          `${(target - from) * 100}%`,
        )
      }
      navigate(to, { replace: options.replace, viewTransition: true })
    },
    [navigate, pathname],
  )
}

/** 返回上一页：固定按后退方向；POP 时由路由器复用已记录的过渡。 */
export function useGoBack() {
  const navigate = useNavigate()

  return useCallback(() => {
    document.documentElement.dataset.dir = 'back'
    navigate(-1)
  }, [navigate])
}
