import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  Box,
  ChartNoAxesCombined,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import { field } from '../program/scene'
import { compass, type Sample } from '../program/motion'
import { x, z } from '../platform/delivery'
import type { Setup, Trial } from './arena'
import type { Point } from './learn'
const palette = ['#7cebd3', '#92aeff', '#ffc662', '#ff7b39']
function MapView({
  setup,
  frames,
  trials,
  mini,
  known,
  cardinal,
}: {
  setup: Setup
  frames: Sample[]
  trials: Trial[]
  mini: boolean
  known?: Set<number>
  cardinal?: boolean
}) {
  const { world: w, robot } = setup
  const s = frames.at(-1)!
  const points = (cells: number[]) =>
    cells.map((c) => [x(c) * 30 + 15, z(c) * 30 + 15].join(',')).join(' ')
  const xy = (i: number) => `translate(${x(i) * 30 + 15},${z(i) * 30 + 15})`
  return (
    <svg
      className={mini ? 'mini10' : 'map10'}
      viewBox="-6 -6 342 282"
      role="img"
      aria-label="가상 로봇의 배송 경로"
    >
      <defs>
        <pattern id="grid10" patternUnits="userSpaceOnUse" width="30" height="30">
          <path d="M30 0H0V30" fill="none" stroke="#3a4652" strokeWidth="1" />
          <circle cx="15" cy="15" r=".75" fill="#53616c" />
        </pattern>
      </defs>
      <rect width="330" height="270" rx="4" fill="#1a222b" stroke="#76818d" strokeWidth="1.2" />
      <rect width="330" height="270" fill="url(#grid10)" />
      {w.blocks.map((i) => (
        <g key={i} transform={xy(i)} opacity={!known || known.has(i) ? 1 : 0.19}>
          <rect x="-14" y="-14" width="28" height="28" rx="3" fill="#0c1119" />
          <rect
            x="-14"
            y="-15"
            width="28"
            height="26"
            rx="3"
            fill="#505f70"
            stroke={known?.has(i) ? '#62ffe1' : '#788b9a'}
            strokeWidth=".7"
          />
          <path d="M-9 -8h18M-9 -4h18M-9 0h18M-9 4h18" stroke="#354352" strokeWidth="1.7" />
          <path d="M-12 -12h4M8 8h4" stroke="#ff8745" strokeWidth="2" />
        </g>
      ))}
      <circle
        cx={x(w.start) * 30 + 15}
        cy={z(w.start) * 30 + 15}
        r="11"
        fill="none"
        stroke="#fff"
        opacity=".65"
        strokeDasharray="2 2"
      />
      {trials.map((t, i) => (
        <g key={i}>
          <polyline
            points={points(t.cells)}
            stroke={palette[i]}
            fill="none"
            opacity=".8"
            strokeLinejoin="round"
            strokeWidth={3 + i * 0.7}
            strokeDasharray={i ? '6 5' : undefined}
          />
          <circle
            cx={x(t.cells.at(-1)!) * 30 + 15}
            cy={z(t.cells.at(-1)!) * 30 + 15}
            r={5 + i}
            stroke={palette[i]}
            strokeWidth="2"
            fill="#1b1e22"
          />
        </g>
      ))}
      {!trials.length && (
        <polyline
          points={frames.map((r) => [r.x * 10, r.z * 10].join(',')).join(' ')}
          stroke="#ff7b39"
          strokeWidth={mini ? 6 : 3.5}
          fill="none"
          strokeLinejoin="round"
        />
      )}
      <g transform={xy(w.parcel)} opacity={s.cargo ? 0.35 : 1}>
        <rect x="-10" y="-10" width="20" height="20" rx="3" fill="#ffb540" />
        <path d="M0 -10v20" stroke="#ffe8a1" strokeWidth="4" />
      </g>
      <g transform={xy(w.dock)}>
        <circle r="13" fill="#237e75" stroke="#64ffe4" strokeWidth="1.4" />
        <path d="M-4 8v-16h12l-3 5 3 4h-12" fill="#9affea" stroke="#9affea" strokeWidth="2" />
      </g>
      {!trials.length && (
        <g transform={`translate(${s.x * 10} ${s.z * 10}) rotate(${s.angle})`}>
          {!mini && cardinal && (
            <g transform={`rotate(${-s.angle})`}>
              {compass(w, robot, s).map((v, i) => (
                <path
                  key={i}
                  d={`M0 0V${-(v + 0.8) * 10}`}
                  transform={`rotate(${i * 90})`}
                  stroke="#55ebd8"
                  strokeWidth="1.1"
                />
              ))}
            </g>
          )}
          {!mini && !cardinal && (
            <g
              transform={`translate(${s.body.sensor_right * 10} ${-s.body.sensor_forward * 10}) rotate(${s.body.sensor_yaw})`}
            >
              {s.rays.map((v, i) => (
                <path
                  key={i}
                  d={`M0 0V${-v * 10}`}
                  transform={`rotate(${i * 15 - 90})`}
                  stroke="#55ebd8"
                  strokeWidth=".9"
                  opacity=".72"
                />
              ))}
            </g>
          )}
          <circle r={mini ? 13 : 12} fill="#ff6c26" stroke="#fff" strokeWidth="1.5" />
          {mini ? (
            <path d="M0 -10L8 7L0 4L-8 7Z" fill="white" />
          ) : (
            <>
              {Array.from({ length: robot.frame?.count ?? 4 }, (_, i) => {
                const n = (robot.frame?.count ?? 4) / 2
                return (
                  <rect
                    key={i}
                    x={i % 2 ? 5 : -10}
                    y={(n === 1 ? 0 : (Math.floor(i / 2) / (n - 1) - 0.5) * 15) - 2.5}
                    width="5"
                    height="5"
                    rx="1"
                    fill="#0e141d"
                  />
                )
              })}
              <path d="M0 -9 5 6 0 3 -5 6Z" fill="white" />
            </>
          )}
        </g>
      )}
    </svg>
  )
}
type StageProps = {
  setup: Setup
  frames: Sample[]
  trials: Trial[]
  training: boolean
  manual: boolean
  paused: boolean
  name: string
  friendly: boolean
  cardinal?: boolean
  discoveries?: { cell: number; tick: number }[]
  autoplay: boolean
  jump?: { tick: number }
  onTick?: (tick: number) => void
}
export function Stage({
  setup,
  frames,
  trials,
  training,
  manual,
  paused,
  name,
  friendly,
  autoplay,
  jump,
  onTick,
  discoveries,
  cardinal,
}: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null),
    view = useRef<ReturnType<typeof field> | null>(null)
  const [flat, mode] = useState(false),
    [index, seek] = useState(0),
    [playing, play] = useState(false),
    [rate, speed] = useState(4)
  const map = training || manual || flat
  const end = frames.length - 1
  useEffect(() => {
    seek(manual ? end : 0)
    play(autoplay && !manual && end > 0)
  }, [frames, autoplay, manual, end])
  useEffect(() => {
    if (!playing || paused || training) return
    if (index >= end) {
      play(false)
      return
    }
    const timer = setTimeout(() => seek(Math.min(end, index + rate)), 100)
    return () => clearTimeout(timer)
  }, [playing, paused, training, index, end, rate])
  useEffect(() => {
    if (jump) {
      play(false)
      seek(Math.max(0, Math.min(end, jump.tick)))
    }
  }, [jump])
  const pos = manual ? end : Math.min(end, index)
  useEffect(() => {
    if (map) return
    const v = field(canvas.current!, setup.world, setup.robot, friendly, cardinal)
    view.current = v
    return () => {
      v.dispose()
      view.current = null
    }
  }, [setup, map, friendly, cardinal])
  useEffect(() => {
    if (!map) view.current?.update(frames.slice(0, pos + 1), false, true)
  }, [map, frames, pos, setup, friendly])
  const s = frames[pos]
  useEffect(() => {
    onTick?.(s.tick)
  }, [s.tick, onTick])
  const known =
    discoveries && new Set(discoveries.filter((d) => d.tick <= s.tick).map((d) => d.cell))
  return (
    <section className="stage10">
      <div className="scene10">
        {!map && <canvas ref={canvas} aria-label="학습 결과 3D 재생" />}
        <MapView
          setup={setup}
          frames={frames.slice(0, pos + 1)}
          trials={trials}
          mini={!map}
          known={known}
          cardinal={cardinal}
        />
        <div className="float10">
          <b>
            <i />
            {name}
          </b>
          {!training && !manual && (
            <button onClick={() => mode(!flat)}>
              {flat ? <Box /> : <MapIcon />}
              {flat ? '3D 보기' : '경로 보기'}
            </button>
          )}
        </div>
        {map && (
          <div className="legend10">
            <span>수령</span>
            <span>배송</span>
            {known && <b>발견한 벽 {known.size}개</b>}
          </div>
        )}
        {training && trials.length > 0 && (
          <div className="paths10">
            {trials.map((t, i) => (
              <span key={i} style={{ color: palette[i] }}>
                #{i + 1}　{t.success ? '성공' : t.collision ? '충돌' : '제한'}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="transport10">
        {training ? (
          <>
            <Activity />
            최근 훈련 경로 {trials.length}개
          </>
        ) : manual ? (
          <>
            <MapIcon />
            시범 경로
          </>
        ) : (
          <>
            <button
              aria-label={playing ? '재생 일시정지' : '주행 재생'}
              disabled={!end}
              onClick={() => {
                if (pos === end) seek(0)
                play(!playing)
              }}
            >
              {playing ? <Pause /> : pos === end && end ? <RotateCcw /> : <Play />}
            </button>
            <input
              aria-label="재생 위치"
              type="range"
              min={0}
              max={end}
              value={pos}
              disabled={!end}
              onChange={(e) => {
                play(false)
                seek(+e.target.value)
              }}
            />
            <select aria-label="재생 배속" value={rate} onChange={(e) => speed(+e.target.value)}>
              {[1, 2, 4, 8, 16].map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
          </>
        )}
        {!training && (
          <code>
            {(s.tick / 10).toFixed(1)} / {(frames[end].tick / 10).toFixed(1)} s
          </code>
        )}
      </div>
    </section>
  )
}
const series = [
  ['rate', '성공률', '%'],
  ['reward', '평균 보상', ''],
  ['hits', '충돌률', '%'],
] as const
export function Chart({
  data,
  clone,
  pretraining,
}: {
  data: Point[]
  clone: boolean
  pretraining?: boolean
}) {
  const [key, select] = useState<(typeof series)[number][0]>('rate')
  const values = data.map((p) => p[key])
  const min = key === 'reward' ? Math.floor(Math.min(0, ...values)) : 0
  const max = key === 'reward' ? Math.ceil(Math.max(1, ...values)) : 100
  const points = values.map((n, i) => [
    (i * 600) / Math.max(1, data.length - 1),
    88 - ((n - min) / (max - min)) * 84,
  ])
  const line = points.map((p) => p.join(',')).join(' ')
  return (
    <section className="chart10">
      <div className="chartHead10">
        <ChartNoAxesCombined />
        <b>{pretraining ? '출발 모델 학습 추이' : '학습 추이'}</b>
        <small>
          {clone
            ? '시범 일치율 ' + (data.at(-1)?.accuracy?.toFixed(1) ?? '—') + '%'
            : '묶음별 평균'}
        </small>
      </div>
      <div className="stats10">
        {series.map(([id, label, unit]) => (
          <button key={id} onClick={() => select(id)} aria-pressed={key === id}>
            {label}
            <b>{data.length ? data.at(-1)![id].toFixed(1) + unit : '—'}</b>
          </button>
        ))}
      </div>
      <div className="plot10">
        <div>
          <span>{max}</span>
          <span>{(min + max) / 2}</span>
          <span>{min}</span>
        </div>
        <svg
          viewBox="0 0 600 92"
          preserveAspectRatio="none"
          role="img"
          aria-label="학습 기록 그래프"
        >
          <defs>
            <linearGradient id="fade10" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".28" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[4, 46, 88].map((y) => (
            <path
              d={`M0 ${y}H600`}
              key={y}
              stroke="var(--b-line)"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {points.length > 1 && (
            <>
              <polygon points={`0,90 ${line} 600,90`} fill="url(#fade10)" />
              <polyline
                points={line}
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
        {!data.length && <span>훈련을 시작하면 결과가 표시됩니다</span>}
      </div>
      {data.length > 0 && (
        <div className="axis10">
          <span>{data[0].n}회</span>
          <span>{data.at(-1)!.n}회</span>
        </div>
      )}
    </section>
  )
}
