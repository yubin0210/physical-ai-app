import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  AudioLines,
  Blocks,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronRight,
  CircleHelp,
  Layers3,
  Lightbulb,
  List,
  Maximize,
  Minimize,
  Minus,
  Plus,
  RotateCcw,
  ScanLine,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import {
  coins,
  height,
  initialModel,
  missions,
  predict,
  randomCourse,
  step,
  terrain,
  type Block,
  type Command,
  type Model,
} from './engine'
import { Sandbox } from './Sandbox'
import {
  Dialog,
  Guide,
  History,
  type RecordEntry,
  Notes,
  Training,
  names,
  padded,
  terrainLabels,
} from './Panels'
import { Pixel, Professor } from './Icons'
import { beep } from './sound'
import '@fontsource/press-start-2p/latin-400.css'
import '@fontsource-variable/pretendard/dynamic-subset.css'
import { WorldMap, Garage } from './Hub'
import { Lab } from './Lab'
import { starter } from './robot'
import { BOTS, type Experiment } from './rl'
import './style.css'
import './v2.css'
import { Studio, initialStudio } from './drive/Studio'

import { Academy } from './drive/Academy'
import { initialAI } from './drive/autonomy'
import { Workbench, type Mode, type Face } from './workspace/Workbench'
import {
  Shell,
  Pricing,
  Launcher,
  type Tool,
  type Theme,
  type Page,
  type Navigate,
} from './workspace/Shell'
import { type Part } from './workspace/experiment'
import { loadCollection } from './platform/project'
import { worlds } from './platform/delivery'
import { allowed, type Tier, type Feature } from './platform/access'
import { Home, type Last } from './workspace/Home'
import './workspace/workspace.css'
import './workspace/portal.css'
import { Builder } from './builder/Builder'
import { valid, type Frame } from './builder/frame'
import { Training as AITraining } from './training/Training'
import { CodeStudio } from './program/CodeStudio'
type Panel =
  'tools' | 'plans' | 'list' | 'train' | 'notes' | 'help' | 'settings' | 'win' | 'history'
const startingPose = { x: 0, lift: 0, collected: [] as number[], moving: false }
import { Campus } from './campus/Campus'
const defaults = {
  frame: undefined as Frame | undefined,
  level: 0,
  done: [] as number[],
  sound: true,
  speed: 1,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  model: initialModel,
  robot: starter,
  labs: {} as Record<number, Experiment>,
  lab: 0,
  world: 0,
  trials: 0,
  studio: initialStudio,
  ai: initialAI,
  deliveries: [] as number[],
  page: 'home' as Page,
  last: null as Last | null,
  lessons: [] as Part[],
  campusTab: 1,
  mode: 'build' as Mode,
  part: 'sensor' as Part,
  theme: 'auto' as Theme,
  face: 'auto' as Face,
  tier: 'preview' as Tier,
}
function load(): typeof defaults {
  try {
    const current = localStorage.getItem('robolab-v10')
    const previous =
      localStorage.getItem('robolab-v9') ||
      localStorage.getItem('robolab-v8') ||
      localStorage.getItem('robolab-v7')
    const saved = JSON.parse(
      current ||
        previous ||
        localStorage.getItem('robolab-v6') ||
        localStorage.getItem('robolab-v5') ||
        localStorage.getItem('robolab-v4') ||
        localStorage.getItem('robolab-v3') ||
        localStorage.getItem('robolab-v2') ||
        localStorage.getItem('robolab-v1') ||
        '{}',
    )
    return {
      ...defaults,
      ...saved,
      frame: valid(saved.frame) ? saved.frame : undefined,
      page: current ? saved.page : 'home',
      last:
        current || previous
          ? saved.last
          : saved.page === 'home'
            ? (saved.mode ?? 'build')
            : (saved.page ?? null),
      world: saved.world ?? Math.floor((saved.level || 0) / 3),
    }
  } catch {
    return defaults
  }
}
const labels = {
  plans: '구독 등급 미리보기',
  tools: '실습실',
  list: '미션 목록',
  train: 'AI 훈련소',
  notes: '학습 노트',
  help: '명령 블록 사용법',
  settings: '설정',
  history: '실행 기록',
  win: '미션 성공!',
}
const palette = ['walk', 'jump', 'repeat', 'ai'] as const
const descriptions = {
  walk: '한 칸 앞으로 이동',
  jump: '두 칸 앞으로 점프',
  repeat: '마지막 명령 한 번 더 반복',
  ai: '앞 칸을 보고 학습한 동작 실행',
}
const initialProgram = (level: number): Block[] => (level === 0 ? [{ cmd: 'walk', count: 1 }] : [])

