import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Blocks,
  BookOpen,
  Check,
  ChevronDown,
  CodeXml,
  Crosshair,
  Download,
  FileCode2,
  PenTool,
  FolderOpen,
  MapPin,
  Pause,
  Play,
  Plus,
  Radar,
  RotateCcw,
  Save,
  Scan,
  SlidersHorizontal,
  Square,
  StepForward,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react'
import { Dialog } from '../Panels'
import { sensors, motors, wheels } from '../drive/physics'
import type { Collection } from '../platform/project'
import type { Design, World } from '../platform/delivery'
import { allowed, type RequestAccess, type Tier } from '../platform/access'
import type { Machine } from '../builder/frame'
import { field } from './scene'
import { csv, clamp, type Sample } from './motion'
import { actions, api, examples, generate, initialBlocks, type Block } from './programs'
import { controller, initial, states } from './controller'
import { Editor } from './Editor'
import './code.css'

type Props = {
  design: Design & Machine
  friendly: boolean
  db: Collection
  save: (db: Collection) => void
  openBench: () => void
  openBuilder: () => void
  paused: boolean
  access: RequestAccess
  tier: Tier
}
const storageKey = 'robolab.code.v1'
type FileEntry = { name: string; source: string }
type Draft = { source: string; blocks: Block[]; visual: boolean; files: FileEntry[] }
function load(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (
      d &&
      typeof d.source === 'string' &&
      Array.isArray(d.files) &&
      d.files.every(
        (f: FileEntry) => typeof f?.name === 'string' && typeof f?.source === 'string',
      ) &&
      Array.isArray(d.blocks) &&
      d.blocks.length &&
      d.blocks.every(
        (b: Block) =>
          Object.hasOwn(actions, b.action) &&
          Number.isFinite(b.value) &&
          Number.isInteger(b.ticks) &&
          b.ticks > 0,
      )
    )
      return d
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return { source: examples[0].source, blocks: initialBlocks, visual: false, files: [] }
}
function download(text: string, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function BlockEditor({
  blocks,
  change,
  convert,
}: {
  blocks: Block[]
  change: (b: Block[]) => void
  convert: () => void
}) {
  const [revision, reshuffle] = useState(0)
  return (
    <div className="blocks8">
      <p>위에서부터 차례대로 실행해요. 한 단계는 0.1초예요.</p>
      {blocks.map((b, i) => {
        const edit = (patch: Partial<Block>) =>
          change(blocks.map((v, n) => (n === i ? { ...v, ...patch } : v)))
        function move(offset: number) {
          const next = [...blocks]
          next.splice(i, 1)
          next.splice(i + offset, 0, b)
          reshuffle(revision + 1)
          change(next)
        }
        return (
          <div key={i} className="cmd8">
            <b>{i + 1}</b>
            <select
              aria-label={i + 1 + '번 동작'}
              value={b.action}
              onChange={(e) => {
                const action = e.target.value as Block['action']
                edit({ action, value: { forward: 2, power: 0.5, turn: 90, stop: 0 }[action] })
              }}
            >
              {Object.entries(actions).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
            {b.action !== 'stop' && (
              <input
                type="number"
                aria-label={i + 1 + '번 제어값'}
                step="any"
                key={b.action + '-' + i + '-' + blocks.length + '-' + revision}
                defaultValue={b.value}
                onChange={(e) =>
                  edit({
                    value: clamp(
                      Number(e.target.value),
                      b.action === 'turn' ? 180 : b.action === 'power' ? 1 : 20,
                    ),
                  })
                }
                onBlur={(e) => (e.target.value = String(b.value))}
              />
            )}
            <input
              aria-label={i + 1 + '번 단계 수'}
              type="number"
              min="1"
              max="2400"
              value={b.ticks}
              onChange={(e) =>
                edit({ ticks: Math.min(2400, Math.max(1, Math.floor(Number(e.target.value)))) })
              }
            />
            단계
            <div>
              <button aria-label="위로" disabled={i === 0} onClick={() => move(-1)}>
                <ArrowUp />
              </button>
              <button
                aria-label="아래로"
                disabled={i === blocks.length - 1}
                onClick={() => move(1)}
              >
                <ArrowDown />
              </button>
              <button
                aria-label="블록 삭제"
                disabled={blocks.length === 1}
                onClick={() => change(blocks.filter((_, n) => n !== i))}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        )
      })}
      <div className="row8">
        <button
          disabled={blocks.length >= 60}
          onClick={() => change([...blocks, { ...initialBlocks[0] }])}
        >
          <Plus />
          블록 추가
        </button>
        <button onClick={convert}>
          <CodeXml />
          Python으로 편집
        </button>
      </div>
      <pre>{generate(blocks)}</pre>
    </div>
  )
}
function Preview({
  world,
  design,
  history,
  friendly,
}: {
  world: World
  design: Design & Machine
  history: Sample[]
  friendly: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    view = useRef<ReturnType<typeof field> | null>(null)
  const [wide, top] = useState(false),
    [rays, show] = useState(true)
  useEffect(() => {
    const v = field(canvas.current!, world, design, friendly)
    view.current = v
    return () => v.dispose()
  }, [world, design, friendly])
  useEffect(
    () => view.current!.update(history, wide, rays),
    [history, wide, rays, world, design, friendly],
  )
  const s = history.at(-1)!
  return (
    <div className="view8">
      <canvas aria-label="R-01 주행 시뮬레이션" ref={canvas} />
      <div className="hud8">
        <span>
          <i />
          R-01 {design.frame ? design.frame.count + 'WD' : ''} &nbsp; / &nbsp;
          {wide ? 'TOP' : 'FOLLOW'}
        </span>
        <div>
          <button
            aria-label="센서 광선"
            title="센서 광선"
            aria-pressed={rays}
            onClick={() => show(!rays)}
          >
            <Radar />
          </button>
          <button onClick={() => top(!wide)}>
            {wide ? <Crosshair /> : <Scan />}
            {wide ? '로봇 추적' : '전체 지도'}
          </button>
        </div>
      </div>
      <div className="readout8">
        <span>
          X {s.x.toFixed(2)}　Z {s.z.toFixed(2)}　{Math.round(s.angle) % 360}°
        </span>
        <span>
          {s.delivered
            ? '배송 성공'
            : s.hit
              ? '충돌 감지'
              : s.cargo
                ? '상자 수령 완료'
                : '충돌 ' + s.collisions + '회'}
        </span>
      </div>
    </div>
  )
}
function Graph({
  history,
  range,
  exportCsv,
}: {
  history: Sample[]
  range: number
  exportCsv: () => void
}) {
  const rows = history.slice(-101),
    s = rows.at(-1)!
  const max = Math.ceil(Math.max(range, ...rows.map((r) => Math.abs(r.speed))))
  const min = rows.some((r) => r.speed < 0) ? -max : 0
  const points = (key: 'front' | 'speed') =>
    rows.map((s, i) => i * 5 + ',' + ((max - s[key]) * 90) / (max - min)).join(' ')
  return (
    <section className="chart8">
      <div className="row8">
        <Activity />
        <strong>실시간 데이터</strong>
        <span>최근 10초</span>
        <button onClick={exportCsv} title="실행 데이터 내보내기">
          <Download />
          CSV
        </button>
      </div>
      <div className="plot8">
        <div>
          <span>{max}</span>
          <span>{(max + min) / 2}</span>
          <span>{min}</span>
        </div>
        <svg
          viewBox="0 -3 500 96"
          preserveAspectRatio="none"
          role="img"
          aria-label="전방 거리와 주행 속도 그래프"
        >
          {[0, 45, 90].map((y) => (
            <path
              key={y}
              d={`M0 ${y}H500`}
              stroke="var(--b-line)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {(['front', 'speed'] as const).map((k) => (
            <polyline
              key={k}
              points={points(k)}
              strokeWidth="2"
              fill="none"
              stroke={k === 'front' ? 'var(--cyan8)' : 'var(--b-active)'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
      <div className="time8">
        <span>{(rows[0].tick / 10).toFixed(1)} s</span>
        <span>{((rows[0].tick + 100) / 10).toFixed(1)} s</span>
      </div>
      <div className="stats8">
        {[
          ['속도', s.speed, 'm/s'],
          [s.body.sensor_yaw ? '센서축' : '전방', s.front, 'm'],
          [s.body.sensor_yaw ? '−90°' : '좌측', s.left, 'm'],
          [s.body.sensor_yaw ? '+90°' : '우측', s.right, 'm'],
        ].map(([name, n, unit]) => (
          <div key={name}>
            <span>{name}</span>
            <b>{Number(n).toFixed(2)}</b> {unit}
          </div>
        ))}
      </div>
    </section>
  )
}
export function CodeStudio({
  design: current,
  friendly,
  db,
  save,
  paused,
  openBench,
  openBuilder,
  access,
  tier,
}: Props) {
  const index = db.active > 0 && db.active < 3 && !allowed(tier, 'extraWorld') ? 0 : db.active
  const world = db.projects[index].world
  const { motor, sensor, wheel, power, suit, name, frame } = current
  const design = useMemo(
    () => ({ motor, sensor, wheel, power, suit, name, frame }),
    [motor, sensor, wheel, power, suit, name, frame],
  )
  const [draft, set] = useState(load),
    [saved, ok] = useState(true),
    [rate, speed] = useState(1)
  const [modal, open] = useState<'api' | 'files' | 'save' | null>(null),
    [filename, title] = useState('주행 실험 1')
  const [report, send] = useState(() => initial(world, design))
  const control = useMemo(() => controller(world, design, send), [world, design])
  const output = useRef<HTMLPreElement>(null)
  const { source, blocks, visual, files } = draft
  const text = visual ? generate(blocks) : source
  const { status, log, line, history } = report
  const s = history.at(-1)!
  const active = status === 'running',
    loading = status === 'loading',
    live = active || loading || status === 'paused'
  useEffect(() => {
    control.reset()
    return control.destroy
  }, [control])
  useEffect(() => control.speed(rate), [rate, control])
  useEffect(() => {
    if (paused || modal) control.pause()
  }, [paused, modal, control])
  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight
  }, [log])
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft))
      ok(true)
    } catch {
      ok(false)
    }
  }, [draft])
  function change(patch: Partial<Draft>) {
    if (report.status !== 'idle') control.reset()
    set({ ...draft, ...patch })
  }
  function replace(next: string) {
    if (
      source !== next &&
      !examples.some((e) => e.source === source) &&
      !files.some((f) => f.source === source) &&
      !confirm('저장 목록에 없는 현재 Python 코드를 교체할까요?')
    )
      return
    change({ source: next, visual: false })
    open(null)
  }
  function run() {
    if (active) control.pause()
    else if (!loading) void control.run(text)
  }
  function store() {
    const name = filename.trim()
    if (!name) return
    if (files.some((f) => f.name === name) && !confirm('같은 이름의 코드를 덮어쓸까요?')) return
    set({ ...draft, files: [{ name, source: text }, ...files.filter((f) => f.name !== name)] })
    open('files')
  }
  const info =
    wheels[wheel].name +
    ' · ' +
    motors[motor].name +
    ' · ' +
    power +
    '% · ' +
    sensors[sensor].range +
    ' m'
  return (
    <main className="code8">
      <div className="bar8">
        <h1>
          <Terminal />
          프로그래밍 스튜디오
        </h1>
        <label className="pick8">
          <MapPin />
          <span>{world.name}</span>
          <ChevronDown />
          <select
            aria-label="주행 지도"
            value={index}
            onChange={(e) => {
              const active = Number(e.target.value)
              if (active > 0 && active < 3 && !access('extraWorld')) return
              save({ ...db, active })
            }}
          >
            {db.projects.map(({ world: w }, i) => (
              <option key={i} value={i}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <div className="run8">
          <select
            aria-label="실행 배속"
            value={rate}
            onChange={(e) => speed(Number(e.target.value))}
          >
            {[1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
          <button className="primary8" disabled={loading} onClick={run} title="Ctrl / ⌘ + Enter">
            {active ? <Pause /> : <Play />}
            {active ? '일시정지' : loading ? '준비 중' : status === 'paused' ? '계속 실행' : '실행'}
          </button>
          <button onClick={() => control.run(text, true)} disabled={active || loading}>
            <StepForward />한 단계
          </button>
          <button onClick={() => control.stop()} disabled={!live} aria-label="중지" title="중지">
            <Square />
          </button>
          <button onClick={control.reset} aria-label="초기화" title="초기화">
            <RotateCcw />
          </button>
        </div>
      </div>
      <div className="grid8">
        <section className="source8">
          <div className="row8 tabs8">
            <button aria-pressed={!visual} onClick={() => visual && change({ visual: false })}>
              <CodeXml />
              Python
            </button>
            <button aria-pressed={visual} onClick={() => !visual && change({ visual: true })}>
              <Blocks />
              블록
            </button>
            <div className="push8" />
            <button onClick={() => open('api')}>
              <BookOpen />
              API
            </button>
            <button aria-label="코드 불러오기" title="코드 불러오기" onClick={() => open('files')}>
              <FolderOpen />
            </button>
            <button aria-label="코드 저장" title="코드 저장" onClick={() => open('save')}>
              <Save />
            </button>
          </div>
          <div className="row8 file8">
            <FileCode2 />
            main.py
            <small>
              {saved ? (
                <>
                  <Check />
                  자동 저장
                </>
              ) : (
                '저장 실패 · 파일로 백업하세요'
              )}
            </small>
            <label className="pick8">
              예제
              <ChevronDown />
              <select
                aria-label="예제 불러오기"
                value=""
                onChange={(e) => replace(examples[Number(e.target.value)].source)}
              >
                <option value="" disabled>
                  예제 선택
                </option>
                {examples.map((e, i) => (
                  <option key={i} value={i}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {visual ? (
            <BlockEditor
              blocks={blocks}
              change={(blocks) => change({ blocks })}
              convert={() => replace(text)}
            />
          ) : (
            <Editor text={source} change={(source) => change({ source })} line={line} run={run} />
          )}
        </section>
        <section className="preview8">
          <div className="row8">
            <b title={name}>R-01{frame ? ' · ' + frame.count + '륜' : ''}</b>
            <span title={info}>
              {frame ? frame.width + ' × ' + frame.length + ' cm · 센서 ' + frame.yaw + '°' : info}
            </span>
            <button className="edit9" onClick={openBuilder}>
              <PenTool />
              로봇 설계
            </button>
            <button onClick={openBench}>
              <SlidersHorizontal />
              부품 설정
            </button>
          </div>
          <Preview world={world} design={design} history={history} friendly={friendly} />
        </section>
        <section className="console8">
          <div className="row8">
            <Terminal />
            <strong>콘솔</strong>
            <span className={'state8 ' + status}>{states[status]}</span>
            <code>
              {s.tick} STEP　{(s.tick / 10).toFixed(1)} s
            </code>
            <button aria-label="콘솔 지우기" title="콘솔 지우기" onClick={control.clear}>
              <Trash2 />
            </button>
          </div>
          <pre ref={output} className={status === 'error' ? 'error' : ''}>
            {log ||
              (loading
                ? 'Python을 불러오는 중입니다…'
                : status === 'idle'
                  ? '실행을 누르면 로버가 움직입니다.\n한 단계씩 센서값을 확인하거나 print()로 변수를 출력하세요.'
                  : '출력 대기 중…')}
          </pre>
        </section>
        <Graph
          history={history}
          range={sensors[sensor].range}
          exportCsv={() => {
            if (access('export')) download(csv(history), 'R-01.csv')
          }}
        />
      </div>
      {modal && (
        <Dialog
          title={
            modal === 'api' ? '로봇 제어 API' : modal === 'files' ? '코드 보관함' : '코드 저장'
          }
          close={() => open(null)}
        >
          <div className="dialog8">
            {modal === 'api' ? (
              <>
                <p>
                  실행하면 update()를 0.1초마다 호출합니다. 매 단계 마지막 주행 명령을 적용하며,
                  명령을 생략하면 제동합니다. 240초가 지나거나 배송에 성공하면 종료됩니다.
                </p>
                <p>
                  처음에는 장애물 회피 예제에서 거리 기준을 1.0에서 2.0으로 바꿔 보세요. 같은 속도로
                  달릴 때 언제 회전하기 시작하는지 전방 거리 그래프에서 확인하세요.
                </p>
                <p>
                  좌표 원점은 지도 왼쪽 위입니다. 상자와 깃발 중심에 차례로 1 m 이내로 접근하세요.
                  라이다는 {frame ? '설계한 센서 위치와 방향을 기준으로' : '차체 가장자리부터'} 최대{' '}
                  {sensors[sensor].range} m까지 측정합니다.
                </p>
                {api.map(([code, note]) => (
                  <div key={code}>
                    <code>robot.{code}</code>
                    <span>{note}</span>
                  </div>
                ))}
                <p>
                  코드를 수정하면 실행 상태가 초기화됩니다. Python과 블록 초안은 따로 유지되며
                  블록에서 Python으로 변환할 수 있습니다.
                </p>
              </>
            ) : modal === 'save' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  store()
                }}
              >
                <p>현재 프로그램을 이 브라우저에 Python 코드로 저장합니다.</p>
                <input
                  maxLength={48}
                  aria-label="코드 이름"
                  value={filename}
                  onChange={(e) => title(e.target.value)}
                />
                <button className="primary8" disabled={!filename.trim()}>
                  <Save />
                  저장
                </button>
              </form>
            ) : (
              <>
                <p>
                  {saved
                    ? '이 브라우저에 저장된 코드입니다.'
                    : '저장 공간이 부족하거나 차단되었습니다. 파일로 백업하세요.'}{' '}
                  직접 작성했거나 신뢰하는 코드만 실행하세요.
                </p>
                <div className="row8">
                  <label className="pick8">
                    <Upload />
                    .py 열기
                    <input
                      aria-label="Python 파일 선택"
                      type="file"
                      accept=".py"
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        if (!file) return
                        if (!/\.py$/i.test(file.name) || file.size > 131072) {
                          alert('128 KB 이하의 .py 파일을 선택하세요.')
                          return
                        }
                        try {
                          replace(await file.text())
                        } catch {
                          alert('파일을 읽지 못했습니다.')
                        }
                      }}
                    />
                  </label>
                  <button onClick={() => download(text, 'main.py')}>
                    <Download />
                    .py 다운로드
                  </button>
                </div>
                {!files.length && <p>저장 버튼으로 실험별 코드를 보관할 수 있어요.</p>}
                {files.map((f) => (
                  <div key={f.name}>
                    <button onClick={() => replace(f.source)}>
                      <FileCode2 />
                      {f.name}
                    </button>
                    <button
                      aria-label={f.name + ' 삭제'}
                      onClick={() => {
                        if (confirm('저장한 코드를 삭제할까요?'))
                          set({ ...draft, files: files.filter((v) => v !== f) })
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        </Dialog>
      )}
    </main>
  )
}
