import type { PointerEvent } from 'react'
import { axles, type Frame } from './frame'
import { wheels } from '../drive/physics'

export function Drawing({
  frame: f,
  wheel,
  move,
}: {
  frame: Frame
  wheel: number
  move: (patch: Partial<Frame>, start: boolean) => void
}) {
  const r = wheels[wheel].radius * 49
  const scale = Math.max(f.length + 102, 234)
  const h = scale / 2
  const left = -f.width / 2,
    top = -f.length / 2
  function drag(e: PointerEvent<SVGSVGElement>, start = false) {
    const svg = e.currentTarget
    if (start) svg.setPointerCapture(e.pointerId)
    if (!svg.hasPointerCapture(e.pointerId)) return
    const matrix = svg.getScreenCTM()
    if (!matrix) return
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    move({ right: Math.round(point.x), forward: Math.round(-point.y) }, start)
  }
  return (
    <svg
      className="drawing9"
      viewBox={[-h, -h, scale, scale].join(' ')}
      aria-label="차체 설계도 · 센서를 드래그해 위치 변경"
      role="img"
      onPointerDown={(e) => drag(e, true)}
      onPointerMove={(e) => drag(e)}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          e.currentTarget.releasePointerCapture(e.pointerId)
      }}
    >
      <defs>
        <pattern id="treads9" width="20" height="5" patternUnits="userSpaceOnUse">
          <rect width="20" height="5" fill="#11161c" />
          <path d="M0 1L10 3 20 1" stroke="#455261" strokeWidth="1.6" fill="none" />
        </pattern>
        <linearGradient id="deck9" x2="1" y2="1">
          <stop stopColor="#cdd5dc" />
          <stop offset="1" stopColor="#82919f" />
        </linearGradient>
        <linearGradient id="ray9" x2="0" y2="1">
          <stop stopColor="#38fbdd" stopOpacity=".03" />
          <stop offset="1" stopColor="#41ffe3" stopOpacity=".48" />
        </linearGradient>
      </defs>
      <g stroke="#65818e" strokeWidth=".6" strokeDasharray="2 3">
        <path d={`M0 ${-h}V${h} M${-h} 0H${h}`} />
      </g>
      <g fill="#c7d3dd" fontSize="6.5" textAnchor="middle" fontFamily="monospace">
        <g transform={`translate(0 ${top - 30})`}>
          <path
            d={`M${left} 8v-15m0 7h${f.width}m0 8v-15`}
            stroke="#a7bac8"
            strokeWidth=".75"
            fill="none"
          />
          <rect x="-18" y="-5" width="36" height="10" rx="2" fill="#202932" />
          <text y="2">{f.width} cm</text>
        </g>
        <g transform={`translate(${-f.track / 2 - 27} 0) rotate(-90)`}>
          <path
            d={`M${top} 7v-14m0 7h${f.length}m0 7v-14`}
            stroke="#a7bac8"
            strokeWidth=".75"
            fill="none"
          />
          <rect x="-18" y="-5" width="36" height="10" rx="2" fill="#202932" />
          <text y="2">{f.length} cm</text>
        </g>
      </g>
      {axles(f).map((z) => (
        <g key={z} transform={`translate(0 ${-z})`}>
          <rect
            x={-f.track / 2}
            y="-4"
            width={f.track}
            height="8"
            fill="#15202b"
            stroke="#98a6ae"
            strokeWidth=".7"
          />
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${(s * f.track) / 2} 0)`}>
              <rect
                x="-11"
                width="22"
                y={-r}
                height={2 * r}
                rx="4"
                fill="url(#treads9)"
                stroke="#728191"
                strokeWidth=".7"
              />
              <rect x={s > 0 ? 11 : -14} y="-7" width="3" height="14" fill="#919caa" />
            </g>
          ))}
        </g>
      ))}
      <rect
        x={left}
        y={top}
        width={f.width}
        height={f.length}
        rx="5"
        fill="url(#deck9)"
        stroke="#e9eef0"
        strokeWidth="1"
      />
      <rect
        x={left + 5}
        y={top + 5}
        width={f.width - 10}
        height={f.length - 10}
        rx="3"
        stroke="#4c5b65"
        fill="none"
      />
      {[-1, 1].map((sign) => (
        <g key={sign}>
          <rect
            x={(sign * f.width) / 2 - 2}
            y={-f.length * 0.29}
            width="4"
            height={f.length * 0.58}
            fill="#fa712b"
          />
          {[-1, 1].map((t) => (
            <circle
              key={t}
              cx={sign * (f.width / 2 - 8)}
              cy={t * (f.length / 2 - 8)}
              r="1.7"
              fill="#233342"
            />
          ))}
        </g>
      ))}
      <path d={`M-6 ${top + 2}l6 -8 6 8z`} fill="#ff792c" />
      {Array.from({ length: 6 }, (_, i) => (
        <rect
          key={i}
          width={f.width * 0.4}
          height="1.8"
          x={-f.width * 0.2}
          y={f.length / 2 - 13 - i * 3.7}
          rx=".6"
          fill="#465461"
        />
      ))}
      <path
        d={`M${left + 14} ${top + 15}h${f.width - 28}v${f.length - 30}H${left + 14}Z`}
        fill="none"
        stroke="#32434e"
        strokeDasharray="2 2"
        strokeWidth=".65"
      />
      <g transform={`translate(${f.right} ${-f.forward}) rotate(${f.yaw})`}>
        <path d="M-76 0a76 76 0 0 1 152 0Z" fill="url(#ray9)" />
        {Array.from({ length: 13 }, (_, i) => (
          <path
            key={i}
            d="M0 0V-76"
            transform={`rotate(${i * 15 - 90})`}
            stroke={i === 6 ? '#fff' : '#43ffdf'}
            opacity={i === 6 ? 1 : 0.74}
            strokeWidth={i === 6 ? 1 : 0.48}
          />
        ))}
        <circle r="12" stroke="#5df7df" fill="#222e3a" strokeWidth="1.5" />
        <circle r="7.4" stroke="#96acbb" strokeWidth=".8" fill="#141c21" />
        <path d="M0 -6L5 4H-5Z" fill="#5df7df" />
      </g>
    </svg>
  )
}