function App() {
  const [prefs, setPrefs] = useState(load)
  const { level, done, sound, speed, reduced, model, robot, page, lab, labs, world } = prefs
  const design = { ...prefs.studio.build, name: robot.name, suit: robot.suit }
  const [db, setDb] = useState(() => loadCollection(design, worlds))
  const [unsaved, storage] = useState(false)
  const [prefsError, prefsFailed] = useState(false)
  const [gate, requirePlan] = useState<Feature>()
  const friendly = prefs.face === 'eyes'
  const theme =
    prefs.theme === 'auto'
      ? page === 'bench' && prefs.mode === 'guide'
        ? 'light'
        : 'dark'
      : prefs.theme
  useEffect(() => {
    try {
      if (db.unsaved) throw Error()
      localStorage.setItem('robolab.projects.v1', JSON.stringify(db))
      storage(false)
    } catch {
      storage(true)
    }
  }, [db])
  const [m, setCourse] = useState(missions[level])
  const [program, setProgram] = useState(() => initialProgram(level))
  const [panel, open] = useState<Panel | null>(null)
  const [pose, setPose] = useState(startingPose)
  const [active, setActive] = useState(-1)
  const [message, say] = useState('')
  const [failed, fail] = useState(false)
  const [won, win] = useState(false)
  const [hint, setHint] = useState(false)
  const [zoom, expand] = useState(false)
  const [entries, record] = useState<RecordEntry[]>([])
  const [reading, read] = useState(0)
  const [fresh, setFresh] = useState(false)
  const token = useRef(0)
  const audio = useRef(sound)
  const sequence = useRef<HTMLDivElement>(null)
  const running = active >= 0
  const total = coins(m).length
  const pos = Math.min(m.goal, Math.round(pose.x))
  const status = running ? '실행 중' : failed ? '재도전' : won ? '도착!' : '대기 중'
  const update = (values: Partial<typeof defaults>) =>
    setPrefs((p) => {
      const next = { ...p, ...values }
      const target = values.page
      if (target === 'bench') next.last = next.mode
      else if (
        target &&
        target !== 'home' &&
        target !== 'my' &&
        target !== 'learn' &&
        target !== 'play'
      )
        next.last = target
      return next
    })
  useEffect(() => {
    audio.current = sound
    try {
      localStorage.setItem('robolab-v10', JSON.stringify(prefs))
    } catch {
      prefsFailed(true)
    }
  }, [prefs, sound])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !panel) expand(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [panel])
  useEffect(() => {
    const el = sequence.current
    if (!el) return
    const row = el.children[active] as HTMLElement | undefined
    if (row) el.scrollTop = row.offsetTop - el.offsetTop - 5
    else if (!running) el.scrollTop = el.scrollHeight
  }, [program, active, running])
  function play(notes: number[], d?: number) {
    if (audio.current) beep(notes, d)
  }
  function ready() {
    token.current++
    setPose(startingPose)
    setActive(-1)
    fail(false)
    win(false)
    say('')
    setHint(false)
    read(0)
    record([])
  }
  function visit(i: number) {
    if (i < 0 || i >= 6) {
      update(i < 0 ? { page: 'map' } : { page: 'lab', lab: i - 6, world: 2 })
      open(null)
      expand(false)
      window.scrollTo(0, 0)
      return
    }
    update({ page: 'mission', world: Math.floor(i / 3) })
    window.scrollTo(0, 0)
    if (i !== level || won || panel === 'win') {
      ready()
      update({ level: i })
      setCourse(missions[i])
      setProgram(initialProgram(i))
    }
    open(null)
    expand(false)
  }
  function edit(blocks: Block[]) {
    ready()
    setProgram(blocks)
    play([480, 640], 0.04)
  }
  function change(i: number, delta: number) {
    if (i < 0) {
      say('먼저 반복할 명령을 추가해 주세요.')
      return
    }
    if (program[i].count + delta > 8) {
      say('한 명령은 최대 8번까지 반복할 수 있어요.')
      return
    }
    edit(program.map((b, j) => (j === i ? { ...b, count: b.count + delta } : b)))
  }
  function add(cmd: Command | 'repeat') {
    setHint(false)
    if (cmd === 'repeat') {
      change(program.length - 1, 1)
      return
    }
    if (m.aiOnly && cmd !== 'ai') {
      say('이번 미션은 ‘AI 판단’과 ‘반복’ 블록으로 풀어 보세요.')
      return
    }
    if (program.length === m.limit) {
      say(`최대 ${m.limit}줄까지 쓸 수 있어요. ‘반복’으로 같은 명령을 여러 번 실행해 보세요.`)
      return
    }
    edit([...program, { cmd, count: 1 }])
  }
  function error(msg: string) {
    say(msg)
    fail(true)
    setActive(-1)
    play([330, 247, 165], 0.12)
  }
  async function run() {
    if (running) {
      ready()
      return
    }
    if (!program.length) return
    ready()
    if (!zoom && innerWidth <= 900) {
      const scene = document.querySelector('.screen')!
      if (scene.getBoundingClientRect().top < 0)
        scene.scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' })
    }
    const id = token.current
    const course = level === 5 ? randomCourse(m) : m
    setCourse(course)
    let x = 0
    const route = coins(course)
    const collected: number[] = []
    play([392, 523], 0.06)
    for (const [i, b] of program.entries()) {
      for (let j = 1; j <= b.count; j++) {
        setActive(i)
        read(x)
        const { action, target, error: problem, reading } = step(course, x, b.cmd, model)
        const entry = {
          from: x,
          to: target,
          reading,
          example: b.cmd === 'ai' ? predict(model, reading) : null,
          action,
          error: problem,
        }
        say(
          `${b.cmd === 'ai' ? '센서 ' + reading + ' cm → AI 판단 · ' : ''}${names[action]} ${j} / ${b.count}${action === 'walk' ? '  ·  한 칸 이동해요.' : '  ·  두 칸을 뛰어가요.'}`,
        )
        await new Promise((resolve) => setTimeout(resolve, (b.cmd === 'ai' ? 500 : 220) / speed))
        if (id !== token.current) return
        if (action === 'jump') play([330, 494, 659])
        const duration = (action === 'jump' ? 580 : 420) / speed
        const start = performance.now()
        const end = problem ? Math.min(course.goal + 0.3, target - 0.45) : target
        await new Promise<void>((resolve) => {
          function frame(now: number) {
            if (token.current !== id) {
              resolve()
              return
            }
            const t = Math.max(0, Math.min(1, (now - start) / duration))
            const u = reduced ? Math.floor(t) : t
            setPose({
              x: x + (end - x) * u,
              lift: action === 'jump' ? 4 * 48 * u * (1 - u) : 0,
              collected: [...collected],
              moving: true,
            })
            if (t < 1) requestAnimationFrame(frame)
            else resolve()
          }
          requestAnimationFrame(frame)
        })
        if (id !== token.current) return
        record((previous) => [...previous, entry])
        if (problem) {
          setPose({ x, lift: 0, collected, moving: false })
          error(b.cmd === 'ai' ? 'AI 판단이 틀렸어요. ' + problem : problem)
          return
        }
        x = target
        read(x)
        if (route.includes(x)) {
          collected.push(x)
          play([988, 1318], 0.075)
        }
        setPose({ x, lift: 0, collected: [...collected], moving: false })
        if (x === course.goal) {
          if (collected.length !== route.length) {
            error('건너뛴 코인이 있어요. 코인 앞에서는 점프 대신 한 칸씩 걸어 보세요.')
            return
          }
          setActive(-1)
          win(true)
          say('모든 코인을 모으고 깃발에 도착했어요!')
          setFresh(!done.includes(level))
          if (!done.includes(level)) update({ done: [...done, level] })
          play([523, 659, 784, 1047, 1319], 0.12)
          open('win')
          return
        }
      }
    }
    error(
      `깃발까지 ${course.goal - x}칸 남았어요. 명령을 더 추가하거나 ‘반복’으로 횟수를 늘려 보세요.`,
    )
  }
  function toggleSound() {
    if (!sound) beep([660, 880])
    update({ sound: !sound })
  }
  function train(next: Model) {
    if (JSON.stringify(next) !== JSON.stringify(model)) {
      ready()
      update({ model: next })
      say('학습 완료! ‘AI 판단’ 블록으로 새 동작을 확인해 보세요.')
      play([523, 659, 784])
    }
    open(null)
  }
  const runButton = (
    <button
      className={'primary run' + (running ? ' stop' : '')}
      onClick={run}
      disabled={!program.length}
    >
      {running ? <Square fill="currentColor" size={18} /> : <Pixel kind="play" size={18} />}
      {running ? '정지' : '실행하기'}
    </button>
  )
  function access(feature: Feature) {
    if (allowed(prefs.tier, feature)) return true
    requirePlan(feature)
    open('plans')
    return false
  }
  const go: Navigate = (target) => {
    if (target === 'build' || target === 'guide' || target === 'research')
      update({ page: 'bench', mode: target })
    else update({ page: target })
    open(null)
    window.scrollTo(0, 0)
  }
  function showProject(i: number, t: number) {
    if (i > 0 && i < 3 && !access('extraWorld')) return
    setDb({ ...db, active: i })
    update({ page: 'campus', campusTab: t })
    window.scrollTo(0, 0)
  }
  function launch(tool: Tool) {
    open(null)
    if (tool === 'mission' && page === 'mission') {
      open('list')
      return
    }
    if (tool === 'mission' || tool === 'map' || tool === 'lab') {
      visit(tool === 'lab' ? lab + 6 : tool === 'map' ? -1 : level)
      return
    }
    if (tool === 'campus') {
      if (db.active > 0 && db.active < 3 && !access('extraWorld')) return
      if (prefs.last !== 'campus') update({ campusTab: 1 })
    }
    update({ page: tool })
    window.scrollTo(0, 0)
  }
  return (
    <div className="robolab" data-theme={theme} data-mode={prefs.mode} data-page={page}>
      <Shell
        page={page}
        theme={prefs.theme}
        setTheme={(theme) => update({ theme })}
        mode={prefs.mode}
        go={go}
        open={(p) => {
          requirePlan(undefined)
          open(p)
        }}
        tier={prefs.tier}
        running={running}
        sound={sound}
        toggle={toggleSound}
        done={[...done, ...prefs.studio.medals, ...prefs.deliveries]}
      />
      {(unsaved || prefsError) && (
        <div role="alert" className="unsaved">
          브라우저에 저장할 수 없습니다. 창을 닫으면 변경 내용이 사라질 수 있습니다.
        </div>
      )}
      {page === 'home' || page === 'learn' || page === 'play' || page === 'my' ? (
        <Home
          page={page}
          go={go}
          launch={launch}
          open={(target) => {
            requirePlan(undefined)
            open(target)
          }}
          design={{ ...design, frame: prefs.frame }}
          db={db}
          save={setDb}
          tier={prefs.tier}
          access={access}
          lessons={prefs.lessons}
          done={done}
          xp={(done.length + prefs.studio.medals.length + prefs.deliveries.length) * 100}
          last={prefs.last}
          visit={visit}
          guide={(part) => {
            update({ part })
            go('guide')
          }}
          project={showProject}
        />
      ) : page === 'training' ? (
        <AITraining
          robot={{ ...design, frame: prefs.frame }}
          db={db}
          save={setDb}
          tier={prefs.tier}
          access={access}
          friendly={friendly}
          paused={!!panel}
          builder={() => go('builder')}
          coding={() => go('code')}
        />
      ) : page === 'builder' ? (
        <Builder
          world={
            db.projects[
              db.active > 0 && db.active < 3 && !allowed(prefs.tier, 'extraWorld') ? 0 : db.active
            ].world
          }
          design={design}
          frame={prefs.frame}
          setFrame={(frame) => update({ frame })}
          friendly={friendly}
          code={() => go('code')}
          parts={() => go('build')}
        />
      ) : page === 'code' ? (
        <CodeStudio
          openBuilder={() => go('builder')}
          design={{ ...design, frame: prefs.frame }}
          db={db}
          save={setDb}
          friendly={friendly}
          paused={!!panel}
          openBench={() => go('build')}
          access={access}
          tier={prefs.tier}
        />
      ) : page === 'bench' ? (
        <Workbench
          frame={prefs.frame}
          openBuilder={() => go('builder')}
          complete={(part) => {
            if (!prefs.lessons.includes(part)) update({ lessons: [...prefs.lessons, part] })
          }}
          curriculum={() => go('learn')}
          db={db}
          save={setDb}
          design={design}
          mode={prefs.mode}
          setMode={go}
          part={prefs.part}
          setPart={(part) => update({ part })}
          face={prefs.face}
          setFace={(face) => update({ face })}
          tier={prefs.tier}
          access={access}
          sound={sound}
          setBuild={(build) => update({ studio: { ...prefs.studio, build } })}
          openCode={() => go('code')}
          openStudio={() => launch('studio')}
          start={(next, t) => {
            setDb(next)
            update({ page: 'campus', campusTab: t })
            window.scrollTo(0, 0)
          }}
        />
      ) : page === 'campus' ? (
        <Campus
          db={db}
          setDb={setDb}
          initialTab={prefs.campusTab}
          rememberTab={(campusTab) => update({ campusTab })}
          access={access}
          friendly={friendly}
          medals={prefs.deliveries}
          earn={(id) => update({ deliveries: [...prefs.deliveries, id] })}
          design={design}
          settings={!!panel}
          sound={sound}
          reduced={reduced}
          studio={() => update({ page: 'studio' })}
        />
      ) : page === 'ai' ? (
        <Academy
          access={access}
          friendly={friendly}
          profile={prefs.ai}
          save={(ai) => update({ ai })}
          settings={!!panel}
          robot={robot}
          reduced={reduced}
          sound={sound}
        />
      ) : page === 'studio' ? (
        <Studio
          access={access}
          friendly={friendly}
          settings={!!panel}
          profile={prefs.studio}
          save={(studio) => update({ studio })}
          robot={robot}
          reduced={reduced}
          sound={sound}
        />
      ) : page === 'map' ? (
        <WorldMap
          robot={robot}
          done={done}
          selected={world}
          select={(i) => {
            update({ world: i })
            play([440 + i * 100])
          }}
          visit={visit}
          reduced={reduced}
        />
      ) : page === 'garage' ? (
        <Garage
          robot={robot}
          xp={(done.length + prefs.studio.medals.length + prefs.deliveries.length) * 100}
          trials={prefs.trials}
          save={(next) => {
            update({ robot: next })
            play([523, 659])
          }}
        />
      ) : page === 'lab' ? (
        <Lab
          key={lab}
          id={lab}
          robot={robot}
          session={labs[lab]}
          store={(v) =>
            setPrefs((p) => ({
              ...p,
              trials: p.trials + (v.batch ? BOTS : 0),
              labs: { ...p.labs, [lab]: v },
            }))
          }
          win={() =>
            setPrefs((p) => (p.done.includes(lab + 6) ? p : { ...p, done: [...p.done, lab + 6] }))
          }
          done={done.includes(lab + 6)}
          visit={visit}
          sound={sound}
          reduced={reduced}
        />
      ) : (
        <main>
          <section className="heading classic">
            <div>
              <div className="title">
                <span>MISSION {padded(level + 1)}</span>
                <h1>{m.title.replace('로비', () => robot.name)}</h1>
              </div>
              <p>{m.objective}</p>
            </div>
            <div className="shortcuts">
              <button className="secondary" onClick={() => open('train')} disabled={running}>
                <BrainCircuit size={19} />
                AI 훈련소
              </button>
              <button className="secondary" onClick={() => open('notes')} disabled={running}>
                <BookOpen size={19} />
                학습 노트
              </button>
              <button
                className="secondary missions"
                onClick={() => open('list')}
                disabled={running}
              >
                <List size={19} />
                미션 목록
              </button>
            </div>
          </section>
          <div className="layout">
            <div className="left">
              <section className={'screen panel' + (zoom ? ' enlarged' : '')}>
                <div className="scene">
                  <Sandbox robot={robot} course={m} level={level} pose={pose} reduced={reduced} />
                  <div className="counter">
                    <span className="coin" />
                    {pose.collected.length}
                    <span>/</span>
                    {total}
                  </div>
                  <button
                    className="zoom"
                    aria-label={zoom ? '화면 축소' : '화면 확대'}
                    onClick={() => expand(!zoom)}
                  >
                    {zoom ? <Minimize /> : <Maximize />}
                  </button>
                </div>
                <div className="telemetry">
                  <span className={'status ' + (running ? 'busy' : failed ? 'bad' : '')}>
                    <i />
                    <span className="botname">{robot.name} · </span>
                    <span>{status}</span>
                  </span>
                  {!running && entries.length > 0 && (
                    <button className="history" onClick={() => open('history')}>
                      실행 기록
                    </button>
                  )}
                  <div>
                    <ScanLine />
                    <span>전방 센서</span>
                    <b>
                      {reading === m.goal
                        ? '도착'
                        : terrainLabels[terrain(m, reading + 1)] +
                          ' ' +
                          height(m, reading + 1) +
                          ' cm'}
                    </b>
                  </div>
                  <div>
                    <Pixel kind="flag" size={18} />
                    <span>남은 거리</span>
                    <b>{m.goal - pos}칸</b>
                  </div>
                </div>
                {zoom && (
                  <div className="zoomtools">
                    <span>{message || m.objective}</span>
                    {runButton}
                  </div>
                )}
              </section>
              <section className="panel tips">
                <div className="portrait">
                  <Professor />
                </div>
                <div className="dialogue">
                  <strong>메이 박사</strong>
                  <p aria-live="polite">{hint ? m.hint : message || m.guide}</p>
                </div>
                <button
                  className="hint"
                  aria-pressed={hint}
                  onClick={() => setHint(!hint)}
                  disabled={running}
                >
                  <Lightbulb size={18} />
                  {hint ? '닫기' : '힌트'}
                </button>
              </section>
            </div>
            <aside className="panel controls">
              <div className="palette">
                <div className="row">
                  <h2>
                    <Blocks />
                    명령 블록
                  </h2>
                  <button
                    aria-label="명령 블록 사용법"
                    onClick={() => open('help')}
                    disabled={running}
                  >
                    <CircleHelp size={20} />
                  </button>
                </div>
                <div className="keys">
                  {palette.map((k) => (
                    <button
                      key={k}
                      title={descriptions[k]}
                      className={k}
                      disabled={running}
                      onClick={() => add(k)}
                    >
                      <Pixel kind={k} />
                      {names[k]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="editor">
                <div className="row">
                  <h2>
                    <Layers3 />
                    실행 순서
                  </h2>
                  <span className="amount">
                    {program.length} / {m.limit}
                  </span>
                  <button
                    aria-label="모두 지우기"
                    title="모두 지우기"
                    disabled={running || !program.length}
                    onClick={() => edit([])}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                <div className="sequence" ref={sequence}>
                  {program.map(({ cmd, count }, i) => (
                    <div className={'line ' + cmd + (active === i ? ' active' : '')} key={i}>
                      <small>{i + 1}</small>
                      <div className="block">
                        <Pixel kind={cmd} size={19} />
                        {names[cmd]}
                        {count > 1 && (
                          <span className="times">
                            <button
                              aria-label={i + 1 + '번 횟수 줄이기'}
                              disabled={running}
                              onClick={() => change(i, -1)}
                            >
                              <Minus size={14} />
                            </button>
                            ×{count}
                            <button
                              aria-label={i + 1 + '번 횟수 늘리기'}
                              disabled={running || count === 8}
                              onClick={() => change(i, 1)}
                            >
                              <Plus size={14} />
                            </button>
                          </span>
                        )}
                        <button
                          className="remove"
                          aria-label={i + 1 + '번 삭제'}
                          disabled={running}
                          onClick={() => edit(program.filter((_, j) => j !== i))}
                        >
                          <X size={17} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {program.length < m.limit && (
                    <div className="placeholder">
                      <Plus size={17} />위 블록을 눌러 추가하세요
                    </div>
                  )}
                </div>
              </div>
              <div className="actions">
                <button
                  className="secondary reset"
                  aria-label="초기화"
                  title="처음부터 다시 만들기"
                  disabled={running}
                  onClick={() => edit(initialProgram(level))}
                >
                  <RotateCcw />
                </button>
                {runButton}
              </div>
            </aside>
          </div>
        </main>
      )}
      {panel && (
        <Dialog
          key={panel}
          title={labels[panel]}
          close={() => open(panel === 'history' && won ? 'win' : null)}
        >
          {panel === 'tools' && <Launcher current={page} go={launch} />}
          {panel === 'plans' && (
            <Pricing
              feature={gate}
              tier={prefs.tier}
              apply={(tier) => {
                if (tier === 'free' && db.active > 0 && db.active < 3) {
                  setDb({ ...db, active: 0 })
                  if (page === 'campus') go(prefs.mode)
                }
                update({ tier })
                open(null)
              }}
            />
          )}
          {panel === 'list' && (
            <>
              <p>
                기본 미션 {missions.length}개 중 {done.filter((i) => i < 6).length}개 완료 ·
                미션마다 첫 성공 시 100 XP를 얻어요.
              </p>
              <div className="levels">
                {missions.map((v, i) => (
                  <button key={i} aria-current={level === i} onClick={() => visit(i)}>
                    <small>{padded(i + 1)}</small>
                    {v.title}
                    <span>{v.concept}</span>
                    {done.includes(i) ? <Check className="mint" /> : <ChevronRight />}
                  </button>
                ))}
              </div>
            </>
          )}
          {panel === 'train' && <Training model={model} save={train} />}
          {panel === 'notes' && <Notes level={level} done={done} visit={visit} />}
          {panel === 'help' && <Guide />}
          {panel === 'history' && (
            <History entries={entries} message={message} train={() => open('train')} />
          )}
          {panel === 'settings' && (
            <div className="settings">
              <div>
                <b>화면 테마</b>
                <span>
                  {(['auto', 'light', 'dark'] as const).map((t, i) => (
                    <button
                      key={t}
                      aria-pressed={prefs.theme === t}
                      onClick={() => update({ theme: t })}
                    >
                      {['자동', '라이트', '다크'][i]}
                    </button>
                  ))}
                </span>
              </div>
              <div>
                <b>전면 모듈</b>
                <span>
                  {(['auto', 'eyes', 'optics'] as const).map((f, i) => (
                    <button
                      key={f}
                      aria-pressed={prefs.face === f}
                      onClick={() => update({ face: f })}
                    >
                      {['기본', '표정', '렌즈'][i]}
                    </button>
                  ))}
                </span>
              </div>
              <div>
                <b>
                  <AudioLines />
                  효과음
                </b>
                <button role="switch" aria-checked={sound} onClick={toggleSound}>
                  {sound ? '켜짐' : '꺼짐'}
                </button>
              </div>
              <div>
                <b>움직임 줄이기</b>
                <button
                  role="switch"
                  aria-checked={reduced}
                  onClick={() => update({ reduced: !reduced })}
                >
                  {reduced ? '켜짐' : '꺼짐'}
                </button>
              </div>
              <div>
                <b>블록 실행 속도</b>
                <span>
                  {[0.5, 1, 2].map((s) => (
                    <button key={s} onClick={() => update({ speed: s })} aria-pressed={s === speed}>
                      {s}×
                    </button>
                  ))}
                </span>
              </div>
              <p>진행 상황과 학습 예시는 이 브라우저에 자동으로 저장돼요.</p>
            </div>
          )}
          {panel === 'win' && (
            <>
              <div className="reward">
                <Pixel kind="star" size={36} />
                {fresh ? '+100 XP' : '다시 성공!'}
              </div>
              <h3>{m.concept}</h3>
              <p>{m.lesson}</p>
              <button className="history" onClick={() => open('history')}>
                실행 기록 보기 <ChevronRight size={16} />
              </button>
              <div className="dialog-actions">
                <button className="secondary" onClick={() => visit(level)}>
                  다시 도전
                </button>
                <button className="primary" onClick={() => visit(level + 1)}>
                  {level === 5 ? '강화학습 시작' : '다음 미션'}
                  <ChevronRight size={18} />
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
