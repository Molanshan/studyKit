import { useEffect, useState } from 'react'

const CX = 130
const CY = 150
const R = 84

/** 六边形外框的六个顶点 */
const FACE = '130,0 260,75 260,225 130,300 0,225 0,75'

/** 12 个刻度的位置，整点位置的刻度更长 */
const TICKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 30 * Math.PI) / 180
  const major = i % 3 === 0
  const outer = R
  const inner = major ? R - 10 : R - 6
  return {
    x1: CX + inner * Math.sin(angle),
    y1: CY - inner * Math.cos(angle),
    x2: CX + outer * Math.sin(angle),
    y2: CY - outer * Math.cos(angle),
    major,
  }
})

/** 按设备当前时间算出三根指针各自的角度（十二点方向为 0 度） */
function anglesNow() {
  const now = new Date()
  const s = now.getSeconds()
  const m = now.getMinutes()
  const h = now.getHours() % 12
  return {
    hour: (h + m / 60) * 30,
    minute: (m + s / 60) * 6,
    second: s * 6,
  }
}

export function BgClock() {
  const [angles, setAngles] = useState(anglesNow)

  // 每秒对齐到整秒更新一次，不用逐帧动画
  useEffect(() => {
    let timer: number | undefined
    const tick = () => {
      setAngles(anglesNow())
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000))
    }
    timer = window.setTimeout(tick, 1000 - (Date.now() % 1000))
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <svg className="bg-clock" viewBox="0 0 260 300" aria-hidden="true">
      <polygon className="bg-clock-face" points={FACE} />

      {TICKS.map((tick, index) => (
        <line
          key={index}
          className={tick.major ? 'bg-clock-tick bg-clock-tick-major' : 'bg-clock-tick'}
          x1={tick.x1}
          y1={tick.y1}
          x2={tick.x2}
          y2={tick.y2}
        />
      ))}

      <line
        className="bg-clock-hand bg-clock-hand-hour"
        x1={CX}
        y1={CY}
        x2={CX}
        y2={CY - 46}
        transform={`rotate(${angles.hour} ${CX} ${CY})`}
      />
      <line
        className="bg-clock-hand bg-clock-hand-minute"
        x1={CX}
        y1={CY}
        x2={CX}
        y2={CY - 66}
        transform={`rotate(${angles.minute} ${CX} ${CY})`}
      />
      <line
        className="bg-clock-hand bg-clock-hand-second"
        x1={CX}
        y1={CY + 10}
        x2={CX}
        y2={CY - 74}
        transform={`rotate(${angles.second} ${CX} ${CY})`}
      />
      <circle className="bg-clock-pin" cx={CX} cy={CY} r={2.5} />
    </svg>
  )
}
