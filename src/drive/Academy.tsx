import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Box,
  BrainCircuit,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Flag,
  Gamepad2,
  Gauge,
  Layers3,
  Pause,
  Play,
  Radar,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { Dialog, padded } from '../Panels'
import { beep } from '../sound'
import { type Robot } from '../robot'
import { Stage } from './Stage'
import { dt, tracks, startState, reason, tick, type Drive } from './physics'
import {
  advance,
  record,
  imitate,
  capture,
  example,
  training,
  generations,
  fleetSize,
  runPolicy,
  initialAI,
  remaining,
  first,
  cars,
  winner,
  observe,
  type Driver,
  type Score,
} from './autonomy'
import './academy.css'

type Profile = typeof initialAI
type Mode = 'lesson' | 'train' | 'race' | 'compare' | 'watch'
import type { RequestAccess } from '../platform/access'
type Props = {
  access: RequestAccess
  friendly: boolean
  profile: Profile
  save: (p: Profile) => void
  sound: boolean
  settings: boolean
  reduced: boolean
  robot: Robot
}
const options = [
  { name: '시범 주행', icon: Gamepad2, caption: '내 운전을 따라 배우기', action: '직접 운전하기' },
  {
    name: '강화학습',
    icon: BrainCircuit,
    caption: '16대가 함께 연습하기',
    action: '훈련 시작하기',
  },
  { name: 'AI 대결', icon: Trophy, caption: '내가 키운 AI와 겨루기', action: '대결 시작하기' },
]
const cameras = [
  { name: '3D', icon: Box },
  { name: 'RGB', icon: Camera },
  { name: '깊이', icon: Layers3 },
  { name: 'LiDAR', icon: Radar },
]
const precision = (s: Drive, id: number) =>
  s.brakeAt === null && !s.outcome && s.v > 1 && Math.abs(remaining(s, id) - s.brakingDistance) < 3
const pct = (v: number) => Math.round(v * 100) + '%'
const meters = (v: number) => v.toFixed(2) + ' m'
const error = (s: Drive, id: number) => meters(Math.abs(remaining(s, id)))
const summary = (d: Driver) =>
  '출력 ' + pct(d.policy.throttle) + ' · 제동 보정 ' + meters(d.policy.gap)
