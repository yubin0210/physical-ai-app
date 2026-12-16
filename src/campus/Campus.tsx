import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Download,
  Flag,
  FlaskConical,
  Gamepad2,
  GraduationCap,
  MapPinned,
  Package,
  Pause,
  PencilRuler,
  Play,
  Radar,
  RotateCcw,
  Route,
  Upload,
  X,
  Boxes,
  ArrowUpRight,
  Trophy,
  Bot,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react'
import { Dialog, padded } from '../Panels'
import { beep } from '../sound'
import { wheels, motors, sensors, type Build } from '../drive/physics'
import {
  keys,
  worlds,
  createProject,
  plan,
  simulate,
  limit,
  append,
  scan,
  range,
  type Design,
  type World,
  type Run,
  type Project,
  type Mode,
} from '../platform/delivery'
import {
  removeProject,
  parseProject,
  type Collection,
  validateWorld,
  download,
} from '../platform/project'
import { Island } from './Island'
import script from '../../research/delivery.py?raw'
import './campus.css'

import { withRuns } from '../workspace/experiment'
import type { RequestAccess } from '../platform/access'
type Props = {
  access: RequestAccess
  friendly: boolean
  db: Collection
  setDb: (db: Collection) => void
  initialTab: number
  rememberTab: (tab: number) => void
  medals: number[]
  earn: (id: number) => void
  design: Design
  settings: boolean
  sound: boolean
  reduced: boolean
  studio: () => void
}
const methods: Record<Mode, string> = {
  manual: '직접 조종',
  map: '전체 지도',
  sensor: '센서 탐색',
  python: 'Python',
}
const tabs = [
  { label: '배우기', Icon: GraduationCap },
  { label: '플레이', Icon: Gamepad2 },
  { label: '연구실', Icon: FlaskConical },
]
const arrows = [ArrowUp, ArrowRight, ArrowDown, ArrowLeft]
const tools = ['장애물', '출발점', '상자', '깃발']
const parts = (r: Build) =>
  [wheels[r.wheel].name, motors[r.motor].name, sensors[r.sensor].name].join(' · ')
const summary = (run: Run) =>
  run.actions.length - run.collisions + '칸 · 회전 ' + run.turns + '회 · 비용 ' + run.cost
