import type { CSSProperties } from 'react'

export function DecoLeaf({ style }: { style?: CSSProperties }) {
  return (
    <svg
      className="deco-leaf"
      style={style}
      width="80"
      height="80"
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M40 10C25 25 15 45 20 65C30 55 45 40 60 20C55 15 47 12 40 10Z"
        fill="#B8E6D0"
        stroke="#7CC9A0"
        strokeWidth="1"
      />
      <path
        d="M40 10C35 30 28 50 20 65"
        stroke="#7CC9A0"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** 旧版「还没有题目」插画：错落的两页纸 + 对勾 */
export function DocIllustration({ style }: { style?: CSSProperties }) {
  return (
    <svg
      style={style}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="25"
        y="30"
        width="55"
        height="70"
        rx="4"
        fill="#E5F5ED"
        stroke="#7CC9A0"
        strokeWidth="2"
      />
      <rect
        x="40"
        y="25"
        width="55"
        height="70"
        rx="4"
        fill="#EDE5F7"
        stroke="#A68FD0"
        strokeWidth="2"
      />
      <line x1="50" y1="40" x2="85" y2="40" stroke="#B5AFA8" strokeWidth="2" strokeLinecap="round" />
      <line x1="50" y1="50" x2="80" y2="50" stroke="#B5AFA8" strokeWidth="2" strokeLinecap="round" />
      <line x1="50" y1="60" x2="75" y2="60" stroke="#B5AFA8" strokeWidth="2" strokeLinecap="round" />
      <circle cx="90" cy="30" r="8" fill="#F5E6A3" stroke="#D4A843" strokeWidth="1.5" />
      <path
        d="M88 30l2 2 4-4"
        stroke="#D4A843"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** 旧版考试完成插画：薄荷绿对勾圆 + 彩色纸屑。 */
export function ResultIllustration({ style }: { style?: CSSProperties }) {
  return (
    <svg
      style={style}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="60" cy="60" r="35" fill="#E5F5ED" stroke="#7CC9A0" strokeWidth="2" />
      <path
        d="M45 60l10 10 20-20"
        stroke="#7CC9A0"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="30" cy="30" r="4" fill="#F5E6A3" />
      <circle cx="90" cy="25" r="3" fill="#C9B8E8" />
      <circle cx="25" cy="80" r="3" fill="#F5C4A9" />
      <circle cx="95" cy="85" r="4" fill="#A8D8EA" />
      <path
        d="M20 50l-5-5M100 50l5-5M20 70l-5 5M100 70l5 5"
        stroke="#D4A843"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** 旧版上传区插画：绿色文档 + 紫色上传箭头 + 桃色加号。 */
export function UploadIllustration({ style }: { style?: CSSProperties }) {
  return (
    <svg
      style={style}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="38"
        y="38"
        width="48"
        height="58"
        rx="6"
        fill="#E5F5ED"
        stroke="#7CC9A0"
        strokeWidth="2.5"
      />
      <line x1="48" y1="56" x2="76" y2="56" stroke="#7CC9A0" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="48" y1="66" x2="76" y2="66" stroke="#7CC9A0" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="48" y1="76" x2="66" y2="76" stroke="#7CC9A0" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M62 30V12" stroke="#A68FD0" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M52 22l10-10 10 10"
        stroke="#A68FD0"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="84" cy="18" r="7" fill="#FBE8DA" stroke="#E8A07A" strokeWidth="2" />
      <path d="M84 14v8M80 18h8" stroke="#E8A07A" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function EmptyQuestionIllustration({ style }: { style?: CSSProperties }) {
  return (
    <svg
      style={style}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="30"
        y="45"
        width="60"
        height="50"
        rx="6"
        fill="#E5F5ED"
        stroke="#7CC9A0"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M60 35v-10" stroke="#A68FD0" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M52 33l8-8 8 8"
        stroke="#A68FD0"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="42" y1="60" x2="78" y2="60" stroke="#B5AFA8" strokeWidth="2" strokeLinecap="round" />
      <line x1="42" y1="68" x2="70" y2="68" stroke="#B5AFA8" strokeWidth="2" strokeLinecap="round" />
      <line x1="42" y1="76" x2="65" y2="76" stroke="#B5AFA8" strokeWidth="2" strokeLinecap="round" />
      <circle cx="85" cy="35" r="6" fill="#FBE8DA" stroke="#E8A07A" strokeWidth="1.5" />
      <path d="M85 32v6M82 35h6" stroke="#E8A07A" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
