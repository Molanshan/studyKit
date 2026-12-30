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
        fill="#B8D8A0"
        stroke="#7A9A64"
        strokeWidth="1"
      />
      <path
        d="M40 10C35 30 28 50 20 65"
        stroke="#7A9A64"
        strokeWidth="1"
        strokeLinecap="round"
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
      <circle cx="60" cy="60" r="35" fill="#E8EEDC" stroke="#7A9A64" strokeWidth="2" />
      <path
        d="M45 60l10 10 20-20"
        stroke="#7A9A64"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="30" cy="30" r="4" fill="#D8CC92" />
      <circle cx="90" cy="25" r="3" fill="#C8C0A8" />
      <circle cx="25" cy="80" r="3" fill="#D8C0A0" />
      <circle cx="95" cy="85" r="4" fill="#C5D0B0" />
      <path
        d="M20 50l-5-5M100 50l5-5M20 70l-5 5M100 70l5 5"
        stroke="#A8842E"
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
        fill="#E8EEDC"
        stroke="#7A9A64"
        strokeWidth="2.5"
      />
      <line x1="48" y1="56" x2="76" y2="56" stroke="#7A9A64" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="48" y1="66" x2="76" y2="66" stroke="#7A9A64" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="48" y1="76" x2="66" y2="76" stroke="#7A9A64" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M62 30V12" stroke="#A89A78" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M52 22l10-10 10 10"
        stroke="#A89A78"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="84" cy="18" r="7" fill="#F0E6D8" stroke="#D8A878" strokeWidth="2" />
      <path d="M84 14v8M80 18h8" stroke="#D8A878" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