function Graph({ history }: { history: Score[] }) {
  const min = Math.min(-10, ...history.map((x) => x.reward))
  const last = history.at(-1)
  return (
    <div className="learn-graph">
      <div>
        <span>
          평균 보상 <b>{last?.reward.toFixed(1) ?? '—'}</b>
        </span>
        <span>
          성공률 <b>{last ? pct(last.rate) : '—'}</b>
        </span>
      </div>
      <svg viewBox="0 0 308 94" role="img" aria-label="세대별 평균 보상과 성공률">
        {[5, 47, 89].map((y) => (
          <path key={y} d={'M4 ' + y + 'h300'} stroke="#48617c" strokeDasharray="3 4" />
        ))}
        {['#ffbe54', '#3be6bf'].map((c, j) => {
          const points = history.map((v, i) => [
            4 + (i * 300) / (generations - 1),
            89 - 84 * (j ? v.rate : (v.reward - min) / (100 - min)),
          ])
          return (
            <g key={c} fill={c}>
              <polyline
                fill="none"
                stroke={c}
                strokeWidth={2.5}
                points={points.map((p) => p.join(',')).join(' ')}
              />
              {points.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="3" />
              ))}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
function Results({ s, id, name }: { s: Drive; id: number; name: string }) {
  return (
    <div className="ai-score">
      <div>
        <b>{name}</b>
        <span>{s.outcome && reason[s.outcome]}</span>
      </div>
      <div>
        <b>{error(s, id)}</b>
        <span>
          {s.t.toFixed(2)}초 · {s.brakeAt === null ? '제동 없음' : meters(s.brakeAt) + '에서 제동'}
        </span>
      </div>
    </div>
  )
}
export function Academy({
  access,
  friendly,
  profile,
  save,
  sound,
  settings,
  reduced,
  robot,
}: Props) {
  const { id, driver, archive, wins } = profile,
    track = tracks[id]
  const [step, select] = useState(driver.history.length ? 2 : driver.source === '첫 모델' ? 0 : 1)
  const [mode, setMode] = useState<Mode | null>(null)
  const [pause, setPause] = useState(false)
  const [view, setView] = useState(0)
  const [dialog, open] = useState<'library' | 'help' | 'result' | null>(null)
  const [speed, rate] = useState(12)
  const [reset, rotate] = useState(0)
  const [, refresh] = useState(0)
  const pose = useRef(startState()),
    rival = useRef(startState()),
    log = useRef(record())
  const trainer = useRef<ReturnType<typeof training> | null>(null)
  const pedals = useRef({ gas: false, brake: false })
  const team = trainer.current
  const learning = mode === 'train'
  const dual = mode === 'race' || mode === 'compare'
  const manual = mode === 'lesson' || mode === 'race'
  const frozen = pause || settings || !!dialog
  const onRoad = !!mode && !learning
  const s = pose.current,
    b = rival.current
  const status = mode === 'compare' ? '학습 전' : manual ? '나' : robot.name + ' AI'
  const active = options[step]
  const clear = () => {
    pedals.current = { gas: false, brake: false }
  }
  function start(next: Mode | null) {
    if (next === 'train' && !access('training')) return
    clear()
    pose.current = startState()
    rival.current = startState()
    trainer.current = next === 'train' ? training(id, driver.policy) : null
    log.current = record()
    setPause(false)
    setMode(next)
    open(null)
    setView(0)
    if (next && sound) beep([440, 660])
    if (next) window.scrollTo(0, 0)
  }
  function keep(next: Driver) {
    const models = [
      next,
      ...archive.filter((d) => JSON.stringify(d) !== JSON.stringify(next)),
    ].slice(0, 10)
    save({ ...profile, driver: next, archive: models })
  }
  function teach(sample: boolean) {
    const policy = sample ? example(id) : imitate(log.current)
    if (!policy) return
    keep({
      source: sample ? '예시 시범' : '내 시범',
      policy,
      course: id,
      history: [],
      before: driver.policy,
    })
    start(null)
    select(1)
    if (sound) beep([523, 659, 784])
  }
  useEffect(() => {
    if (!mode || frozen) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && e.type === 'keydown') {
        setPause(true)
        return
      }
      if (!manual) return
      const p = ['ArrowUp', 'KeyW'].includes(e.code)
        ? 'gas'
        : ['ArrowDown', 'KeyS', 'Space'].includes(e.code)
          ? 'brake'
          : null
      if (p) {
        e.preventDefault()
        pedals.current[p] = e.type === 'keydown'
      }
    }
    const blur = () => setPause(true)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', blur)
    return () => {
      clear()
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', blur)
    }
  }, [mode, frozen, manual])

  useEffect(() => {
    if (!mode || frozen) return
    let frame = 0,
      old = performance.now(),
      budget = 0,
      paint = 0
    function animate(now: number) {
      const elapsed = Math.max(0, Math.min(0.15, (now - old) / 1000))
      old = now
      const controls = pedals.current
      if (team || !manual || controls.gas || s.t > 0)
        budget += elapsed * (team ? speed : manual && precision(s, id) ? 0.25 : 1)
      while (budget >= dt) {
        budget -= dt
        if (team) {
          if (team.step()) {
            keep({
              policy: team.best,
              before: driver.policy,
              source: '강화학습',
              course: id,
              history: [...team.history],
            })
            select(2)
            open('result')
            if (sound) beep([523, 659, 784, 1046])
            return
          }
        } else {
          if (manual && !s.outcome) {
            const input = controls.brake ? 'brake' : controls.gas ? 'gas' : 'coast'
            capture(log.current, s, id, input)
            tick(s, id, cars[id], input)
          } else if (!s.outcome) advance(s, id, mode === 'compare' ? driver.before : driver.policy)
          if (dual && !b.outcome) advance(b, id, driver.policy)
          if (s.outcome && (!dual || b.outcome)) {
            const won = mode === 'race' && winner(s, b, id) === 1
            if (won && !wins.includes(id)) save({ ...profile, wins: [...wins, id] })
            if (sound)
              beep(
                (dual ? won || mode === 'compare' : s.outcome === 'success')
                  ? [523, 659, 784]
                  : [330, 262],
              )
            open('result')
            return
          }
        }
      }
      if (now - paint > 45) {
        refresh((i) => i + 1)
        paint = now
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [mode, frozen, team, speed, s, b, manual, dual, id, driver, sound])

  const trial = imitate(log.current)
  const outcome = winner(s, b, id)
  const distance = remaining(s, id)
  const aiState = dual ? b : s
  const gap = observe(aiState, id)
  const explain = aiState.outcome
    ? reason[aiState.outcome]
    : aiState.braking
      ? '제동 기준에 도달해 멈추는 중'
      : gap === null
        ? '목표가 센서 범위 밖이라 가속 중'
        : '제동 기준까지 ' + meters(gap - driver.policy.gap) + ' 남아 가속 중'
  const cameraBar = (
    <div className="lens" aria-label="센서 시점">
      {cameras.map(({ name, icon: Icon }, i) => {
        const n = i ? i + 1 : 0
        return (
          <button key={name} aria-pressed={view === n} onClick={() => setView(n)}>
            <Icon />
            {name}
          </button>
        )
      })}
    </div>
  )
  const controls = (
    <>
      <button aria-label={pause ? '계속하기' : '일시정지'} onClick={() => setPause(!pause)}>
        {pause ? <Play /> : <Pause />}
      </button>
      <button aria-label="종료" onClick={() => start(null)}>
        <X />
      </button>
    </>
  )
  return (
    <main
      className={'studio academy' + (onRoad ? ' in-motion' : '') + (view === 4 ? ' scanning' : '')}
    >
      <div className="stage-wrap">
        <Stage
          friendly={friendly}
          id={id}
          build={cars[id]}
          pose={pose}
          arena={{ rival: dual ? b : undefined, agents: team?.agents }}
          view={view}
          suit={robot.suit}
          reset={reset}
          split={false}
          reduced={reduced}
          frozen={frozen}
          driving={!!mode}
          images={() => {}}
        />
        {!mode && (
          <>
            {view === 0 ? (
              <div
                className="course-info"
                style={{ '--course': ['#0baa93', '#ed781b', '#3581ee'][id] } as CSSProperties}
              >
                <div className="trackline">
                  <span>
                    <Flag size={15} fill="currentColor" />
                    코스 {padded(id + 1)}
                  </span>
                  {[-1, 1].map((n) => (
                    <button
                      key={n}
                      aria-label={n > 0 ? '다음 코스' : '이전 코스'}
                      onClick={() => {
                        rotate(reset + 1)
                        save({ ...profile, id: (id + n + tracks.length) % tracks.length })
                      }}
                    >
                      {n > 0 ? <ChevronRight /> : <ChevronLeft />}
                    </button>
                  ))}
                </div>
                <h1>
                  {track.name}
                  {wins.includes(id) && <Trophy color="#d88913" fill="#ffd363" />}
                </h1>
                <p>{track.goal}m 앞 결승선에 정확히 멈춰 보세요.</p>
                <span className="surface">
                  {track.surface} · 최대 경사 {track.angle}° · 허용 오차 ±{track.margin}m
                </span>
              </div>
            ) : null}
            <div className="lens-dock">
              {view === 0 && (
                <button aria-label="시점 초기화" onClick={() => rotate(reset + 1)}>
                  <RotateCcw />
                </button>
              )}
              {cameraBar}
            </div>
          </>
        )}
        {view >= 2 && (
          <div className="sensor-key">
            {view === 2
              ? 'RGB · 지도 기반 물체 표시'
              : view === 3
                ? '깊이 · 가까울수록 밝아요 (0~42m)'
                : 'LiDAR · 24m 이내 노면과 표지 반사점'}
          </div>
        )}
        {team && (
          <div className="generation">
            세대 {Math.min(team.history.length + 1, generations)} / {generations}　·　{track.name}
          </div>
        )}
        {onRoad && (
          <>
            <div className="drive-top">
              {controls}
              <div className="meter">
                <div>
                  <b>
                    {status} · {s.t.toFixed(1)} / {track.time}초
                  </b>
                  <b>{meters(s.x)}</b>
                </div>
                <progress value={s.x} max={track.goal} />
                {dual && (
                  <>
                    <div>
                      <b>
                        {mode === 'compare' ? '학습 후' : '상대 AI'} ·{' '}
                        {b.outcome ? '종료' : b.braking ? '제동' : '가속'}
                      </b>
                      <b>{meters(b.x)}</b>
                    </div>
                    <progress value={b.x} max={track.goal} />
                  </>
                )}
              </div>
              {cameraBar}
            </div>
            <div className="drive-bottom">
              <div className="assist">
                {pause ? (
                  '일시정지 중'
                ) : manual && precision(s, id) ? (
                  <>
                    <b>0.25×</b>
                    <div
                      className="brake-zone"
                      style={{ '--margin': pct(track.margin / 6) } as CSSProperties}
                    >
                      <i style={{ left: pct(0.5 - (distance - s.brakingDistance) / 6) }} />
                    </div>
                    {distance - s.brakingDistance > track.margin
                      ? '초록에서 제동'
                      : distance - s.brakingDistance < -track.margin
                        ? '제동이 늦었어요'
                        : '지금 제동!'}
                  </>
                ) : manual && s.t === 0 ? (
                  '가속을 길게 누르고 초록 구간에서 제동하세요'
                ) : manual && s.braking ? (
                  '멈출 때까지 제동을 유지하세요'
                ) : manual && !dual ? (
                  distance > s.brakingDistance + 0.7 ? (
                    '남은 거리와 제동 거리가 비슷해지면 제동하세요'
                  ) : (
                    '지금 제동을 길게 누르세요!'
                  )
                ) : (
                  (dual ? '상대 AI · ' : 'AI · ') + explain
                )}
              </div>
              <div className="values">
                <div>
                  <Gauge />
                  {s.v.toFixed(1)}
                  <small>m/s</small>
                </div>
                <div>
                  <Flag />
                  <b>남은 거리</b>
                  {meters(distance)}
                </div>
                <div>
                  <ScanLine />
                  <b>제동 거리</b>
                  {meters(s.brakingDistance)}
                </div>
              </div>
              {manual && (
                <div className="pedals">
                  {(['brake', 'gas'] as const).map((k) => (
                    <button
                      key={k}
                      disabled={pause}
                      aria-pressed={pedals.current[k]}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId)
                        pedals.current[k] = true
                      }}
                      onLostPointerCapture={() => (pedals.current[k] = false)}
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      {k === 'gas' ? (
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
      {!onRoad && (
        <section className="builder coach">
          {team ? (
            <>
              <div className="build-title">
                <h2>
                  <BrainCircuit />
                  강화학습 {pause ? '일시정지' : '진행 중'}
                </h2>
                <div className="train-controls">{controls}</div>
              </div>
              <div className="agent-row">
                {team.agents.map(({ state }, i) => (
                  <i key={i} data-done={state.outcome ?? ''}>
                    <span style={{ height: pct(Math.min(1, state.x / track.goal)) }} />
                  </i>
                ))}
              </div>
              <div className="session">
                <b>
                  {team.history.length * fleetSize} / {fleetSize * generations}회 완료
                </b>
                <button onClick={() => rate(speed === 12 ? 24 : speed === 24 ? 4 : 12)}>
                  {speed}× 속도
                </button>
              </div>
              <Graph history={team.history} />
              <p>
                목표에 정확하고 빠르게 멈추면 보상을 받아요. 상위 4대의 출력과 제동 기준을 바탕으로
                다음 16대가 연습해요.
              </p>
            </>
          ) : (
            <>
              <div className="build-title">
                <h2>
                  <BrainCircuit />
                  AI 드라이버
                </h2>
                <button onClick={() => open('library')}>
                  <Archive size={16} />
                  모델 보관함
                </button>
              </div>
              <div className="model-strip">
                <img src="/bot.svg" alt="" />
                <div>
                  <b>
                    {robot.name} · {driver.source}
                  </b>
                  <small>{summary(driver)}</small>
                </div>
                <button aria-label="학습 도움말" onClick={() => open('help')}>
                  <CircleHelp size={19} />
                </button>
              </div>
              <div className="lesson-list">
                {options.map(({ name, caption, icon: Icon }, i) => (
                  <button key={name} aria-pressed={step === i} onClick={() => select(i)}>
                    <i>
                      <Icon />
                    </i>
                    <span>
                      <b>{name}</b>
                      <small>{caption}</small>
                    </span>
                    {step === i ? <Check /> : <ChevronRight />}
                  </button>
                ))}
              </div>
              <p>
                {step === 0
                  ? '가속과 제동을 직접 보여 주세요. 로봇이 내 운전에서 모터 출력과 제동 시점을 배워요.'
                  : step === 1
                    ? '현재 모델부터 12세대 동안 훈련해요. 가장 높은 보상을 받은 모델을 자동으로 저장해요.'
                    : '같은 코스에서 동시에 출발해요. 시간 안에 성공한 쪽이 이기고, 둘 다 성공하면 정지 오차를 10cm 단위로 비교해요. 동점이면 더 빠른 쪽이 이겨요.'}
              </p>
              <div className="next-lesson">
                <button
                  className="launch"
                  onClick={() => start((['lesson', 'train', 'race'] as const)[step])}
                >
                  <Play size={19} fill="currentColor" />
                  {active.action}
                </button>
                <div>
                  {step === 0 ? (
                    <button onClick={() => teach(true)}>
                      <Sparkles />
                      예시 시범으로 배우기
                    </button>
                  ) : (
                    <button onClick={() => start('watch')}>
                      <Camera />
                      AI 주행 보기
                    </button>
                  )}
                  {step === 2 && (
                    <button disabled={driver.source === '첫 모델'} onClick={() => start('compare')}>
                      학습 전후 비교
                      <ChevronRight />
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      )}
      {dialog === 'help' && (
        <Dialog title="로봇은 어떻게 배울까요?" close={() => open(null)}>
          <p>
            ↑ 또는 W를 눌러 가속하고 ↓, S 또는 스페이스로 제동해요. 화면 버튼도 길게 누를 수 있어요.
            제동 없이 놓으면 관성으로 움직여요.
          </p>
          <p>
            모방학습은 첫 제동 전까지 가속한 시간 비율을 모터 출력으로, 첫 제동 순간의 남은 거리에서
            예상 제동 거리를 뺀 값을 제동 보정으로 써요. 양수면 더 일찍 제동해요.
          </p>
          <p>
            제동 시점 근처에서는 두 차량이 함께 0.25배속으로 움직여요. AI는 24m 안에서 측정한 목표
            거리와 속도, 노면에 따른 제동 거리 추정치를 함께 써요. 흰 점선과 주황색 끝점은 지금
            제동할 때의 예상 경로예요.
          </p>
          <p>
            RGB의 상자와 LiDAR 점은 가상 코스의 기하 정보로 계산해요. 세 코스마다 바퀴와 모터가
            정해져 있고, 같은 모델로 다른 노면도 시험할 수 있어요.
          </p>
        </Dialog>
      )}
      {dialog === 'library' && (
        <Dialog title="모델 보관함" close={() => open(null)}>
          <p>
            최근 모델 10개가 이 브라우저에 자동 저장돼요. 모델을 선택하면 지금 코스에서 바로 시험할
            수 있어요.
          </p>
          <div className="benchmark">
            <b>현재 모델 · 코스별 정지 오차</b>
            {tracks.map((course, index) => {
              const drive = runPolicy(index, driver.policy)
              return (
                <button
                  key={course.name}
                  onClick={() => {
                    save({ ...profile, id: index })
                    open(null)
                    select(2)
                    setView(0)
                  }}
                >
                  {course.name}
                  <span>
                    {drive.outcome === 'success' ? '성공' : '실패'} · {error(drive, index)}
                  </span>
                  <ChevronRight size={16} />
                </button>
              )
            })}
          </div>
          <div className="runs">
            {[...archive, first].map((m, i) => (
              <button
                key={i}
                onClick={() => {
                  save({ ...profile, driver: m })
                  select(m === first ? 0 : 2)
                  open(null)
                }}
              >
                <b>
                  {m.source}
                  {m !== first && ' · ' + tracks[m.course].name}
                </b>
                <span>{summary(m)}</span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {dialog === 'result' && (
        <Dialog
          title={
            team
              ? '강화학습 완료'
              : mode === 'race'
                ? outcome === 1
                  ? '내가 이겼어요!'
                  : outcome === -1
                    ? 'AI가 이겼어요'
                    : s.outcome === 'success'
                      ? '무승부'
                      : '둘 다 정지 실패'
                : mode === 'compare'
                  ? '학습 전후 비교'
                  : mode === 'lesson'
                    ? '시범 주행 결과'
                    : 'AI 주행 결과'
          }
          close={() => start(null)}
        >
          {team ? (
            <>
              <Graph history={team.history} />
              <p>16대 × 12세대의 주행에서 보상이 가장 높은 모델을 저장했어요.</p>
              <Results s={runPolicy(id, driver.before)} id={id} name="훈련 전" />
              <Results s={runPolicy(id, driver.policy)} id={id} name="훈련 후" />
              <p>{summary(driver)}</p>
              <div className="dialog-actions">
                <button className="secondary" onClick={() => start('compare')}>
                  전후 비교 주행
                </button>
                <button className="primary" onClick={() => start('race')}>
                  대결 시작하기
                </button>
              </div>
            </>
          ) : (
            <>
              <Results s={s} id={id} name={status} />
              {dual && <Results s={b} id={id} name={mode === 'compare' ? '학습 후' : '상대 AI'} />}
              {mode === 'lesson' ? (
                <p>
                  {trial
                    ? '첫 제동까지 가속 비율 ' +
                      pct(trial.throttle) +
                      ' · 제동 보정 ' +
                      meters(trial.gap) +
                      '을 배울 수 있어요. 실패한 시범도 훈련으로 개선할 수 있어요.'
                    : '결승선에서 24m 이내에 들어온 뒤 제동해야 시범을 배울 수 있어요.'}
                </p>
              ) : (
                <p>
                  {mode === 'race'
                    ? '정지 오차를 10cm 단위로 비교하고, 같은 구간이면 먼저 멈춘 쪽이 이겨요.'
                    : summary(driver)}
                </p>
              )}
              <div className="dialog-actions">
                <button className="secondary" onClick={() => start(mode)}>
                  다시 주행
                </button>
                {mode === 'lesson' ? (
                  <button className="primary" onClick={() => teach(!trial)}>
                    {trial ? '이 시범으로 배우기' : '예시 시범으로 배우기'}
                  </button>
                ) : (
                  <button
                    className="primary"
                    onClick={() => {
                      start(null)
                      select(1)
                    }}
                  >
                    훈련으로 돌아가기
                  </button>
                )}
              </div>
            </>
          )}
        </Dialog>
      )}
    </main>
  )
}
