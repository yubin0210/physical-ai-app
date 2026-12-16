import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Activity,
  ChevronRight,
  CircleHelp,
  FlaskConical,
  Flag,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { brush, drawBot, drawCoin, rng, sprite } from './art'
import { type Robot, parts } from './robot'
import {
  baseRewards,
  experiment,
  trainBatch,
  boards,
  BOTS,
  BATCHES,
  COLS,
  ROWS,
  rate,
  evaluate,
  countCoins,
  spawn,
  summarize,
  type Experiment,
  type Move,
  type Board,
} from './rl'
import { Dialog, padded } from './Panels'
import { beep } from './sound'

const tile = 32
const flag = [
  '  yy         ',
  '  bbrrrrrrrrr',
  '  bbrrrrrrrr ',
  '  bbrrwwwrr  ',
  '  bbrwwwwrr  ',
  '  bbrrrrrrrr ',
  '  bbrrrrrrrrr',
  '  bb         ',
  '  bb         ',
  '  bb         ',
  '  bb         ',
  'wwwwww       ',
  'bbbbbb       ',
]
function grid(c: CanvasRenderingContext2D, b: Board) {
  const { rect, dot } = brush(c)
  const r = rng(66)
  for (let i = 0; i < b.tiles.length; i++) {
    const x = tile * (i % COLS),
      y = tile * Math.floor(i / COLS)
    rect(x, y, 32, 32, '#477cb6')
    rect(x, y, 31, 30, '#7bc4e8')
    rect(
      x,
      y,
      31,
      28,
      i === b.origin
        ? '#82f7cf'
        : (i + (i % COLS) + Math.floor(i / COLS)) % 3
          ? '#bfebfa'
          : '#b9e8fe',
    )
    rect(x + 1, y, 29, 1, '#ddfbff')
    for (let j = 0; j < 4; j++) rect(x + r(24) + 1, y + r(22) + 2, 2 + r(4), 1, '#9fd6f0')
    if (b.tiles[i] === '#') {
      rect(x, y, 31, 31, '#222654')
      rect(x + 2, y + 2, 27, 26, '#445b97')
      rect(x + 4, y + 4, 23, 19, '#667fc3')
      rect(x + 3, y + 2, 24, 3, '#97b4ed')
      rect(x + 7, y + 9, 8, 3, '#7893d6')
      rect(x + 15, y + 12, 4, 2, '#7893d6')
      rect(x + 20, y + 16, 7, 7, '#5064a6')
      for (let k = 0; k < 5; k++) dot(x + 2 + r(21), y + 25, 2, '#384b81')
    }
    if (i === b.goal)
      sprite(c, flag, { y: '#ffbc21', b: '#304075', r: '#ff3959', w: '#fffbdb' }, x + 5, y + 3, 2)
  }
}
function Arena({
  robot,
  board,
  paths,
  index,
  preview,
}: {
  robot: Robot
  board: Board
  paths: Move[][]
  index: number
  preview: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    grid(c, board)
    const x = (p: number) => (p % COLS) * tile
    const y = (p: number) => Math.floor(p / COLS) * tile
    const first = paths[0][Math.min(index, paths[0].length - 1)]
    board.bits.forEach((bit, i) => {
      if (bit && !(first.mask & bit)) drawCoin(c, x(i) + 6, y(i) + 4, 1.6)
    })
    for (const [i, path] of paths.entries()) {
      const end = Math.min(index, path.length - 1)
      c.beginPath()
      for (const s of path.slice(0, end + 1)) c.lineTo(x(s.pos) + 16, y(s.pos) + 15)
      c.strokeStyle = i === 0 ? '#0056aa' : '#247cd64d'
      c.lineWidth = i === 0 ? 3 : 2
      c.setLineDash([4, 3])
      c.stroke()
    }
    const counts = new Map<number, number>()
    if (paths.length > 1)
      for (const path of paths) {
        const p = path[Math.min(index, path.length - 1)].pos
        counts.set(p, (counts.get(p) || 0) + 1)
      }
    for (const [i, path] of paths.entries()) {
      const s = path[Math.min(index, path.length - 1)]
      if (s.wall) {
        c.fillStyle = '#fe747580'
        c.fillRect(x(s.pos), y(s.pos), 31, 29)
      }
      if (i === 0) continue
      drawBot(c, x(s.pos) + 16, y(s.pos) + 25, 0.8, robot)
    }
    drawBot(c, x(first.pos) + 16, y(first.pos) + 28, 1, robot)
    if (preview) drawBot(c, x(board.origin) + 16, y(board.origin) + 28, 1, robot)
    counts.forEach((n, p) => {
      if (n === 1) return
      c.fillStyle = '#13294d'
      c.fillRect(x(p) + 17, y(p), 14, 11)
      c.fillStyle = '#fff'
      c.textAlign = 'center'
      c.font = 'bold 9px monospace'
      c.fillText(String(n), x(p) + 24, y(p) + 9)
    })
  }, [board, robot, paths, index, preview])
  return (
    <canvas
      ref={ref}
      width={COLS * tile}
      height={ROWS * tile}
      aria-label="훈련장. 점선은 로봇이 지나온 경로, 숫자는 같은 칸에 있는 로봇 수입니다."
    />
  )
}
const knobs = [
  ['goal', '깃발 도착', 0, 200, 10],
  ['coin', '코인 획득', 0, 100, 5],
  ['wall', '벽 충돌', -100, 0, 5],
  ['move', '한 번 이동', -10, 0, 1],
] as const
type Trial = ReturnType<typeof evaluate>
export function Lab({
  id,
  robot,
  session,
  store,
  win,
  done,
  visit,
  sound,
  reduced,
}: {
  id: number
  robot: Robot
  session: Experiment | undefined
  store: (v: Experiment) => void
  win: () => void
  done: boolean
  visit: (i: number) => void
  sound: boolean
  reduced: boolean
}) {
  const b = boards[id],
    sensor = robot.part === 1
  const e = session ?? experiment(baseRewards, sensor)
  const [rewards, setRewards] = useState(e.rewards)
  const [mode, setMode] = useState<'idle' | 'train' | 'test'>('idle')
  const [speed, accelerate] = useState(4)
  const [frame, render] = useState<{ paths: Move[][]; index: number } | null>(null)
  const [trial, result] = useState<Trial | null>(null)
  const [info, explain] = useState(false)
  const [hint, toggle] = useState(false)
  const [comparison, compare] = useState(false)
  const active = mode !== 'idle'
  const changed = knobs.some(([k]) => e.rewards[k] !== rewards[k]) || e.sensor !== sensor
  const complete = e.batch >= BATCHES
  const training = useRef<{ draft: Experiment; paths: Move[][]; index: number } | null>(null)
  const testing = useRef<{ test: Trial; index: number } | null>(null)
  const callbacks = useRef({ store, win, sound })
  useEffect(() => {
    callbacks.current = { store, win, sound }
  })
  function start() {
    if (mode === 'train') {
      setMode('idle')
      return
    }
    if (changed || complete || !training.current) {
      const reset = changed || complete

      const draft = reset ? experiment(rewards, sensor) : structuredClone(e)
      if (reset && e.batch) draft.previous = summarize(b, e)
      if (reset) callbacks.current.store(structuredClone(draft))
      training.current = { draft, paths: [], index: 0 }
      render(null)
    }
    toggle(false)
    result(null)
    setMode('train')
  }
  function test() {
    if (mode === 'test') {
      setMode('idle')
      render(null)
      return
    }
    testing.current = { test: evaluate(b, e, sensor), index: 0 }
    toggle(false)
    award(!done)
    result(null)
    setMode('test')
  }
  useLayoutEffect(() => {
    if (mode === 'idle') return
    const timer = setInterval(
      () => {
        if (mode === 'train') {
          const run = training.current!
          if (!run.paths.length) {
            run.paths = trainBatch(b, run.draft)
            run.index = 0
          }
          run.index += speed
          if (!reduced) render({ paths: run.paths, index: run.index })
          if (run.paths.every((p) => run.index >= p.length - 1)) {
            const current = structuredClone(run.draft)
            callbacks.current.store(current)
            run.paths = []
            if (current.batch === BATCHES) {
              clearInterval(timer)
              setMode('idle')
              render(null)
              training.current = null
              if (callbacks.current.sound) beep([523, 660, 784])
            }
          }
        } else {
          const run = testing.current!
          run.index++
          if (!reduced) render({ paths: [run.test.path], index: run.index })
          if (run.index >= run.test.path.length - 1 || reduced) {
            clearInterval(timer)
            setMode('idle')
            result(run.test)
            render({ paths: [run.test.path], index: run.test.steps })
            if (run.test.success) callbacks.current.win()
            if (callbacks.current.sound)
              beep(run.test.success ? [523, 659, 784, 1047] : [330, 247, 165])
          }
        }
      },
      mode === 'train' ? 40 : 145,
    )
    return () => clearInterval(timer)
  }, [b, mode, speed, reduced])
  const projection = robot.part === 2 && !frame && e.batch > 0 && !changed && !active
  const view = (active && reduced ? null : frame) ?? {
    paths: [projection ? evaluate(b, e).path : [spawn(b)]],
    index: projection ? 48 : 0,
  }
  const status =
    mode === 'train'
      ? '16대 훈련 중'
      : mode === 'test'
        ? '주행 시험 중'
        : changed && e.batch
          ? '설정 변경'
          : trial
            ? trial.success
              ? '시험 통과'
              : '다시 도전'
            : complete
              ? '훈련 완료'
              : e.batch || training.current
                ? '일시정지'
                : '훈련 대기'
  const score = rate(e)
  const [showReward, award] = useState(false)
  const prev = e.previous
  const now = trial && summarize(b, e)
  const hintText = [
    '깃발에 도착하면 이동 비용을 만회할 만큼 큰 보상을 주세요. 기본 보상으로도 통과할 수 있어요.',
    '코인 보상을 50점으로 설정해 훈련한 다음 시험해 보세요. 코인을 지나치는 지름길보다 높은 점수를 얻게 돼요.',
    '코인은 0점, 한 번 이동은 −1점으로 설정해 보세요. 가운데 바위의 바로 아래로 돌아가는 길을 찾을 수 있어요.',
  ][id]
  const intro = trial?.success
    ? '주행 시험 통과! ' + (showReward ? '+100 XP · ' : '') + b.course.lesson
    : trial
      ? !trial.last.finish
        ? '같은 상태를 반복하거나 이동 한도에 도달했어요. 보상을 조정하고 다시 훈련하세요.'
        : b.course.help
      : changed && e.batch
        ? '보상이나 장비가 달라졌어요. 새 훈련을 시작하면 이 코스의 이전 학습이 교체돼요.'
        : complete
          ? '훈련이 끝났어요. ‘주행 시험’을 눌러 탐색 없이도 미션을 해결하는지 확인하세요.'
          : b.course.help
  return (
    <main className="lab">
      <div className="heading">
        <div>
          <div className="title">
            <span>MISSION {padded(id + 7)}</span>
            <h1>{b.course.title}</h1>
          </div>
          <p>{b.course.task}</p>
        </div>
        <div className="course-picker">
          {boards.map((item, i) => (
            <button
              key={i}
              aria-label={item.course.title}
              aria-pressed={id === i}
              disabled={active}
              onClick={() => visit(i + 6)}
            >
              {padded(i + 7)}
            </button>
          ))}
        </div>
      </div>
      <div className="layout">
        <div className="left">
          <section className="panel arena">
            <Arena
              board={b}
              robot={robot}
              paths={view.paths}
              index={view.index}
              preview={projection}
            />
            <div className="lab-strip">
              <b>
                <i />
                {status}
              </b>
              {trial ? (
                <span>
                  {trial.steps}번 이동 · 코인 {countCoins(trial.last.mask)}개 · {trial.score}점
                </span>
              ) : (
                <span>
                  {robot.name} · {parts[robot.part].name}
                </span>
              )}
            </div>
          </section>
          <section className="panel report">
            <div className="report-top">
              <Activity size={19} />
              훈련 성공률 <strong>{e.batch ? score + '%' : '—'}</strong>
              <span>
                최근 {e.recent.length}회{prev ? ' · 이전 ' + prev.rate + '%' : ''}
              </span>
              <b>
                {e.batch * BOTS} / {BATCHES * BOTS}회
              </b>
            </div>
            <svg
              className="curve"
              viewBox="0 0 640 52"
              preserveAspectRatio="none"
              aria-label="훈련 성공률 변화"
            >
              {[1, 26, 51].map((y) => (
                <path key={y} d={'M0 ' + y + 'H640'} stroke="#414c65" strokeDasharray="4 5" />
              ))}
              <polyline
                points={e.curve
                  .map((v, i) => (i * 640) / (BATCHES - 1) + ',' + (51 - v * 0.5))
                  .join(' ')}
                stroke="var(--mint)"
                fill="none"
                strokeWidth="3"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </section>
        </div>
        <aside className="panel lab-settings">
          <div className="row">
            <h2>
              <SlidersHorizontal />
              보상 설정
            </h2>
            <button onClick={() => explain(true)} aria-label="강화학습 도움말" disabled={active}>
              <CircleHelp size={20} />
            </button>
          </div>
          {knobs.map(([k, name, min, max, step]) => (
            <label className="knob" key={k}>
              {name}
              <strong>
                {rewards[k] > 0 ? '+' : ''}
                {rewards[k]}
              </strong>
              <input
                aria-label={name}
                type="range"
                value={rewards[k]}
                min={min}
                max={max}
                step={step}
                disabled={active}
                onChange={(ev) => {
                  setRewards({ ...rewards, [k]: +ev.target.value })
                  result(null)
                  render(null)
                }}
              />
            </label>
          ))}
          <div className="speed">
            훈련 속도
            {[1, 4, 16].map((n) => (
              <button key={n} aria-pressed={speed === n} onClick={() => accelerate(n)}>
                {n}×
              </button>
            ))}
            <button
              aria-label="기본 보상"
              title="기본 보상"
              disabled={active}
              onClick={() => {
                setRewards(baseRewards)
                result(null)
                render(null)
              }}
            >
              <RotateCcw size={18} />
            </button>
          </div>
          <div className="lab-actions">
            <button className="primary" disabled={mode === 'test'} onClick={start}>
              {mode === 'train' ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
              {mode === 'train'
                ? '일시정지'
                : (changed && e.batch) || complete
                  ? '새로 훈련'
                  : e.batch || training.current
                    ? '훈련 재개'
                    : '훈련 시작'}
            </button>
            <button
              className="secondary"
              disabled={!e.batch || changed || mode === 'train'}
              onClick={test}
            >
              <Flag size={17} />
              {mode === 'test' ? '시험 중지' : '주행 시험'}
            </button>
          </div>
        </aside>
      </div>
      <section className="panel insight">
        <FlaskConical />
        <p aria-live="polite">{hint ? hintText : intro}</p>
        {trial && prev && (
          <button className="secondary" onClick={() => compare(true)}>
            비교
          </button>
        )}
        {trial?.success ? (
          <button className="secondary" onClick={() => visit(id === 2 ? -1 : id + 7)}>
            {id === 2 ? '월드맵' : '다음 미션'}
            <ChevronRight size={17} />
          </button>
        ) : (
          <button className="hint" onClick={() => toggle(!hint)}>
            <Lightbulb size={16} />
            {hint ? '닫기' : '힌트'}
          </button>
        )}
      </section>
      {comparison && prev && now && (
        <Dialog title="훈련 전후 비교" close={() => compare(false)}>
          <p>같은 코스에서 이전 모델과 현재 모델이 탐색 없이 고른 경로를 비교해요.</p>
          <table>
            <thead>
              <tr>
                <th>항목</th>
                <th>이전 모델</th>
                <th>현재 모델</th>
              </tr>
            </thead>
            <tbody>
              {knobs.map(([k, label]) => (
                <tr key={k}>
                  <td>{label}</td>
                  <td>{prev.rewards[k]}점</td>
                  <td>{now.rewards[k]}점</td>
                </tr>
              ))}
              <tr>
                <td>거리 센서</td>
                {[prev, now].map((a, i) => (
                  <td key={i}>{a.sensor ? '사용' : '미사용'}</td>
                ))}
              </tr>
              <tr>
                <td>훈련 성공률</td>
                <td>{prev.rate}%</td>
                <td>{now.rate}%</td>
              </tr>
              <tr>
                <td>코인 수</td>
                <td>{prev.coins}개</td>
                <td>{now.coins}개</td>
              </tr>
              <tr>
                <td>이동 횟수</td>
                <td>{prev.steps}번</td>
                <td>{now.steps}번</td>
              </tr>
              <tr>
                <td>주행 시험</td>
                {[prev, now].map((a, i) => (
                  <td key={i} className={a.success ? 'mint' : ''}>
                    {a.success ? '통과' : a.finished ? '조건 미달' : '도착 실패'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p>{b.course.lesson}</p>
        </Dialog>
      )}
      {info && (
        <Dialog title="강화학습 실험실" close={() => explain(false)}>
          <h3>1. 보상을 정해요</h3>
          <p>
            이동할 때마다 기본 이동 점수를 받고, 깃발이나 코인에 닿거나 벽에 부딪히면 해당 점수도
            더해요. 한 번 얻은 코인은 다음 시도에서 다시 생겨요.
          </p>
          <h3>2. 시행착오를 관찰해요</h3>
          <p>
            16대가 위치와 모은 코인이 같은 상황에서 방향별로 기대할 수 있는 점수를 함께 배워요(Q
            학습). 48번 이동하거나 깃발에 닿으면 한 시도가 끝나요. 로봇 위 숫자는 겹쳐 있는
            대수예요.
          </p>
          <h3>3. 주행 시험으로 검증해요</h3>
          <p>
            훈련 성공률은 최근 최대 50회 중 목표를 달성한 비율이에요. 시험에서는 무작위 탐색을 끄고
            가장 높은 점수의 방향만 따라가요. 같은 상태가 반복되면 시험을 중단해요.
          </p>
        </Dialog>
      )}
    </main>
  )
}