function lessons(p: Project) {
  const { robot: r, world: w } = p
  const visible = scan(w, w.start, range(r))
  const blocked = visible.filter((i) => w.blocks.includes(i)).length
  const plans = [plan(p, 'sensor').run, plan(p, 'map').run]
  const diff = plans[0].actions.length - plans[1].actions.length
  const turns = plans[1].turns
  return [
    {
      title: '센서로 주변 읽기',
      body:
        '로봇은 상하좌우로 ' +
        range(r) +
        '칸까지 봐요. 장애물을 만나면 그 뒤는 볼 수 없어요. 출발점에서 장애물은 몇 개 보일까요?',
      opts: ['0개', '1개', '2개', '3개', '4개'],
      correct: blocked,
      answer:
        '파란색은 지나갈 수 있는 칸, 빨간색은 센서가 발견한 장애물이에요. 총 ' +
        visible.length +
        '칸을 관측했어요.',
    },
    {
      title: '보이지 않는 길',
      body: '전체 지도를 알고 출발하면 센서만으로 탐색할 때보다 이동 횟수가 어떻게 달라질까요?',
      opts: ['줄어든다', '같다', '늘어난다'],
      correct: diff === 0 ? 1 : 0,
      answer:
        '센서로는 ' +
        plans[0].actions.length +
        '칸, 전체 지도로는 ' +
        plans[1].actions.length +
        '칸을 이동해요. 처음부터 벽을 알면 막다른 길을 피할 수 있어요.',
    },
    {
      title: '회전도 비용이에요',
      body:
        '전체 지도 경로에서 90도 회전은 ' +
        turns +
        '회예요. 회전당 비용이 ' +
        [3, 5, 2][r.motor] +
        '점일 때 총 회전 비용은 얼마일까요?',
      opts: (turns === 0 ? [0, 1, 2, 3] : [turns, turns * 2, turns * 3, turns * 5]).map(
        (n) => n + '점',
      ),
      correct: turns === 0 ? 0 : [2, 3, 1][r.motor],
      answer:
        '총 주행 비용 ' +
        plans[1].cost +
        '점에는 회전 비용 ' +
        turns * [3, 5, 2][r.motor] +
        '점이 포함돼요. 거리가 같아도 회전이 적으면 비용을 아낄 수 있어요.',
    },
  ]
}
export function Campus({
  access,
  friendly,
  db,
  setDb,
  initialTab,
  rememberTab,
  medals,
  earn,
  design,
  settings,
  sound,
  reduced,
  studio,
}: Props) {
  const { projects, active } = db
  const p = projects[active],
    r = p.robot,
    w = p.world
  const tab = initialTab,
    setTab = rememberTab
  const [modal, open] = useState<'files' | 'result' | 'hardware' | 'guide' | null>(null)
  const [error, warn] = useState('')
  const [draft, edit] = useState<World | null>(null)
  const [tool, setTool] = useState(0)
  const [algo, select] = useState<'sensor' | 'map'>('sensor')
  const [showScan, show] = useState(false)
  const [trail, trace] = useState(true)
  const [record, setRecord] = useState<Run | null>(null)
  const [commands, setCommands] = useState('')
  const [paused, pause] = useState(false)
  const [pace, speed] = useState(1)
  const [quiz, question] = useState(0)
  const [answer, guess] = useState<number | null>(null)
  const [earned, award] = useState(false)
  const [last, setLast] = useState<Run | null>(null)
  const [replay, setReplay] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const lessonId = active * 3 + quiz
  const q = useMemo(() => lessons(p)[quiz], [p, quiz])
  const current = useMemo(() => (draft ? createProject(draft, r) : p), [draft, r, p])
  const { path, run } = useMemo(
    () => simulate(current, commands, record?.mode ?? 'manual'),
    [current, commands, record],
  )
  const state = path.at(-1)!
  const preview = useMemo(() => plan(p, tab === 0 ? 'map' : algo), [p, tab, algo])
  const running = !!record
  const frozen = paused || settings || !!modal
  const period = Math.round((((420 / pace) * 85) / r.power) * [1, 0.83, 1.15][r.motor])
  const viewScan = showScan || (tab === 0 && quiz === 0 && answer !== null)
  const planned = (tab === 0 && quiz === 2) || (tab === 1 && trail && algo === 'map' && !commands)
  const visiblePath = draft ? [] : planned ? preview.path : trail ? path : []
  function reset() {
    setRecord(null)
    setCommands('')
    pause(false)
    warn('')
    open(null)
    award(false)
    setLast(null)
    setReplay(false)
  }
  function switchTo(i: number) {
    if (i > 0 && i < 3 && !access('extraWorld')) return
    reset()
    edit(null)
    guess(null)
    question(0)
    setDb({ ...db, active: i })
  }
  function insert(next: Project) {
    if (projects.length >= 24) {
      warn('프로젝트 보관함이 가득 찼어요. 복사본을 정리한 후 다시 시도하세요.')
      return
    }
    reset()
    edit(null)
    guess(null)
    question(0)
    setDb({ ...db, projects: [...projects, next], active: projects.length })
  }
  function saveRun(result: Run) {
    const saved = append(p, result)
    setDb({ ...db, projects: projects.map((v, i) => (i === active ? saved : v)) })
  }
  function finish(result: Run, isReplay: boolean) {
    setLast(result)
    if (!isReplay) {
      saveRun(result)
      if (
        result.delivered &&
        result.mode === 'manual' &&
        active < worlds.length &&
        !medals.includes(active)
      ) {
        award(true)
        earn(active)
      }
    }
    setRecord(null)
    open('result')
    if (sound) beep(result.delivered ? [523, 659, 784, 1046] : [330, 220])
  }
  function move(d: number) {
    if (frozen || running || draft || tab !== 1 || state.delivered || commands.length >= limit)
      return
    const actions = commands + keys[d]
    const next = simulate(p, actions, 'manual')
    setCommands(actions)
    if (next.run.delivered || actions.length === limit) finish(next.run, false)
    else if (sound && next.run.collisions > run.collisions) beep([180], 0.05)
    else if (sound && next.path.at(-1)!.cargo && !state.cargo) beep([660, 880])
  }
  function play(next: Run, isReplay = false) {
    reset()
    setTab(1)
    setRecord(next)
    setReplay(isReplay)
    if (window.innerWidth <= 880) document.querySelector('.archipelago')?.scrollIntoView()
    if (next.mode === 'sensor' || next.mode === 'map') select(next.mode)
    if (sound) beep([500, 720], 0.05)
  }
  useEffect(() => {
    if (!record || frozen) return
    const timer = setTimeout(() => {
      if (commands.length === record.actions.length) finish(record, replay)
      else setCommands(record.actions.slice(0, commands.length + 1))
    }, period)
    return () => clearTimeout(timer)
  }, [commands, record, frozen, period])
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || modal || settings) return
      if (e.key === 'Escape' && record) pause(true)
      if (tab !== 1 || draft || running) return
      const i = [
        'ArrowUp',
        'ArrowRight',
        'ArrowDown',
        'ArrowLeft',
        'KeyW',
        'KeyD',
        'KeyS',
        'KeyA',
      ].indexOf(e.code)
      if (i >= 0) {
        e.preventDefault()
        move(i % 4)
      }
    }
    const stop = () => {
      if (running) pause(true)
    }
    window.addEventListener('keydown', keyboard)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', keyboard)
      window.removeEventListener('blur', stop)
    }
  })
  function pick(cell: number) {
    if (!draft) return
    warn('')
    const names = ['start', 'parcel', 'dock'] as const
    if (names.some((n) => draft[n] === cell)) {
      warn('이미 사용 중인 위치예요. 빈 칸을 선택하세요.')
      return
    }
    const blocks = draft.blocks.filter((n) => n !== cell)
    if (tool === 0) {
      if (blocks.length === draft.blocks.length) blocks.push(cell)
      edit({ ...draft, blocks })
    } else edit({ ...draft, blocks, [names[tool - 1]]: cell })
  }
  async function importProject(f: File) {
    try {
      if (f.size > 65536) throw Error('64 KB 이하의 프로젝트만 불러올 수 있어요.')
      const next = parseProject(await f.text())
      insert(next)
    } catch (err) {
      warn((err as Error).message)
    }
  }
  const selected = last ?? run
  const changed = Object.keys(design).some(
    (k) => design[k as keyof Design] !== r[k as keyof Design],
  )
  const best = p.runs.filter((v) => v.delivered).sort((a, b) => a.cost - b.cost)[0]
  const notice = error
  return (
    <main className="studio campus">
      <div className="archipelago">
        <Island
          friendly={friendly}
          project={current}
          state={state}
          reduced={reduced}
          duration={commands ? (running ? period * 0.88 : 170) : 0}
          path={visiblePath}
          sensors={viewScan && !draft}
          editing={!!draft}
          pick={pick}
        />
        <div className="island-top">
          <button
            className="project-name"
            disabled={running || !!draft}
            onClick={() => open('files')}
          >
            <MapPinned />
            <strong>{w.name}</strong>
            <ChevronDown />
          </button>
          <div>
            {[-1, 1].map((n) => (
              <button
                disabled={running || !!draft}
                key={n}
                aria-label={n > 0 ? '다음 캠퍼스' : '이전 캠퍼스'}
                onClick={() => switchTo((active + n + projects.length) % projects.length)}
              >
                {n > 0 ? <ChevronRight /> : <ChevronLeft />}
              </button>
            ))}
          </div>
          {best && (
            <span>
              <Trophy />
              최저 {best.cost}점
            </span>
          )}
        </div>
        <div className="island-tools">
          {!draft ? (
            <>
              <button
                aria-pressed={viewScan}
                disabled={tab === 0 && quiz === 0 && answer !== null}
                onClick={() => show(!showScan)}
              >
                <Radar />
                센서
              </button>
              <button aria-pressed={trail} onClick={() => trace(!trail)}>
                <Route />
                경로
              </button>
              <button
                disabled={running}
                onClick={() => {
                  if (!access('editor')) return
                  reset()
                  edit({ ...w, name: w.name.slice(0, 24) + ' 복사본' })
                  setTool(0)
                }}
              >
                <PencilRuler />맵 편집
              </button>
            </>
          ) : (
            <span>지도에서 {tools[tool]} 위치를 눌러 보세요</span>
          )}
        </div>
      </div>
      <section className="field-book">
        {draft ? (
          <>
            <div className="book-heading">
              <h2>
                <PencilRuler />맵 편집
              </h2>
              <button
                aria-label="편집 취소"
                onClick={() => {
                  warn('')
                  edit(null)
                }}
              >
                <X />
              </button>
            </div>
            <label>
              프로젝트 이름
              <input
                value={draft.name}
                maxLength={32}
                onChange={(e) => edit({ ...draft, name: e.target.value })}
              />
            </label>
            <div className="paint-tools">
              {tools.map((t, i) => (
                <button key={t} aria-pressed={tool === i} onClick={() => setTool(i)}>
                  {t}
                </button>
              ))}
            </div>
            <p>
              장애물을 한 번 더 누르면 지워져요. 출발점과 상자, 깃발은 원하는 칸을 눌러 옮기세요.
            </p>
            <button className="paper-btn" onClick={() => edit({ ...draft, blocks: [] })}>
              장애물 모두 지우기
            </button>
            <button
              className="launch"
              disabled={!draft.name.trim()}
              onClick={() => {
                try {
                  validateWorld(draft)
                  insert(createProject({ ...draft, name: draft.name.trim() }, r))
                } catch (e) {
                  warn((e as Error).message)
                }
              }}
            >
              새 프로젝트로 저장
            </button>
          </>
        ) : (
          <>
            <div className="study-tabs">
              {tabs.map(({ Icon, label }, index) => (
                <button
                  key={label}
                  disabled={running}
                  aria-pressed={tab === index}
                  onClick={() => {
                    if (index !== tab) {
                      reset()
                      setTab(index)
                    }
                  }}
                >
                  <Icon />
                  {label}
                </button>
              ))}
            </div>
            {tab === 1 ? (
              <>
                <div className="book-heading">
                  <div>
                    <small>
                      {active < 3 ? 'DELIVERY  /  ' + padded(active + 1) : 'MY PROJECT'}
                    </small>
                    <h1>{replay ? '주행 리플레이' : '캠퍼스 배송 미션'}</h1>
                  </div>
                  <button
                    className="bot-badge"
                    disabled={running}
                    onClick={() => open('hardware')}
                    aria-label="로봇 설계"
                  >
                    <img src="/bot.svg" alt="" />
                    <SlidersHorizontal />
                  </button>
                </div>
                <div className="order-line">
                  <span className={state.cargo ? 'checked' : ''}>
                    {state.cargo ? <Check /> : <Package />}상자 픽업
                  </span>
                  <i />
                  <span className={state.delivered ? 'checked' : ''}>
                    <Flag />
                    깃발로 배송
                  </span>
                </div>
                <div className="meters5">
                  {[
                    ['이동', commands.length - run.collisions, '칸'],
                    ['회전', run.turns, '회'],
                    ['충돌', run.collisions, '회'],
                    ['비용', run.cost, '점'],
                  ].map(([k, v, u]) => (
                    <span key={k}>
                      {k}
                      <b>
                        {v}
                        <small>{u}</small>
                      </b>
                    </span>
                  ))}
                </div>
                <div className="control-zone">
                  <div className="control-title">
                    <b>
                      {running
                        ? paused
                          ? '일시정지'
                          : methods[record.mode] + ' 주행 중'
                        : '직접 조종'}
                      {!running && active < 3 && (
                        <small className="xp-hint">
                          {medals.includes(active) ? '완료' : ' +100 XP'}
                        </small>
                      )}
                    </b>
                    <button aria-label="처음부터" onClick={reset}>
                      <RotateCcw />
                    </button>
                  </div>
                  {running ? (
                    <div className="trajectory">
                      <progress max={record.actions.length || 1} value={commands.length} />
                      <p>
                        {commands.length} / {record.actions.length} 명령 ·{' '}
                        {state.cargo ? '깃발로 이동 중' : '상자로 이동 중'}
                      </p>
                    </div>
                  ) : (
                    <div className="directions">
                      {arrows.map((Icon, d) => (
                        <button
                          key={d}
                          onClick={() => move(d)}
                          aria-label={['위로', '오른쪽으로', '아래로', '왼쪽으로'][d]}
                        >
                          <Icon />
                        </button>
                      ))}
                      <small>방향키 또는 WASD</small>
                    </div>
                  )}
                </div>
                <div className="auto-row">
                  <b>자율 주행</b>
                  <button onClick={() => speed(pace === 1 ? 2 : pace === 2 ? 4 : 1)}>
                    {pace}× 속도
                  </button>
                </div>
                <div className="path-select">
                  {(['sensor', 'map'] as const).map((m, i) => (
                    <button
                      key={m}
                      disabled={running}
                      aria-pressed={algo === m}
                      onClick={() => select(m)}
                    >
                      {i ? <MapPinned /> : <Radar />}
                      {methods[m]}
                    </button>
                  ))}
                </div>
                <p>
                  {replay
                    ? '저장된 방향 명령을 순서대로 재생해요.'
                    : algo === 'sensor'
                      ? r.name +
                        '가 상하좌우 ' +
                        range(r) +
                        '칸을 살피고, 새 장애물을 발견하면 돌아가요.'
                      : '지도의 모든 장애물을 보고 이동 횟수가 가장 적은 경로를 찾아요.'}
                </p>
                <button
                  className="launch"
                  onClick={() => (running ? pause(!paused) : play(preview.run))}
                >
                  {running && !paused ? <Pause /> : <Play fill="currentColor" />}
                  {running ? (paused ? '계속 주행' : '일시정지') : '자동 배송 시작'}
                </button>
              </>
            ) : tab === 0 ? (
              <>
                <div className="book-heading">
                  <div>
                    <small>LESSON / {padded(quiz + 1)}</small>
                    <h1>{q.title}</h1>
                  </div>
                  <b>{[0, 1, 2].filter((i) => db.learned.includes(active * 3 + i)).length} / 3</b>
                </div>
                <p>{q.body}</p>
                <div className="quiz-opts">
                  {q.opts.map((v, i) => (
                    <button
                      key={i}
                      aria-pressed={answer === i}
                      onClick={() => {
                        guess(i)
                        if (i === q.correct) {
                          if (sound) beep([530, 710])
                          if (!db.learned.includes(lessonId))
                            setDb({ ...db, learned: [...db.learned, lessonId] })
                        }
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <p className="explain">
                  {answer === null
                    ? '먼저 결과를 예측한 뒤 답을 골라 보세요.'
                    : answer === q.correct
                      ? '정답이에요! ' + q.answer
                      : '한 번 더 생각해 봐요. ' + q.answer}
                </p>
                <div className="quiz-nav">
                  <button
                    disabled={!quiz}
                    onClick={() => {
                      question(quiz - 1)
                      guess(null)
                    }}
                  >
                    이전
                  </button>
                  <button
                    className="launch"
                    disabled={answer !== q.correct}
                    onClick={() => {
                      if (quiz < 2) {
                        question(quiz + 1)
                        guess(null)
                      } else setTab(1)
                    }}
                  >
                    {quiz < 2 ? '다음 문제' : '배송 도전'}
                    <ArrowRight />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="book-heading">
                  <div>
                    <small>RESEARCH / {p.runs.length} RUNS</small>
                    <h1>경로 비교 실험</h1>
                  </div>
                  <button
                    aria-label="연구 가이드"
                    onClick={() => access('python') && open('guide')}
                  >
                    <FlaskConical />
                  </button>
                </div>
                <p>
                  같은 설계로 이동과 회전 비용을 비교하세요. 기록을 누르면 해당 경로를 재생해요.
                </p>
                <button
                  className="paper-btn"
                  onClick={() => {
                    const next = withRuns(p)
                    setDb({ ...db, projects: projects.map((v, i) => (i === active ? next : v)) })
                  }}
                >
                  <Boxes />두 방식 동시 실험
                </button>
                <div className="ledger">
                  {p.runs.length ? (
                    p.runs.map((v, i) => (
                      <button key={i} onClick={() => play(v, true)}>
                        <div>
                          <b>
                            {methods[v.mode]}
                            {v === best ? ' · 최저 비용' : ''}
                          </b>
                          <small>
                            {summary(v)}
                            {!v.delivered ? ' · 미완료' : ''}
                          </small>
                        </div>
                        <Play />
                      </button>
                    ))
                  ) : (
                    <p>실험하면 이동 횟수와 비용이 여기에 남아요.</p>
                  )}
                </div>
                <div className="exchange">
                  <button onClick={() => download(p)}>
                    <Download />
                    내보내기
                  </button>
                  <button onClick={() => access('python') && file.current?.click()}>
                    <Upload />
                    불러오기
                  </button>
                </div>
                <input
                  type="file"
                  hidden
                  ref={file}
                  accept=".json,application/json"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void importProject(f)
                    e.target.value = ''
                  }}
                />
                <button className="guide-link" onClick={() => access('python') && open('guide')}>
                  Python으로 최적 경로 찾기 <ArrowUpRight />
                </button>
              </>
            )}
          </>
        )}
        {notice && (
          <p className="problem" role="alert">
            {notice}
          </p>
        )}
      </section>
      {modal === 'guide' && (
        <Dialog title="Python 경로 실험" close={() => open(null)}>
          <p>
            이동 비용은 바퀴, 센서, 출력에 따라 달라져요. 방향을 90도 바꿀 때마다 모터에 따라
            2~5점이 더해져요. 점수가 낮을수록 효율적인 주행이에요.
          </p>
          <p>① 프로젝트를 내보내고 아래 Python 파일을 같은 폴더에 저장하세요.</p>
          <button
            className="secondary"
            onClick={() => {
              const link = document.createElement('a')
              link.href = URL.createObjectURL(new Blob([script], { type: 'text/plain' }))
              link.download = 'delivery.py'
              link.click()
              setTimeout(() => URL.revokeObjectURL(link.href), 2000)
            }}
          >
            <Download />
            delivery.py
          </button>
          <p>
            ② Python 3.10 이상에서 다음 명령을 실행하세요. 다익스트라 알고리즘이 위치, 진행 방향,
            상자 보유 여부를 함께 고려해요.
          </p>
          <code>python3 delivery.py delivery.json -o best.json</code>
          <p>③ 연구실의 불러오기에서 best.json을 선택한 뒤 Python 주행을 재생하세요.</p>
        </Dialog>
      )}
      {modal === 'hardware' && (
        <Dialog title="프로젝트 로봇" close={() => open(null)}>
          <p>
            <b>{r.name}</b> · {parts(r)} · 출력 {r.power}%
          </p>
          <p>
            3D 스튜디오의 부품과 내 로봇의 이름, 도색을 함께 가져올 수 있어요. 기존 실험은 원래
            설계로 남겨 둬요.
          </p>
          <p>
            현재 설계 · {design.name} · {parts(design)} · 출력 {design.power}%
          </p>
          <div className="dialog-actions">
            <button className="secondary" onClick={studio}>
              조립하러 가기
            </button>
            <button
              className="primary"
              disabled={!changed || projects.length >= 24}
              onClick={() => {
                insert(
                  createProject(
                    { ...w, name: w.name.slice(0, 21) + ' · ' + design.name.slice(0, 8) },
                    design,
                  ),
                )
              }}
            >
              {changed ? '새 설계로 복사' : '적용된 설계'}
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'files' && (
        <Dialog title="내 프로젝트" close={() => open(null)}>
          <p>기본 배송 미션 3개와 직접 만들거나 가져온 지도를 이 브라우저에 보관해요.</p>
          {projects.map((v, i) => (
            <div key={i} className="file-row">
              <button onClick={() => switchTo(i)}>
                {i === active ? <Check /> : <Bot />}
                <span>
                  {v.world.name}
                  <small>
                    {v.robot.name} · 기록 {v.runs.length}개
                  </small>
                </span>
              </button>
              {i >= 3 && (
                <button
                  aria-label={v.world.name + ' 삭제'}
                  onClick={() => {
                    if (confirm('이 프로젝트와 주행 기록을 삭제할까요?')) {
                      setDb(removeProject(db, i))
                      reset()
                      guess(null)
                    }
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          ))}
        </Dialog>
      )}
      {modal === 'result' && (
        <Dialog title={state.delivered ? '배송 성공!' : '주행 종료'} close={reset}>
          <div className="drive-result">
            <strong>
              {methods[selected.mode]}
              {replay ? ' · 재생' : earned ? ' · +100 XP' : ''}
            </strong>
            <b>{run.cost}점</b>
          </div>
          <p>
            {commands.length - run.collisions}칸 이동 · {run.turns}회 회전 · {run.collisions}회 충돌
          </p>
          <p>
            {state.delivered
              ? '전체 지도를 알면 최소 ' +
                plan(p, 'map').run.actions.length +
                '칸으로 배송할 수 있어요. 연구실에서 이동 횟수와 회전 비용을 비교해 보세요.'
              : '명령이 끝났어요. 지도와 센서를 확인하고 다시 도전하세요.'}
          </p>
          <div className="dialog-actions">
            <button
              className="secondary"
              onClick={() => {
                reset()
                setTab(2)
              }}
            >
              기록 비교
            </button>
            <button className="primary" onClick={() => switchTo((active + 1) % projects.length)}>
              다음 캠퍼스
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
