import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock3,
  Flag,
  Gauge,
  History,
  Layers3,
  Pause,
  Play,
  Rotate3D,
  ScanLine,
  Settings2,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react'
import { Dialog, padded } from '../Panels'
import { type Robot } from '../robot'
import { beep } from '../sound'
import { Stage } from './Stage'
import {
  dt,
  angle,
  tracks,
  wheels,
  sensors,
  motors,
  stock,
  mass,
  startState,
  tick,
  optimize,
  reason,
  type Build,
  type Input,
  type Outcome,
} from './physics'
import './studio.css'

type Attempt = {
  samples: number[]
  build: Build
  time: number
  peak: number
  position: number
  outcome: Outcome
  brakeAt: number | null
  manual: boolean
}
export const initialStudio = {
  build: stock,
  id: 0,
  manual: false,
  medals: [] as number[],
  history: {} as Record<number, Attempt[]>,
}
type Profile = typeof initialStudio
import type { RequestAccess } from '../platform/access'
type Props = {
  access: RequestAccess
  friendly: boolean
  settings: boolean
  profile: Profile
  robot: Robot
  sound: boolean
  reduced: boolean
  save: (next: Profile) => void
}
const tabs = [
  { icon: CircleDot, name: '바퀴', key: 'wheel', list: wheels },
  { icon: Zap, name: '모터', key: 'motor', list: motors },
  { icon: ScanLine, name: '센서', key: 'sensor', list: sensors },
] as const
const colors = ['#14aca0', '#e77727', '#4274cf']
function setup(b: Build) {
  return [wheels[b.wheel].name, motors[b.motor].name, sensors[b.sensor].name, b.power + '%'].join(
    ' · ',
  )
}
function Trace({ run, previous }: { run: Attempt; previous?: Attempt }) {
  const top = Math.max(run.peak, previous?.peak ?? 0, 1)
  const duration = Math.max(run.time, previous?.time ?? 0)
  const path = (a: Attempt) =>
    a.samples
      .map((v, i) => [(Math.min(i * 0.1, a.time) * 360) / duration, 64 - (v * 56) / top].join(','))
      .join(' ')
  return (
    <div className="trace">
      <div>
        <b>속도 변화</b>
        <span>이번 주행</span>
        {previous && <span>직전 주행</span>}
      </div>
      <svg
        viewBox="0 0 360 68"
        preserveAspectRatio="none"
        aria-label={'최고 속도 ' + run.peak.toFixed(2) + ' m/s'}
      >
        {[8, 36, 64].map((y) => (
          <path key={y} d={'M0 ' + y + 'h360'} stroke="#42536e" strokeDasharray="3 5" />
        ))}
        {previous && (
          <polyline
            points={path(previous)}
            stroke="#ffbe65"
            fill="none"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
        )}
        <polyline
          points={path(run)}
          stroke="#53efbe"
          fill="none"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
      <div>
        <small>0초</small>
        <small>{duration.toFixed(2)}초</small>
      </div>
    </div>
  )
}
export function Studio({
  access,
  friendly,
  profile,
  save,
  robot,
  sound,
  reduced,
  settings,
}: Props) {
  const { build, id, manual, history, medals } = profile
  const [tab, select] = useState(0)
  const [thumbs, images] = useState<string[][]>([])
  const [split, explode] = useState(false)
  const [reset, home] = useState(0)
  const [view, camera] = useState(0)
  const [panel, show] = useState<'tune' | 'log' | 'result' | null>(null)
  const [driving, drive] = useState(false)
  const [paused, pause] = useState(false)
  const [fresh, earn] = useState(false)
  const [live, read] = useState(startState)
  const [gas, press] = useState<Input>('coast')
  const [tune, propose] = useState<ReturnType<typeof optimize> | null>(null)
  const samples = useRef<number[]>([])
  const pose = useRef(startState())
  const mode = useRef<Input>('coast')
  const track = tracks[id],
    group = tabs[tab],
    log = history[id] ?? []
  const update = (patch: Partial<Profile>) => save({ ...profile, ...patch })
  const best = log.filter((l) => l.outcome === 'success').sort((a, b) => a.time - b.time)[0]
  const soundOn = useRef(sound)
  useEffect(() => {
    soundOn.current = sound
  }, [sound])
  function apply(b: Build) {
    update({ build: b })
    if (sound) beep([522, 703], 0.04)
  }
  function change(next: number) {
    update({ id: (next + 3) % 3 })
    home((v) => v + 1)
    show(null)
    explode(false)
    drive(false)
  }
  function begin() {
    if ((build.wheel === 2 || build.motor === 2) && !access('advancedPart')) return
    samples.current = [0]
    pose.current = startState()
    read(pose.current)
    input('coast')
    pause(false)
    show(null)
    camera(0)
    explode(false)
    drive(true)
    if (sound) beep([440, 880])
    window.scrollTo(0, 0)
  }
  function exit() {
    pause(false)
    drive(false)
    show(null)
    input('coast')
  }
  function input(next: Input) {
    mode.current = next
    press(next)
  }
  function advice() {
    propose(optimize(id))
    show('tune')
  }
  const active = driving && !paused && !panel && !settings
  useEffect(() => {
    if (!active) return
    const state = pose.current
    let frame = 0,
      prev = performance.now(),
      debt = 0,
      lastRead = 0
    function updateTime(now: number) {
      debt += Math.min(0.33, (now - prev) * 0.001)
      prev = now
      while (debt >= dt && !state.outcome) {
        tick(state, id, build, manual ? mode.current : 'auto')
        if (state.t >= samples.current.length * 0.1) samples.current.push(+state.v.toFixed(3))
        debt -= dt
      }
      if (now - lastRead >= 50 || state.outcome) {
        read({ ...state })
        lastRead = now
      }
      if (state.outcome) {
        const win = state.outcome === 'success'
        const run: Attempt = {
          samples: [...samples.current, state.v],
          build,
          manual,
          time: state.t,
          peak: state.peak,
          position: state.x,
          outcome: state.outcome,
          brakeAt: state.brakeAt,
        }
        earn(win && !medals.includes(id))
        const list = [run, ...log].slice(0, 10)
        if (best && !list.includes(best) && (!win || best.time < run.time)) list.push(best)
        update({
          history: { ...history, [id]: list },
          medals: win && !medals.includes(id) ? [...medals, id] : medals,
        })
        if (soundOn.current) beep(win ? [523, 659, 784, 1047, 1319] : [330, 220, 165], 0.12)
        show('result')
        return
      }
      frame = requestAnimationFrame(updateTime)
    }
    const stop = () => {
      input('coast')
      pause(true)
    }
    function key(e: KeyboardEvent) {
      if (e.code === 'Escape') stop()
      if (!manual) return
      const action = ['KeyW', 'ArrowUp'].includes(e.code)
        ? 'gas'
        : ['KeyS', 'ArrowDown', 'Space'].includes(e.code)
          ? 'brake'
          : null
      if (!action) return
      e.preventDefault()
      if (e.type === 'keydown') input(action)
      else if (mode.current === action) input('coast')
    }
    window.addEventListener('blur', stop)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    frame = requestAnimationFrame(updateTime)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', stop)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [active, id, build, manual])
  const result = live.outcome
  const delta = live.x - track.goal
  const feedback =
    result === 'success'
      ? track.lesson
      : result === 'stalled'
        ? live.slip > 1
          ? '바퀴가 헛돌았어요. 오프로드 바퀴로 접지력을 높이고 파워 모터로 경사를 극복해 보세요.'
          : '언덕을 밀어 올릴 힘이 부족해요. 파워 모터로 바꾸거나 출력을 높여 보세요.'
        : result === 'short'
          ? '목표 구간 전에 멈췄어요. 제동을 조금 늦춰 보세요.'
          : result === 'overshot' || delta >= 0
            ? '더 긴 거리에서 제동을 시작하거나 접지력이 좋은 바퀴를 사용해 보세요.'
            : '제한 시간을 넘겼어요. 모터 출력을 높이고 노면에 맞는 바퀴를 골라 보세요.'
  return (
    <main
      className={'studio' + (driving ? ' in-motion' : '')}
      style={{ '--course': colors[id] } as React.CSSProperties}
    >
      <div className="stage-wrap">
        <Stage
          friendly={friendly}
          frozen={!!panel || paused || settings}
          id={id}
          build={build}
          suit={robot.suit}
          split={split}
          reduced={reduced}
          driving={driving}
          view={view}
          pose={pose}
          reset={reset}
          images={images}
        />
        {!driving ? (
          <>
            <section className="course-info">
              <div className="trackline">
                <span>
                  <Flag size={15} fill="currentColor" />
                  코스 {padded(id + 1)}
                </span>
                <button aria-label="이전 코스" onClick={() => change(id - 1)}>
                  <ChevronLeft />
                </button>
                <button aria-label="다음 코스" onClick={() => change(id + 1)}>
                  <ChevronRight />
                </button>
              </div>
              <h1>
                {track.name}
                {medals.includes(id) && <Check />}
              </h1>
              <p>
                {track.time}초 안에 {track.goal}m 앞 결승선에 멈추세요.
              </p>
              <div className="surface">
                {track.surface} · 최대 경사 {track.angle}° · 허용 오차 ±{track.margin}m
              </div>
            </section>
            <div className="view-tools">
              <button
                onClick={() => home((n) => n + 1)}
                title="시점 초기화"
                aria-label="시점 초기화"
              >
                <Rotate3D />
              </button>
              <button onClick={() => explode(!split)} aria-pressed={split}>
                <Layers3 />
                {split ? '조립 보기' : '분해 보기'}
              </button>
              <button onClick={() => show('log')}>
                <History />
                주행 기록
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="drive-top">
              <button aria-label="조립실로" onClick={exit}>
                <ArrowLeft />
              </button>
              <div className="meter">
                <div>
                  <b>{track.name}</b>
                  <span>{Math.max(0, track.time - live.t).toFixed(1)} s</span>
                </div>
                <progress value={live.x} max={track.goal} />
              </div>
              <button aria-label="시점 전환" onClick={() => camera((view + 1) % 3)}>
                <Camera />
              </button>
              <button aria-label="일시정지" onClick={() => pause(true)}>
                <Pause />
              </button>
            </div>
            <div className="drive-bottom">
              <div className="assist">
                {live.detected
                  ? '목표까지 ' + Math.max(0, -delta).toFixed(1) + ' m'
                  : '센서 범위 ' + sensors[build.sensor].range + ' m'}
                <i />
                예상 제동 거리 {live.brakingDistance.toFixed(1)} m
              </div>
              <div className="values">
                <div>
                  <Gauge />
                  {live.v.toFixed(1)} <small>m/s</small>
                </div>
                <div>
                  <ScanLine />
                  {live.detected ? '감지됨' : '감지 전'}
                </div>
                <div>
                  {Math.round((angle(id, live.x) * 180) / Math.PI)}° <small>경사</small>
                </div>
                <b>
                  {live.braking
                    ? '제동 중'
                    : manual
                      ? live.detected && -delta <= live.brakingDistance + live.v * 0.2
                        ? '지금 제동!'
                        : '수동 운전'
                      : '자동 운전'}
                </b>
              </div>
              {manual && (
                <div className="pedals" title="길게 누르거나 키보드 ↑ ↓ 로 조작하세요">
                  {(['brake', 'gas'] as const).map((key) => (
                    <button
                      key={key}
                      aria-pressed={gas === key}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId)
                        input(key)
                      }}
                      onLostPointerCapture={() => {
                        if (mode.current === key) input('coast')
                      }}
                    >
                      {key === 'gas' ? (
                        <>
                          <ArrowUp />
                          가속
                        </>
                      ) : (
                        <>
                          <ArrowDown />
                          제동
                        </>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {!driving && (
        <aside className="builder">
          <div className="build-title">
            <h2>
              <Wrench />
              로봇 조립
            </h2>
            <button onClick={advice}>
              <Sparkles size={17} />
              자동 튜닝
            </button>
          </div>
          <div className="build-tabs">
            {tabs.map(({ icon: Icon, name }, i) => (
              <button key={i} onClick={() => select(i)} aria-pressed={tab === i}>
                <Icon />
                {name}
              </button>
            ))}
          </div>
          <div className="choices">
            {group.list.map((part, i) => (
              <button
                key={part.name}
                aria-pressed={build[group.key] === i}
                onClick={() => {
                  if (i !== 2 || group.key === 'sensor' || access('advancedPart'))
                    apply({ ...build, [group.key]: i })
                }}
              >
                {thumbs[tab] && <img src={thumbs[tab][i]} alt="" />}
                <span>
                  <b>{part.name}</b>
                  <small>{part.note}</small>
                </span>
                <i>{build[group.key] === i && <Check size={14} strokeWidth={3.5} />}</i>
              </button>
            ))}
          </div>
          <label className="output">
            <span>
              <Zap />
              모터 출력
            </span>
            <b>{build.power}%</b>
            <input
              style={{ '--fill': (build.power - 60) * 2.5 + '%' } as React.CSSProperties}
              type="range"
              min="60"
              max="100"
              step="5"
              aria-label="모터 출력"
              value={build.power}
              onChange={(e) => update({ build: { ...build, power: +e.target.value } })}
            />
          </label>
          <div className="pilot">
            <span>
              <Settings2 />
              주행 모드
            </span>
            <div>
              {['자동', '수동'].map((v, i) => (
                <button
                  key={v}
                  onClick={() => update({ manual: !!i })}
                  aria-pressed={!!i === manual}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          {manual && <p className="manual-tip">↑ 가속 · ↓ 제동 또는 화면 버튼을 길게 누르세요.</p>}
          <button className="launch" onClick={begin}>
            <Play size={20} fill="currentColor" />
            주행 시작
          </button>
        </aside>
      )}
      {paused && driving && !panel && (
        <Dialog title="주행 일시정지" close={() => pause(false)}>
          <p>
            {manual
              ? '↑ 또는 W로 가속하고 ↓ 또는 S로 제동하세요. 화면 버튼을 길게 눌러도 돼요.'
              : '센서가 결승선을 감지하면 속도와 접지력으로 제동 거리를 계산해요.'}
          </p>
          <div className="dialog-actions">
            <button className="secondary" onClick={exit}>
              조립실로
            </button>
            <button className="primary" onClick={() => pause(false)}>
              계속 주행
            </button>
          </div>
        </Dialog>
      )}
      {panel === 'result' && result && (
        <Dialog title={reason[result]} close={exit}>
          <div className="drive-result">
            <strong>{fresh ? '+100 XP' : track.name}</strong>
            <b>{live.t.toFixed(2)}초</b>
          </div>
          <p>{feedback}</p>
          {log[0] && <Trace run={log[0]} previous={log[1]} />}
          <dl className="stats">
            <dt>결승선 기준 위치</dt>
            <dd>
              {delta > 0 ? '+' : ''}
              {delta.toFixed(2)} m
            </dd>
            <dt>최고 속도</dt>
            <dd>{live.peak.toFixed(2)} m/s</dd>
            <dt>첫 제동</dt>
            <dd>
              {live.brakeAt === null ? '없음' : (track.goal - live.brakeAt).toFixed(1) + ' m 전'}
            </dd>
            <dt>바퀴 헛돎</dt>
            <dd>{live.slip.toFixed(2)}초</dd>
          </dl>
          <div className="dialog-actions">
            <button className="secondary" onClick={exit}>
              다시 조립
            </button>
            <button className="secondary" onClick={begin}>
              재주행
            </button>
            <button
              className="primary"
              onClick={result === 'success' ? () => change(id + 1) : advice}
            >
              {result === 'success' ? '다음 코스' : '자동 튜닝'}
            </button>
          </div>
        </Dialog>
      )}
      {panel === 'tune' && tune?.best && (
        <Dialog
          title="자동 튜닝"
          close={() => {
            show(null)
            if (driving) exit()
          }}
        >
          <p>
            {track.name}에서 바퀴, 모터, 센서, 출력의 243가지 조합을 가상 주행했어요. 제한 시간 안에
            정지한 조합 중 가장 빠른 설계예요.
          </p>
          <div className="drive-result">
            <b>{tune.time.toFixed(2)}초</b>
            <strong>예상 완주 시간</strong>
          </div>
          <p>
            {setup(tune.best)} · {mass(tune.best)} kg
          </p>
          <dl className="stats">
            <dt>바퀴 반지름</dt>
            <dd>{Math.round(wheels[tune.best.wheel].radius * 100)} cm</dd>
            <dt>최대 토크</dt>
            <dd>{motors[tune.best.motor].torque} N·m</dd>
            <dt>센서 범위</dt>
            <dd>{sensors[tune.best.sensor].range} m</dd>
          </dl>
          <p>{track.lesson}</p>
          <div className="dialog-actions">
            <button className="secondary" onClick={exit}>
              돌아가기
            </button>
            <button
              className="primary"
              onClick={() => {
                if ((tune.best!.wheel === 2 || tune.best!.motor === 2) && !access('advancedPart'))
                  return
                update({ build: tune.best!, manual: false })
                exit()
              }}
            >
              자동 주행에 적용 <ArrowRight size={17} />
            </button>
          </div>
        </Dialog>
      )}
      {panel === 'log' && (
        <Dialog title={track.name + ' · 주행 기록'} close={() => show(null)}>
          <p>
            {best ? '최고 기록 ' + best.time.toFixed(2) + '초' : '아직 완주 기록이 없어요.'} · 경사{' '}
            {track.angle}° · {track.surface} · 정지 오차 ±{track.margin} m
          </p>
          <div className="runs">
            {log.map((l, i) => (
              <button
                key={i}
                onClick={() => {
                  if ((l.build.wheel === 2 || l.build.motor === 2) && !access('advancedPart'))
                    return
                  update({ build: l.build, manual: l.manual })
                  exit()
                }}
              >
                <b>
                  <Clock3 size={16} />
                  {l.time.toFixed(2)}초 · {l.manual ? '수동' : '자동'} ·{' '}
                  {l.outcome === 'success' ? '성공' : '실패'}
                </b>
                <span>{setup(l.build)}</span>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
          <p>
            {log.length
              ? '기록을 누르면 그때 사용한 조합을 다시 불러와요.'
              : '로봇을 조립하고 주행을 시작해 보세요.'}
          </p>
        </Dialog>
      )}
    </main>
  )
}
