import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  FlaskConical,
  BrainCircuit,
  Check,
  ChevronDown,
  CodeXml,
  Download,
  FolderOpen,
  Gamepad2,
  MapPin,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Square,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import { Dialog } from '../Panels'
import { Editor } from '../program/Editor'
import { examples } from '../program/programs'
import { type Sample, start } from '../program/motion'
import { type RequestAccess, type Tier, allowed } from '../platform/access'
import { type Collection } from '../platform/project'
import {
  arena,
  labels,
  sameWorld,
  teacher,
  maxMoves,
  type Robot,
  type Setup,
  type Trial,
} from './arena'
import { defaults, evaluate, rewardCode, type Config } from './learn'
import { training, pythonTrial, type Snapshot } from './run'
import { download, parseModel, readModels, storeModels, type Model } from './store'
import { Validation } from './HoldoutPanel'
import { Chart, Stage } from './Viewer'
import './training.css'
import { PolicyLab } from '../policy/PolicyLab'
import { Study } from './StudyPanel'
import type { Report } from './study'

type Props = {
  robot: Robot
  db: Collection
  save: (db: Collection) => void
  tier: Tier
  access: RequestAccess
  friendly: boolean
  paused: boolean
  builder: () => void
  coding: () => void
}
type Panel = 'validation' | 'guide' | 'models' | 'reward' | 'python' | 'settings' | 'save'
const titles = {
  validation: '새 지도 일괄 평가',
  guide: '첫 훈련 가이드',
  models: '모델 보관함',
  reward: 'Python 보상 함수',
  python: 'Python 제어 비교',
  settings: '학습 설정',
  save: '모델 버전 저장',
}
const inputs = { position: '위치', goal: '목표 방향', lidar: '라이다', heading: '방위각' }
const methods = { q: '강화학습', clone: '모방학습' }
const autoCode = examples.find((e) => e.name === '자율 배송')!.source
const lastKey = 'robolab.training.v1'
function loadLast() {
  try {
    return parseModel(localStorage.getItem(lastKey) ?? '')
  } catch {
    return undefined
  }
}
function draft() {
  try {
    const code = JSON.parse(localStorage.getItem('robolab.code.v1') || '{}').source
    return typeof code === 'string' ? code : ''
  } catch {
    return ''
  }
}
function outcome(t: Trial) {
  return t.success ? '배송 성공' : t.collision ? '충돌' : t.pickup ? '수령 후 미완료' : '미완료'
}
type Job = { stop: () => void; pause: (value: boolean) => void }
type Replay = { cardinal?: boolean; frames: Sample[]; label: string; setup: Setup }
function model(s: Snapshot, name: string): Model {
  return { ...s, name, format: 'robolab.policy.v1' }
}
function trainingConfig(c: Config) {
  // Study models use a fixed scanner and a separate encoding. Regular studio
  // training always starts with its original input controls.
  const { navigation, ...regular } = c
  return navigation ? regular : c
}
function label(s: Snapshot) {
  const online = s.config.navigation?.online
  if (online)
    return (online.rehearsal ? '복습 병행' : '새 경로 학습') + ' · ' + online.rounds + '회'
  if (s.config.navigation)
    return (
      s.config.navigation.maps.length +
      '개 지도' +
      (s.config.navigation.memory ? ' · 기억 탐색' : ' · MLP')
    )
  return methods[s.config.method] + ' · ' + s.history.at(-1)!.n + '회'
}
function match(a: Robot, b: Robot) {
  const geom = (v: Robot) => [v.wheel, v.motor, v.sensor, v.power, JSON.stringify(v.frame)].join()
  return geom(a) === geom(b)
}
function compareResult(frames: Sample[]) {
  const end = frames.at(-1)!
  return {
    success: end.delivered,
    collision: end.hit,
    seconds: end.tick / 10,
    pickup: end.cargo,
    moves: [],
    cells: [],
  }
}
export function Training({
  robot,
  db,
  save,
  tier,
  access,
  friendly,
  paused,
  builder,
  coding,
}: Props) {
  const index = db.active > 0 && db.active < 3 && !allowed(tier, 'extraWorld') ? 0 : db.active
  const world = db.projects[index].world
  const signature = JSON.stringify(robot)
  const setup = useMemo(() => ({ world, robot }), [signature, world])
  const env = useMemo(() => arena(setup), [setup])
  const [current, setCurrent] = useState<Model | undefined>(loadLast)
  const [config, setConfig] = useState<Config>(() => trainingConfig(current?.config ?? defaults))
  const [policyLab, launch] = useState(false)
  const [study, openStudy] = useState(false)
  const [report, setReport] = useState<Report>()
  const [bank, setBank] = useState(readModels)
  const [mode, tab] = useState<'train' | 'test'>('train')
  const [modal, open] = useState<Panel | null>(null)
  const [demo, record] = useState<number[]>(() =>
    current && sameWorld(current.setup.world, world) ? current.demo : [],
  )
  const [name, title] = useState(''),
    [message, tell] = useState(''),
    [error, fail] = useState(''),
    [line, mark] = useState(0)
  const [running, status] = useState<'train' | 'python' | null>(null),
    [hold, pause] = useState(false)
  const [paths, traces] = useState<Trial[]>([]),
    [replay, watch] = useState<Replay>(),
    [python, setPython] = useState<Replay>()
  const [source, write] = useState(autoCode),
    [tick, count] = useState(0)
  const job = useRef<Job | null>(null)
  const latest = useRef<Model | undefined>(undefined)
  const previous = useRef<Model | undefined>(undefined)
  const locked = !!running
  const manual =
    !policyLab && !study && mode === 'train' && config.method === 'clone' && !locked && !replay
  const busy = running === 'train'
  const log = useMemo(() => env.follow(demo), [env, demo])
  const origin = useMemo(() => [start(world, robot)], [setup])
  const manualFrames = useMemo(
    () => (manual && demo.length ? env.replay(demo) : origin),
    [manual, env, demo, origin],
  )
  const display = replay?.frames ?? manualFrames
  const currentPoint = current?.history.at(-1)
  const percent = currentPoint ? (currentPoint.n / current!.config.epochs) * 100 : 0
  function patch(part: Partial<Config>) {
    setConfig({ ...config, ...part })
    mark(0)
    fail('')
  }
  function storeLast(m: Model) {
    try {
      localStorage.setItem(lastKey, JSON.stringify(m))
    } catch {
      tell('최근 모델을 저장하지 못했어요. 파일로 내보내세요.')
    }
  }
  function resetMessage() {
    fail('')
    tell('')
    mark(0)
  }
  function show(panel: Panel) {
    resetMessage()
    open(panel)
  }
  function load(m: Model) {
    setCurrent(m)
    setConfig(trainingConfig(m.config))
    storeLast(m)
    record(sameWorld(world, m.setup.world) ? m.demo : [])
    watch(undefined)
    tab('test')
    open(null)
    resetMessage()
  }
  function stop() {
    job.current?.stop()
    job.current = null
    if (busy) {
      const kept = latest.current ?? previous.current
      setCurrent(kept)
      if (kept) storeLast(kept)
    }
    status(null)
    pause(false)
    traces([])
    tell('중지했습니다. 마지막으로 완료한 결과를 유지합니다.')
  }
  useEffect(
    () => () => {
      job.current?.stop()
      job.current = null
    },
    [],
  )
  useEffect(() => {
    if (paused && job.current) {
      job.current.pause(true)
      pause(true)
    }
  }, [paused])
  function switchWorld(i: number) {
    if (i > 0 && i < 3 && !access('extraWorld')) return
    setReport(undefined)
    save({ ...db, active: i })
    record([])
    watch(undefined)
    setPython(undefined)
    resetMessage()
  }
  function steer(dir: number) {
    if (!manual || modal || paused || log.trial.success || demo.length >= maxMoves) return
    if (env.step(log.obs, dir).collision) {
      tell('장애물이 있는 방향이에요. 다른 방향을 선택하세요.')
      return
    }
    if (env.follow([...demo, dir]).steps.length <= demo.length) {
      tell('주행 시간 한도에 도달했습니다. 시범을 초기화하세요.')
      return
    }
    record([...demo, dir])
    resetMessage()
  }
  useEffect(() => {
    if (!manual || paused || modal) return
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.matches('input,select,textarea,[contenteditable=true]')) return
      const d = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key)
      if (d >= 0) {
        e.preventDefault()
        if (!e.repeat) steer(d)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function preview(snapshot: Snapshot, rig: Setup = setup) {
    const a = rig === setup ? env : arena(rig)
    const test = evaluate(a, snapshot.policy, snapshot.config)
    watch({
      cardinal: !!snapshot.config.navigation,
      frames: a.replay(test.moves),
      label: outcome(test),
      setup: rig,
    })
  }
  function onError(e: unknown) {
    const err = e as Error & { line?: number }
    fail(err.message || '실험 중 오류가 발생했습니다.')
    mark(err.line || 0)
  }
  async function train() {
    if (locked || !access('training')) return
    if (
      config.method === 'clone' &&
      (!demo.length || log.trial.collision || log.steps.length !== demo.length)
    ) {
      fail('시범을 먼저 기록하세요.')
      return
    }
    if (!config.relative && !Object.values(config.inputs).some(Boolean)) {
      fail('입력을 하나 이상 선택하세요.')
      return
    }
    if (config.reward.length > 16000) {
      fail('보상 함수는 16,000자까지 입력하세요.')
      return
    }
    if (
      config.method === 'q' &&
      config.custom &&
      config.reward !== rewardCode &&
      !confirm(
        '보상 함수의 Python 코드를 실행할까요? 직접 작성했거나 신뢰하는 코드인지 확인하세요.',
      )
    )
      return
    resetMessage()
    watch(undefined)
    traces([])
    pause(false)
    status('train')
    previous.current = current
    latest.current = undefined
    setCurrent(undefined)
    const task = training(setup, config, demo, ({ snapshot, trials }) => {
      if (job.current !== task) return
      const m = model(snapshot, '최근 모델')
      latest.current = m
      setCurrent(m)
      traces(trials)
    })
    job.current = task
    try {
      await task.done
      if (job.current !== task) return
      const m = latest.current as Model | undefined
      if (m) {
        preview(m)
        tell('훈련 완료 · 탐색 없이 평가한 결과를 재생합니다.')
        storeLast(m)
      }
    } catch (e) {
      if (job.current !== task) return
      setCurrent(previous.current)
      onError(e)
      if (config.method === 'q' && config.custom) open('reward')
    } finally {
      if (job.current === task) {
        job.current = null
        status(null)
        traces([])
        pause(false)
      }
    }
  }
  async function testPython() {
    if (locked || !source.trim()) return
    open(null)
    resetMessage()
    count(0)
    watch(undefined)
    setPython(undefined)
    status('python')
    pause(false)
    const task = pythonTrial(setup, source, count)
    job.current = task
    try {
      const frames = await task.done
      if (job.current !== task) return
      const result = { frames, label: 'Python · ' + outcome(compareResult(frames)), setup }
      setPython(result)
      watch(result)
    } catch (e) {
      if (job.current === task) {
        onError(e)
        open('python')
      }
    } finally {
      if (job.current === task) {
        job.current = null
        status(null)
        pause(false)
      }
    }
  }
  function updateBank(next: Model[]) {
    try {
      storeModels(next)
      setBank(next)
      return true
    } catch (e) {
      onError(e)
      return false
    }
  }
  function saveVersion() {
    if (!current || !name.trim()) return
    if (bank.some((m) => m.name === name.trim())) {
      fail('다른 버전 이름을 입력하세요.')
      return
    }
    const m = model(current, name.trim())
    if (updateBank([m, ...bank])) {
      setCurrent(m)
      storeLast(m)
      open(null)
      tell('모델 보관함에 저장했습니다.')
    }
  }
  function method(kind: Config['method']) {
    if (config.method === kind && !replay) return
    patch({ method: kind, epochs: kind === 'clone' ? 128 : 512 })
    watch(undefined)
    tell('')
  }
  const tests = useMemo(() => {
    if (mode !== 'test') return []
    const models = current ? [current, ...bank.filter((m) => m.name !== current.name)] : bank
    return models.map((m) => ({ m, result: evaluate(env, m.policy, m.config) }))
  }, [bank, current, env, mode])
  const other = useMemo(() => {
    if (mode !== 'test' || !current || match(current.setup.robot, robot)) return
    const rig = { world, robot: current.setup.robot }
    return { rig, result: evaluate(arena(rig), current.policy, current.config) }
  }, [mode, current, setup])
  const isClone = config.method === 'clone'
  const changed =
    !!current &&
    (!sameWorld(current.setup.world, world) ||
      !match(current.setup.robot, robot) ||
      JSON.stringify(config) !== JSON.stringify(current.config))
  const activeSetup = replay?.setup ?? setup
  const runLabel = busy
    ? hold
      ? '훈련 일시정지'
      : isClone
        ? '시범 학습'
        : '강화학습'
    : running === 'python'
      ? 'Python 평가 중'
      : manual
        ? '시범 기록'
        : (replay?.label ?? '주행 대기')
  const selectMode = (next: 'train' | 'test') => {
    resetMessage()
    tab(next)
    watch(undefined)
  }
  if (policyLab)
    return (
      <PolicyLab
        setup={setup}
        references={current ? [current, ...bank.filter((m) => m.name !== current.name)] : bank}
        paused={paused}
        friendly={friendly}
        access={access}
        close={() => launch(false)}
      />
    )
  if (study)
    return (
      <Study
        setup={setup}
        worlds={db.projects
          .filter((_, i) => i === 0 || i >= 3 || allowed(tier, 'extraWorld'))
          .map((p) => p.world)}
        friendly={friendly}
        paused={paused}
        access={access}
        report={report}
        complete={setReport}
        close={() => openStudy(false)}
        saveModel={(m) => {
          let suffix = 1
          while (bank.some((v) => v.name === m.name + ' #' + suffix)) suffix++
          const saved = { ...m, name: m.name + ' #' + suffix }
          storeModels([saved, ...bank])
          setBank([saved, ...bank])
          return saved.name
        }}
      />
    )
  return (
    <main className="lab10">
      <div className="head10">
        <h1>
          <BrainCircuit />
          AI 훈련 스튜디오
        </h1>
        <button onClick={() => show('guide')} disabled={locked}>
          <BookOpen />
          실습 가이드
        </button>
        <div className="flex10" />
        <button className="launch11 launch13" disabled={locked} onClick={() => launch(true)}>
          <CodeXml />
          Python AI 연구실
        </button>
        <button className="launch11" disabled={locked} onClick={() => openStudy(true)}>
          <FlaskConical /> 적응 실험실
        </button>
        <button aria-label="모델 보관함" disabled={locked} onClick={() => show('models')}>
          <FolderOpen />
          모델 보관함 <span>{bank.length}</span>
        </button>
        <button
          disabled={!current || locked}
          onClick={() => {
            title('모델 ' + (bank.length + 1))
            show('save')
          }}
        >
          <Save />
          버전 저장
        </button>
      </div>
      <div className="grid10">
        <div className="left10">
          <section className="sim10">
            <div className="top10">
              <label>
                <MapPin />
                <b>{world.name}</b>
                <ChevronDown />
                <select
                  aria-label="실험 지도"
                  value={index}
                  disabled={locked}
                  onChange={(e) => switchWorld(+e.target.value)}
                >
                  {db.projects.map((p, i) => (
                    <option value={i} key={i}>
                      {p.world.name}
                    </option>
                  ))}
                </select>
              </label>
              <span>R-01　/　{activeSetup.robot.frame?.count ?? 4}륜</span>
              <button disabled={locked} onClick={builder}>
                <PenTool />
                로봇 설계
              </button>
            </div>
            <Stage
              cardinal={replay?.cardinal}
              setup={activeSetup}
              frames={display}
              trials={paths}
              training={busy}
              manual={manual}
              paused={paused || !!modal}
              name={runLabel}
              friendly={friendly}
              autoplay={!!replay}
            />
          </section>
          <Chart
            pretraining={!!current?.config.navigation?.online}
            data={current?.history ?? []}
            clone={current?.config.method === 'clone'}
          />
        </div>
        <section className="panel10">
          <div className="tabs10">
            <button
              disabled={locked}
              aria-pressed={mode === 'train'}
              onClick={() => selectMode('train')}
            >
              모델 훈련
            </button>
            <button
              disabled={locked}
              aria-pressed={mode === 'test'}
              onClick={() => selectMode('test')}
            >
              성능 비교
            </button>
          </div>
          {mode === 'train' ? (
            <>
              <fieldset disabled={locked}>
                <div className="line10">
                  <b>학습 방식</b>
                  <button onClick={() => show('settings')}>
                    <SlidersHorizontal />
                    학습 설정
                  </button>
                </div>
                <div className="method10">
                  <button aria-label="강화학습" aria-pressed={!isClone} onClick={() => method('q')}>
                    <BrainCircuit />
                    강화학습<small>Q-learning</small>
                  </button>
                  <button
                    aria-label="모방학습"
                    aria-pressed={isClone}
                    onClick={() => method('clone')}
                  >
                    <Gamepad2 />
                    모방학습<small>신경망 · MLP</small>
                  </button>
                </div>
                <div className="line10">
                  <b>관측 입력</b>
                  <small>상자 보유 여부는 기본 입력</small>
                </div>
                <div className="sensors10">
                  {(Object.keys(inputs) as (keyof Config['inputs'])[]).map((k) => (
                    <button
                      key={k}
                      disabled={k === 'heading' && config.relative}
                      aria-pressed={config.inputs[k] || (k === 'heading' && config.relative)}
                      onClick={() =>
                        patch({ inputs: { ...config.inputs, [k]: !config.inputs[k] } })
                      }
                    >
                      {(config.inputs[k] || (k === 'heading' && config.relative)) && <Check />}
                      {inputs[k]}
                    </button>
                  ))}
                </div>
                <label className="line10">
                  <b>출력 행동</b>
                  <select
                    aria-label="출력 행동"
                    value={Number(config.relative)}
                    onChange={(e) => patch({ relative: !!+e.target.value })}
                  >
                    <option value={0}>동서남북 4방향</option>
                    <option value={1}>로봇 기준 4방향</option>
                  </select>
                </label>
                {isClone ? (
                  <div className="demo10">
                    <div className="line10">
                      <b>시범 주행 · {demo.length}회 이동</b>
                      <button
                        onClick={() => {
                          record(teacher(world))
                          watch(undefined)
                          resetMessage()
                        }}
                      >
                        예시 시범
                      </button>
                    </div>
                    <div className="pad10">
                      {[ArrowUp, ArrowRight, ArrowDown, ArrowLeft].map((Icon, i) => (
                        <button
                          key={i}
                          aria-label={labels[i] + '쪽 이동'}
                          onClick={() => steer(i)}
                          disabled={!manual || log.trial.success}
                        >
                          <Icon />
                        </button>
                      ))}
                      <button
                        onClick={() => {
                          record(demo.slice(0, -1))
                          watch(undefined)
                          resetMessage()
                        }}
                        aria-label="이동 취소"
                        disabled={!demo.length}
                      >
                        <Undo2 />
                      </button>
                      <button
                        onClick={() => {
                          record([])
                          watch(undefined)
                          resetMessage()
                        }}
                        aria-label="시범 초기화"
                      >
                        <RotateCcw />
                      </button>
                    </div>
                    <small>
                      {log.trial.success
                        ? '배송 성공 · 시범을 학습할 수 있어요.'
                        : replay
                          ? '시범 초기화 후 새 주행을 기록하세요.'
                          : '방향키로 주황색 상자를 집어 민트색 깃발까지 이동하세요.'}
                    </small>
                  </div>
                ) : (
                  <>
                    <div className="line10">
                      <b>보상 함수</b>
                      <button onClick={() => show('reward')}>
                        <CodeXml />
                        {config.custom ? 'Python 수정' : 'Python으로 편집'}
                      </button>
                    </div>
                    <div className="reward10">
                      {config.custom ? (
                        <code>{config.reward.split('\n').slice(0, 3).join('\n')}</code>
                      ) : (
                        <>
                          <span>
                            수령 <b>+25</b>
                          </span>
                          <span>
                            배송 <b>+80</b>
                          </span>
                          <span>
                            충돌 <em>−24</em>
                          </span>
                        </>
                      )}
                    </div>
                  </>
                )}
                <label className="line10">
                  <b>{isClone ? '학습 반복' : '훈련 횟수'}</b>
                  <select
                    aria-label="훈련 횟수"
                    value={config.epochs}
                    onChange={(e) => patch({ epochs: +e.target.value })}
                  >
                    {[128, 512, 1024, 4096].map((n) => (
                      <option value={n} key={n}>
                        {n.toLocaleString()}회
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  {isClone
                    ? '은닉층 ' + config.hidden + '개 유닛'
                    : config.workers + '개 CPU 작업자 · 8회씩 갱신'}
                  　/　시드 {config.seed}
                </small>
              </fieldset>
              {!locked && current && (
                <div className="result10">
                  <div className="line10">
                    <b>{current.name}</b>
                    <button
                      onClick={() => {
                        preview(current)
                        tab('test')
                      }}
                    >
                      평가 보기 <ArrowRight />
                    </button>
                  </div>
                  <small>
                    {current.setup.world.name} · {label(current)}
                    {changed ? ' · 이전 설정' : ''}
                  </small>
                </div>
              )}
            </>
          ) : (
            <div className="bench10">
              <h2>같은 조건에서 비교하기</h2>
              <p>
                위의 지도를 바꾸면 각 모델을 다시 훈련하지 않고 평가합니다. 첫 충돌 또는 240초에
                종료됩니다.
              </p>
              <div className="line10">
                <b>검증 지도</b>
                <select
                  aria-label="검증 지도"
                  value={index}
                  disabled={locked}
                  onChange={(e) => switchWorld(+e.target.value)}
                >
                  {db.projects.map((p, i) => (
                    <option key={i} value={i}>
                      {p.world.name}
                    </option>
                  ))}
                </select>
              </div>
              {!tests.length && <p>훈련을 마치거나 보관함에서 모델을 열어 보세요.</p>}
              <div className="scores10">
                {tests.map(({ m, result }, i) => (
                  <button disabled={locked} key={i} onClick={() => preview(m)}>
                    <span>
                      <b>{m.name}</b>
                      <small>
                        {label(m)} ·{' '}
                        {(m.config.navigation?.maps ?? [m.setup.world]).some((v) =>
                          sameWorld(v, world),
                        )
                          ? '훈련 지도'
                          : '새 지도'}
                      </small>
                    </span>
                    <span className={result.success ? 'win10' : ''}>
                      {outcome(result)}
                      <small>
                        {result.seconds.toFixed(1)} s · {result.moves.length}회
                      </small>
                    </span>
                    <Play />
                  </button>
                ))}
                {current && other && (
                  <button disabled={locked} onClick={() => preview(current, other.rig)}>
                    <span>
                      훈련 당시 로봇
                      <small>
                        {current.name} · {other.rig.robot.frame?.count ?? 4}륜
                      </small>
                    </span>
                    <span>
                      {outcome(other.result)}
                      <small>{other.result.seconds} s</small>
                    </span>
                    <Play />
                  </button>
                )}
                {python && (
                  <button disabled={locked} onClick={() => watch({ ...python })}>
                    <span>
                      Python<small>직접 제어</small>
                    </span>
                    <span>
                      {outcome(compareResult(python.frames))}
                      <small>{compareResult(python.frames).seconds} s</small>
                    </span>
                    <Play />
                  </button>
                )}
              </div>
              {!!tests.length && (
                <button onClick={() => show('validation')} disabled={locked} className="primary10">
                  새 지도 일괄 평가
                </button>
              )}
              <button className="python10" onClick={() => show('python')} disabled={locked}>
                <CodeXml />
                Python 제어와 비교
              </button>
              <small>
                목록에서 결과를 누르면 주행 경로가 재생됩니다. 시간은 시뮬레이션 기준입니다.
              </small>
              {current && (
                <button
                  disabled={locked}
                  onClick={() => {
                    if (access('export'))
                      download(
                        [
                          'iteration,success_pct,mean_reward,collision_pct,accuracy_pct',
                          ...current.history.map((p) =>
                            [p.n, p.rate, p.reward, p.hits, p.accuracy ?? ''].join(','),
                          ),
                        ].join('\r\n'),
                        'training.csv',
                      )
                  }}
                >
                  <Download />
                  {current.config.navigation?.online ? '출발 모델 훈련 기록 CSV' : '훈련 기록 CSV'}
                </button>
              )}
            </div>
          )}
          <div className="actions10">
            {message && <p role="status">{message}</p>}
            {error && !modal && <p role="alert">{error}</p>}
            {locked ? (
              <>
                <div className="line10">
                  <b>{hold ? '일시정지' : busy ? '훈련 중' : 'Python 실행 중'}</b>
                  <code>
                    {busy
                      ? (currentPoint?.n ?? 0) + ' / ' + config.epochs
                      : (tick / 10).toFixed(1) + ' s'}
                  </code>
                </div>
                <progress max={100} value={busy ? percent : tick / 24} />
                <div className="line10">
                  <button
                    className="primary10"
                    onClick={() => {
                      job.current?.pause(!hold)
                      pause(!hold)
                    }}
                  >
                    {hold ? <Play /> : <Pause />}
                    {hold ? (busy ? '계속 훈련' : '계속 실행') : '일시정지'}
                  </button>
                  <button onClick={stop}>
                    <Square />
                    중지
                  </button>
                </div>
              </>
            ) : (
              mode === 'train' && (
                <button className="primary10" onClick={train}>
                  <Play />
                  {isClone ? '시범 학습 시작' : '훈련 시작'}
                </button>
              )
            )}
          </div>
        </section>
      </div>
      {modal && (
        <Dialog
          title={titles[modal]}
          close={() => {
            open(null)
            resetMessage()
          }}
        >
          <div className="dialog10">
            {modal === 'validation' && (
              <Validation
                base={world}
                robot={robot}
                models={tests.map((t) => t.m)}
                worlds={db.projects
                  .filter((_, i) => i === 0 || i >= 3 || allowed(tier, 'extraWorld'))
                  .map((p) => p.world)}
                canExport={() => access('export')}
              />
            )}
            {modal === 'guide' && (
              <>
                <h3>1　상자를 집어 깃발까지 배송하세요</h3>
                <p>
                  ‘햇살 배송소’에서 기본 설정으로 훈련을 시작하세요. 로봇이 한 번에 방향을 정하고 3
                  m를 이동합니다. 장애물에 부딪히면 그 회차를 마칩니다.
                </p>
                <h3>2　입력과 보상을 바꿔 보세요</h3>
                <p>
                  강화학습은 각 상황에서 네 행동의 가치를 표에 기록합니다. 기본 보상은 목표에 한 칸
                  가까워지면 2점, 멀어지면 −2점이며 매초 0.4점을 뺍니다. 수령, 배송, 충돌 보상이
                  추가됩니다.
                </p>
                <p>
                  모방학습은 시범에서 본 상황과 행동의 관계를 신경망으로 학습합니다. 직접 방향키로
                  주행하거나 예시 시범을 불러오세요.
                </p>
                <h3>3　새 지도에서 확인하세요</h3>
                <p>
                  그래프는 각 묶음의 실제 주행 결과입니다. 강화학습 중에는 무작위 행동도 시도합니다.
                  성능 비교에서는 탐색을 끄고 한 번 주행합니다. 좌표를 외운 모델은 새 지도에서
                  실패할 수 있어요.
                </p>
                <p>
                  같은 지도로 다시 훈련하기 전에 버전을 저장하세요. 새 훈련은 처음부터 시작합니다.
                  모델마다 96회 이동 또는 240초까지 평가합니다.
                </p>
              </>
            )}
            {modal === 'settings' && (
              <>
                <p>
                  {isClone
                    ? '한 개의 은닉층과 네 개의 행동 출력을 가진 신경망으로 기록한 시범을 학습합니다.'
                    : '같은 시드와 설정으로 훈련하면 동일한 순서로 탐색합니다. 작업자 수를 늘리면 여러 가상 로봇이 동시에 주행합니다.'}
                </p>
                <label>
                  난수 시드
                  <input
                    type="number"
                    min={0}
                    max={999999}
                    value={config.seed}
                    onChange={(e) =>
                      patch({ seed: Math.max(0, Math.min(999999, Math.trunc(+e.target.value))) })
                    }
                  />
                </label>
                {isClone ? (
                  <label>
                    은닉층 크기
                    <select
                      value={config.hidden}
                      onChange={(e) => patch({ hidden: +e.target.value })}
                    >
                      {[8, 24, 48].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <>
                    <label>
                      CPU 작업자
                      <select
                        value={config.workers}
                        onChange={(e) => patch({ workers: +e.target.value })}
                      >
                        {[1, 2, 4].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      학습률 α {config.alpha.toFixed(2)}
                      <input
                        type="range"
                        min=".05"
                        max="1"
                        step=".05"
                        value={config.alpha}
                        onChange={(e) => patch({ alpha: +e.target.value })}
                      />
                    </label>
                    <label>
                      미래 보상 할인율 γ {config.gamma.toFixed(2)}
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step=".01"
                        value={config.gamma}
                        onChange={(e) => patch({ gamma: +e.target.value })}
                      />
                    </label>
                  </>
                )}
                <button
                  onClick={() => {
                    setConfig(defaults)
                    watch(undefined)
                  }}
                >
                  <RotateCcw />
                  기본 설정 복원
                </button>
                <button className="primary10" onClick={() => open(null)}>
                  완료
                </button>
              </>
            )}
            {modal === 'reward' && (
              <>
                <p>
                  이동마다 reward(robot)이 돌려주는 숫자를 학습합니다. progress()는 목표에 가까워진
                  칸 수, duration()은 소요 시간, front()는 이동 전 센서 거리입니다.
                </p>
                <Editor
                  text={config.reward}
                  line={line}
                  change={(reward) => patch({ reward, custom: true })}
                  run={() => {}}
                  reward
                />
                <div className="line10">
                  <button onClick={() => patch({ custom: false, reward: rewardCode })}>
                    <RotateCcw />
                    기본 보상
                  </button>
                  <button
                    className="primary10"
                    onClick={() => {
                      patch({ custom: true })
                      open(null)
                    }}
                  >
                    Python 보상 적용
                  </button>
                </div>
              </>
            )}
            {modal === 'python' && (
              <>
                <p>
                  현재 지도와 로봇에서 0.1초마다 실행합니다. 기본 예제는 전체 지도에서 경유점을 미리
                  계산합니다. 직접 작성하거나 신뢰하는 코드만 실행하세요.
                </p>
                <div className="line10">
                  <button
                    onClick={() => {
                      write(autoCode)
                      resetMessage()
                    }}
                  >
                    자율 배송 예제
                  </button>
                  <button
                    disabled={!draft()}
                    onClick={() => {
                      write(draft())
                      resetMessage()
                    }}
                  >
                    코딩 초안 가져오기
                  </button>
                  <button onClick={coding}>코딩 열기</button>
                </div>
                <Editor
                  text={source}
                  line={line}
                  change={(v) => {
                    write(v)
                    resetMessage()
                  }}
                  run={testPython}
                />
                <button className="primary10" disabled={!source.trim()} onClick={testPython}>
                  <Play />
                  Python 평가 실행
                </button>
              </>
            )}
            {modal === 'save' && current && (
              <>
                <p>
                  {current.setup.world.name} · {label(current)} ·{' '}
                  {current.setup.robot.frame?.count ?? 4}륜
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    saveVersion()
                  }}
                >
                  <input
                    aria-label="버전 이름"
                    maxLength={40}
                    value={name}
                    onChange={(e) => title(e.target.value)}
                  />
                  <button className="primary10" disabled={!name.trim()}>
                    저장
                  </button>
                </form>
                <button
                  onClick={() =>
                    download(
                      JSON.stringify(model(current, name.trim() || current.name)),
                      'robolab-policy.json',
                    )
                  }
                >
                  <Download />
                  모델 JSON 다운로드
                </button>
              </>
            )}
            {modal === 'models' && (
              <>
                <p>
                  저장한 가중치로 평가합니다. 적응 실험실 모델의 가상 센서는 평가에만 적용됩니다.
                  평가는 현재 선택한 지도와 로봇으로 진행합니다. 파일에는 Python 보상 코드가 포함될
                  수 있습니다.
                </p>
                <label className="import10">
                  <Upload />
                  모델 JSON 불러오기
                  <input
                    aria-label="모델 파일"
                    type="file"
                    accept=".json"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (!f) return
                      try {
                        if (f.size > 1000000) throw Error()
                        const m = parseModel(await f.text())
                        load(m)
                      } catch {
                        fail('모델 파일을 읽지 못했습니다. RoboLab에서 내보낸 JSON을 선택하세요.')
                      }
                    }}
                  />
                </label>
                {!bank.length && <p>버전 저장으로 훈련 결과를 보관해 보세요.</p>}
                {bank.map((m, i) => (
                  <div key={i} className="file10">
                    <button onClick={() => load(m)}>
                      <span>
                        {m.name}
                        <small>
                          {m.setup.world.name} · {label(m)}
                        </small>
                      </span>
                    </button>
                    <button
                      aria-label={m.name + ' 다운로드'}
                      onClick={() => download(JSON.stringify(m), 'robolab-policy.json')}
                    >
                      <Download />
                    </button>
                    <button
                      aria-label={m.name + ' 삭제'}
                      onClick={() => {
                        if (confirm('보관한 버전을 삭제할까요?'))
                          updateBank(bank.filter((v) => v !== m))
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </>
            )}
            {error && <pre role="alert">{error}</pre>}
          </div>
        </Dialog>
      )}
    </main>
  )
}
