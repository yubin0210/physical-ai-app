import { useLayoutEffect, useRef, useState } from 'react'
import {
  Box,
  Layers,
  Move,
  Radio,
  Scan,
  RotateCcw,
  Undo2,
  Redo2,
  Download,
  Upload,
  Check,
  ArrowRight,
  SlidersHorizontal,
  Ruler,
  CircleDot,
  PenTool,
  BookMarked,
  Trash2,
} from 'lucide-react'
import { start } from '../program/motion'
import type { Design, World } from '../platform/delivery'
import { studio } from '../workspace/viewer'
import { Dialog } from '../Panels'
import { Drawing } from './Drawing'
import {
  limit,
  metrics,
  minBase,
  normalize,
  parseFrame,
  presets,
  standard,
  valid,
  type Frame,
} from './frame'
import './builder.css'
type Props = {
  world: World
  design: Design
  frame?: Frame
  setFrame: (f?: Frame) => void
  friendly: boolean
  code: () => void
  parts: () => void
}
const tabs = [
  ['차체', Ruler],
  ['바퀴', CircleDot],
  ['센서', Radio],
] as const
const key = 'robolab.frames.v1'
type Snapshot = { name: string; frame: Frame }
function library(): Snapshot[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(data))
      return data.filter((item) => typeof item?.name === 'string' && valid(item?.frame))
  } catch {
    /* Temporary library if storage is unavailable. */
  }
  return []
}
function Model({ design, f, friendly }: { design: Design; f: Frame; friendly: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof studio> | null>(null)
  const [split, explode] = useState(false)
  useLayoutEffect(() => {
    const v = studio(ref.current!)
    scene.current = v
    return () => v.dispose()
  }, [])
  useLayoutEffect(() => {
    scene.current?.update(friendly, split, { ...design, frame: f }, design.suit)
  }, [f, design, split, friendly])
  return (
    <>
      <canvas tabIndex={0} ref={ref} aria-label="설계한 로봇 3D 모델. 드래그 또는 방향키로 회전" />
      <div className="viewtools9">
        <button onClick={() => explode(!split)} aria-pressed={split}>
          <Layers />
          {split ? '조립' : '분해'}
        </button>
        <button title="시점 복원" aria-label="시점 복원" onClick={() => scene.current?.reset()}>
          <RotateCcw />
        </button>
      </div>
    </>
  )
}
function Range({
  name,
  field,
  value,
  min,
  max,
  change,
}: {
  name: string
  field: keyof Frame
  value: number
  min: number
  max: number
  change: (value: number, start: boolean) => void
}) {
  const moving = useRef(false)
  const unit = field === 'yaw' ? '°' : 'cm'
  return (
    <label className="range9">
      <span>{name}</span>
      <output>
        {value} {unit}
      </output>
      <input
        type="range"
        disabled={min === max}
        min={min}
        max={max}
        value={value}
        aria-label={name}
        aria-valuetext={value + unit}
        style={{
          background: `linear-gradient(to right,var(--orange7) ${(100 * (value - min)) / (max - min || 1)}%,var(--b-line) 0)`,
        }}
        onPointerDown={() => (moving.current = false)}
        onPointerUp={() => (moving.current = false)}
        onPointerCancel={() => (moving.current = false)}
        onKeyDown={() => (moving.current = false)}
        onChange={(e) => {
          change(Number(e.target.value), !moving.current)
          moving.current = true
        }}
      />
      <small>{min}</small>
      <small>{max}</small>
    </label>
  )
}
export function Builder({ world, design, frame, setFrame, friendly, code, parts }: Props) {
  const f = frame ?? standard
  const [tab, select] = useState(0),
    [plan, draw] = useState(false)
  const [past, back] = useState<(Frame | undefined)[]>([]),
    [future, ahead] = useState<(Frame | undefined)[]>([])
  const [open, show] = useState(false),
    [list, save] = useState(library),
    [message, note] = useState('')
  const [name, title] = useState('설계 ' + (list.length + 1))
  const m = metrics({ ...design, frame: f })
  const reading = start(world, { ...design, frame: f })
  const predictedYaw = ((1.6 / reading.body.track) * 180) / Math.PI
  function edit(patch: Partial<Frame>, start = true) {
    if (start) back([...past.slice(-39), frame])
    ahead([])
    setFrame(normalize({ ...f, ...patch }))
  }
  function changeTab(i: number) {
    select(i)
    draw(i === 2)
  }
  function store(next: Snapshot[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      save(next)
      note('')
    } catch {
      note('이 브라우저에 저장할 수 없습니다. JSON 파일로 내보내세요.')
    }
  }
  function exportFrame() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify({ format: 'robolab.frame.v1', frame: f }, null, 2)], {
        type: 'application/json',
      }),
    )
    link.download = 'robolab-frame.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  }
  function range(field: keyof Frame, name: string, min: number, max: number) {
    return (
      <Range
        key={field}
        name={name}
        field={field}
        min={min}
        max={max}
        value={f[field]}
        change={(v, start) => edit({ [field]: v }, start)}
      />
    )
  }
  const preset = presets.find((p) =>
    Object.entries(p.frame).every(([k, n]) => f[k as keyof Frame] === n),
  )
  return (
    <main className="builder9">
      <div className="heading9">
        <h1>
          <PenTool />
          로봇 설계
        </h1>
        <div className="history9">
          <button
            aria-label="실행 취소"
            title="실행 취소"
            disabled={!past.length}
            onClick={() => {
              ahead([...future, frame])
              setFrame(past.at(-1))
              back(past.slice(0, -1))
            }}
          >
            <Undo2 />
          </button>
          <button
            aria-label="다시 적용"
            title="다시 적용"
            disabled={!future.length}
            onClick={() => {
              back([...past, frame])
              setFrame(future.at(-1))
              ahead(future.slice(0, -1))
            }}
          >
            <Redo2 />
          </button>
          <button
            disabled={!frame}
            onClick={() => {
              back([...past, frame])
              ahead([])
              setFrame(undefined)
            }}
          >
            <RotateCcw />
            기본형 복원
          </button>
        </div>
        <button className="library9" onClick={() => show(true)}>
          <BookMarked />
          설계 보관함
        </button>
        <button
          className="launch9"
          onClick={() => {
            if (!frame) setFrame(f)
            code()
          }}
        >
          Python으로 주행
          <ArrowRight />
        </button>
      </div>
      <div className="layout9">
        <section className="stage9">
          <div className="surface9">
            {plan ? (
              <Drawing frame={f} wheel={design.wheel} move={edit} />
            ) : (
              <Model f={f} design={design} friendly={friendly} />
            )}
            <div className="switch9">
              <button aria-pressed={!plan} onClick={() => draw(false)}>
                <Box />
                3D
              </button>
              <button aria-pressed={plan} onClick={() => draw(true)}>
                <Scan />
                설계도
              </button>
            </div>
            <span className="tag9">R-01 &nbsp; / &nbsp; {f.count}WD</span>
            <small className="hint9">
              <Move />
              {plan ? '드래그해서 센서 이동' : '드래그해서 회전'}
            </small>
          </div>
          <div className="metrics9">
            {[
              ['외형 폭', Math.round(m.width * 100), 'cm'],
              ['전체 길이', Math.round(m.length * 100), 'cm'],
              ['추정 질량', m.weight.toFixed(1), 'kg'],
              ['최대 가속도', m.acceleration.toFixed(2), 'm/s²'],
            ].map(([name, value, unit]) => (
              <div key={name}>
                <span>{name}</span>
                <b>{value}</b> {unit}
              </div>
            ))}
          </div>
        </section>
        <section className="controls9">
          <div className="preset9">
            <div>
              <h2>기본 설계</h2>
              <span>
                {preset ? preset.name : '사용자 설계'} · {f.count}륜
              </span>
            </div>
            <div>
              {presets.map(({ name, frame: p }) => (
                <button key={name} aria-pressed={preset?.name === name} onClick={() => edit(p)}>
                  <svg viewBox="-90 -110 180 220" aria-hidden="true">
                    <rect
                      x={-p.width / 2}
                      y={-p.length / 2}
                      width={p.width}
                      height={p.length}
                      stroke="currentColor"
                      fill="currentColor"
                      fillOpacity=".17"
                      rx="9"
                      strokeWidth="6"
                    />
                    {Array.from({ length: p.count }, (_, i) => (
                      <rect
                        key={i}
                        x={(p.track / 2) * (i % 2 ? 1 : -1) - 11}
                        y={
                          (p.count === 2
                            ? 0
                            : (Math.floor(i / 2) / (p.count / 2 - 1) - 0.5) * p.base) - 20
                        }
                        fill="currentColor"
                        width="22"
                        height="40"
                        rx="5"
                      />
                    ))}
                    <circle cy={-p.forward} r="12" fill="currentColor" />
                  </svg>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="tabs9">
            {tabs.map(([name, Icon], i) => (
              <button key={name} aria-pressed={i === tab} onClick={() => changeTab(i)}>
                <Icon />
                {name}
              </button>
            ))}
          </div>
          <div className="settings9">
            {tab === 0 ? (
              <>
                {range('width', '차체 폭', 54, 116)}
                {range('length', '차체 길이', Math.max(88, minBase(f.count) + 16), 208)}
                <p>
                  <strong>목표 속도 2 m/s까지 약 {(2 / m.acceleration).toFixed(2)}초</strong>
                  정지 상태에서 출발해요. 모터를 그대로 두고 차체가 커질 때 가속 시간이 어떻게
                  달라지는지 확인해 보세요.
                </p>
              </>
            ) : tab === 1 ? (
              <>
                <div className="count9">
                  {[2, 4, 6, 8].map((n) => (
                    <button
                      key={n}
                      aria-pressed={f.count === n}
                      onClick={() =>
                        edit({
                          count: n,
                          base:
                            n === 2
                              ? 0
                              : limit(
                                  f.base || 84,
                                  minBase(n),
                                  Math.max(minBase(n), f.length - 16),
                                ),
                        })
                      }
                    >
                      {n}륜
                    </button>
                  ))}
                </div>
                {range('track', '좌우 바퀴 간격', f.width + 36, 156)}
                {f.count !== 2 &&
                  range(
                    'base',
                    minBase(f.count) === f.length - 16
                      ? '차체를 늘리면 간격 조절 가능'
                      : '앞뒤 차축 간격',
                    minBase(f.count),
                    f.length - 16,
                  )}
                <p>
                  <strong>2초간 예상 회전각 {predictedYaw.toFixed(1)}°</strong>
                  왼쪽 1.4 m/s, 오른쪽 0.6 m/s로 달릴 때의 값이에요. 코딩에서 ‘좌우 바퀴 제어’
                  예제로 확인해 보세요.
                </p>
              </>
            ) : (
              <>
                {range(
                  'right',
                  '좌우 위치',
                  15 - Math.floor(f.width / 2),
                  Math.floor(f.width / 2) - 15,
                )}
                {range(
                  'forward',
                  '앞뒤 위치',
                  16 - Math.floor(f.length / 2),
                  Math.floor(f.length / 2) - 16,
                )}
                {range('yaw', '센서 방향', -180, 180)}
                <p>
                  <strong>{world.name} · 출발점 센서값</strong>
                  <span className="readings9">
                    좌 {reading.left.toFixed(2)} m　정면 {reading.front.toFixed(2)} m　우{' '}
                    {reading.right.toFixed(2)} m
                  </span>
                  오른쪽과 앞쪽이 양수예요. 방향은 시계 방향으로 증가해요.
                </p>
              </>
            )}
          </div>
          <div className="footer9">
            <span>
              {frame ? (
                <>
                  <Check />
                  코딩에 적용됨
                </>
              ) : (
                '기본형 미리보기'
              )}
            </span>
            <button onClick={parts}>
              <SlidersHorizontal />
              부품 설정
            </button>
          </div>
        </section>
      </div>
      {open && (
        <Dialog title="설계 보관함" close={() => show(false)}>
          <div className="files9">
            <p>
              차체 치수와 바퀴 배치, 센서 위치를 저장합니다. 모터, 타이어, 센서 종류와 코드는 별도로
              유지됩니다.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim()) return
                if (
                  list.some((v) => v.name === name.trim()) &&
                  !confirm('같은 이름의 설계를 바꿀까요?')
                )
                  return
                store([
                  { name: name.trim(), frame: f },
                  ...list.filter((v) => v.name !== name.trim()),
                ])
              }}
            >
              <input
                maxLength={32}
                value={name}
                aria-label="설계 이름"
                onChange={(e) => title(e.target.value)}
              />
              <button className="launch9" disabled={!name.trim()}>
                설계 저장
              </button>
            </form>
            {message && <p role="alert">{message}</p>}
            <div>
              <button onClick={exportFrame}>
                <Download />
                JSON 내보내기
              </button>
              <label>
                <Upload />
                JSON 불러오기
                <input
                  type="file"
                  accept=".json"
                  aria-label="설계 파일 선택"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    try {
                      if (file.size > 8192) throw Error()
                      const next = parseFrame(await file.text())
                      edit(next)
                      note('')
                      show(false)
                    } catch {
                      note('유효한 RoboLab 차체 설계 파일을 선택하세요.')
                    }
                  }}
                />
              </label>
            </div>
            {list.map((v, i) => (
              <div key={v.name}>
                <button
                  onClick={() => {
                    edit(v.frame)
                    show(false)
                  }}
                >
                  {v.name}{' '}
                  <small>
                    {v.frame.count}륜 · {v.frame.width} × {v.frame.length} cm
                  </small>
                </button>
                <button
                  aria-label={v.name + ' 삭제'}
                  onClick={() => {
                    if (confirm('저장된 설계를 삭제할까요?')) store(list.filter((_, n) => i !== n))
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        </Dialog>
      )}
    </main>
  )
}
