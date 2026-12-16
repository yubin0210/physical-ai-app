import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  ChartNoAxesCombined,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  MapPin,
  Play,
  RefreshCw,
  Save,
  Square,
  X,
} from 'lucide-react'
import { Dialog } from '../Panels'
import type { RequestAccess } from '../platform/access'
import { type World, x, z } from '../platform/delivery'
import { arena, labels, teacher } from './arena'
import { download, type Model } from './store'
import type { Plan } from './study'
import {
  arms,
  initialLesson,
  split,
  wins,
  onlineCsv,
  type Curve,
  type Lesson,
  type Notice,
  type OnlineReport,
  type Split,
  type Decision,
} from './online'
import Worker12 from './onlineWorker.ts?worker&inline'
import { Stage } from './Viewer'
import './online.css'

const groups: Split[] = ['new', 'old', 'blind']
const names = { new: '적응 지도', old: '기존 지도', blind: '최종 시험' }
const letter = ['A', 'B', 'C']
const colors = ['var(--b-muted)', 'var(--b-active)', 'var(--teal)']

function Traces({
  curve,
  rounds,
  counts,
}: {
  curve: Curve[]
  rounds: number
  counts: Record<Split, number>
}) {
  const [group, change] = useState<'old' | 'new'>('old')
  const [cursor, seek] = useState<number>()
  const end = curve.length - 1
  const n = Math.min(end, cursor ?? end)
  const X = (i: number) => (i * 600) / rounds
  const Y = (i: number, id: number) => 98 - (curve[i][group][id] * 94) / counts[group]
  return (
    <section className="matrix11 trace12">
      <div className="line10">
        <h2>
          <ChartNoAxesCombined />
          회차별 배송 성공
        </h2>
        <div className="toggle12">
          {(['old', 'new'] as const).map((k) => (
            <button aria-pressed={group === k} key={k} onClick={() => change(k)}>
              {names[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="keys12">
        <b>{n === 0 ? '학습 전' : n + '회차'}</b>
        {arms.map((s, i) => (
          <span key={s} style={{ color: colors[i] }}>
            {s}{' '}
            <b>
              {curve[n][group][i]}/{counts[group]}
            </b>
          </span>
        ))}
      </div>
      <div className="plot12">
        <svg
          viewBox="-4 0 608 104"
          preserveAspectRatio="none"
          aria-label="배송에 성공한 지도 수"
          role="img"
        >
          {[4, 27.5, 51, 74.5, 98].map((y) => (
            <path key={y} d={`M0 ${y}H600`} stroke="var(--b-line)" strokeDasharray="4 4" />
          ))}
          {arms.map((s, id) => (
            <polyline
              key={s}
              fill="none"
              stroke={colors[id]}
              strokeWidth="2.4"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              strokeDasharray={id ? undefined : '6 5'}
              points={curve.map((_, i) => X(i) + ',' + Y(i, id)).join(' ')}
            />
          ))}
          <path d={`M${X(n)} 0V103`} stroke="var(--b-muted)" />
          {arms.map((s, i) => (
            <circle key={s} cx={X(n)} cy={Y(n, i)} r="3.6" fill={colors[i]} />
          ))}
        </svg>
        <input
          type="range"
          aria-label="그래프 회차"
          min="0"
          max={rounds}
          value={n}
          onChange={(e) => seek(Math.min(end, +e.target.value))}
        />
      </div>
      <div className="axis10">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i}>{i === 0 ? '학습 전' : (i * rounds) / 4 + '회'}</span>
        ))}
      </div>
    </section>
  )
}

function LessonView({ world, steps }: { world: World; steps: Decision[] }) {
  const [index, seek] = useState(() =>
    Math.max(
      0,
      steps.findIndex((d) => d.prediction !== d.action),
    ),
  )
  const d = steps[index]
  const xy = (c: number) => [x(c) * 30 + 15, z(c) * 30 + 15].join(',')
  return (
    <>
      <div className="teach12">
        <svg viewBox="0 0 330 270" role="img" aria-label="시범 경로와 현재 위치">
          <defs>
            <pattern id="dots12" width="30" height="30" patternUnits="userSpaceOnUse">
              <circle cx="15" cy="15" r="1.5" fill="#465563" />
            </pattern>
          </defs>
          <rect width="330" height="270" rx="7" fill="url(#dots12)" />
          {world.blocks.map((c) => (
            <g key={c} transform={`translate(${xy(c)})`}>
              <rect x="-14" y="-14" width="28" height="27" fill="#49596b" stroke="#708299" rx="3" />
              <path d="M-8 -5h16M-8 0h16M-8 5h16" stroke="#303e4b" strokeWidth="2" />
            </g>
          ))}
          <polyline
            points={[...steps.map((v) => xy(v.cell)), xy(world.dock)].join(' ')}
            stroke="#8899a8"
            strokeWidth="2"
            strokeDasharray="4 4"
            fill="none"
          />
          <polyline
            points={steps
              .slice(0, index + 1)
              .map((v) => xy(v.cell))
              .join(' ')}
            stroke="#65e0c7"
            strokeWidth="4"
            fill="none"
          />
          <circle
            cx={x(world.start) * 30 + 15}
            cy={z(world.start) * 30 + 15}
            r="8"
            stroke="#fff"
            fill="none"
            strokeDasharray="2 3"
          />
          <rect
            x={x(world.parcel) * 30 + 6}
            y={z(world.parcel) * 30 + 6}
            width="18"
            height="18"
            fill="#ffbb57"
            rx="3"
          />
          <g transform={`translate(${xy(world.dock)})`}>
            <circle r="11" fill="#2b7868" />
            <path d="M-4 6v-12h9l-2 3 2 3h-9" fill="#78ffe1" stroke="#78ffe1" />
          </g>
          <g transform={`translate(${xy(d.cell)})`}>
            <circle r="12" fill="#111922" stroke="#fff" strokeWidth="1.5" />
            <path
              d="M0 -8L6 6 0 3 -6 6Z"
              transform={`rotate(${d.prediction * 90})`}
              fill="#ff853c"
            />
            <path
              d="M0 -14V-25M-5 -20L0 -25 5 -20"
              transform={`rotate(${d.action * 90})`}
              stroke="#78ffe1"
              fill="none"
              strokeWidth="3"
            />
          </g>
        </svg>
        <div className="step12">
          <small>교사가 선택한 방향</small>
          <strong>{labels[d.action]}쪽</strong>
          <span>
            로봇 예측　
            <b>
              {labels[d.prediction]} → {labels[d.revised]}
            </b>
          </span>
          <small>시범 방향의 예측 확률</small>
          {[d.before, d.after].map((v, i) => (
            <div key={i}>
              <span>
                {i ? '학습 후' : '학습 전'} <b>{(v * 100).toFixed(1)}%</b>
              </span>
              <i>
                <i style={{ width: v * 100 + '%' }} />
              </i>
            </div>
          ))}
        </div>
      </div>
      <div className="transport10">
        <button aria-label="이전 이동" disabled={index === 0} onClick={() => seek(index - 1)}>
          <ChevronLeft />
        </button>
        <input
          aria-label="시범 이동"
          type="range"
          min="1"
          max={steps.length}
          value={index + 1}
          onChange={(e) => seek(+e.target.value - 1)}
        />
        <button
          aria-label="다음 이동"
          disabled={index === steps.length - 1}
          onClick={() => seek(index + 1)}
        >
          <ChevronRight />
        </button>
        <code>
          {index + 1} / {steps.length}
        </code>
      </div>
    </>
  )
}

type Props = {
  plan: Plan
  base?: Model
  paused: boolean
  friendly: boolean
  access: RequestAccess
  close: () => void
  saveModel: (m: Model) => string
  previous?: OnlineReport
  complete: (r: OnlineReport) => void
}
export function OnlinePanel({
  plan,
  base,
  paused,
  friendly,
  access,
  close,
  saveModel,
  previous,
  complete,
}: Props) {
  const [lesson, set] = useState<Lesson>(previous?.lesson ?? initialLesson)
  const [edit, settings] = useState(!previous)
  const [id, pick] = useState(2)
  const [group, filter] = useState<Split>('new')
  const [map, select] = useState(0)
  const [inspect, teach] = useState(false)
  const [round, turn] = useState(1)
  const [guide, help] = useState(false)
  const [error, fail] = useState('')
  const [message, tell] = useState('')
  const [progress, update] = useState<Notice>()
  const [history, trace] = useState<Curve[]>([])
  const worker = useRef<Worker | null>(null)
  const result = edit ? undefined : previous
  const { practice, blind } = useMemo(() => split(plan, lesson), [plan, lesson])
  const counts = { new: lesson.count, old: plan.training.length, blind: blind.length }
  const rows = result?.rows.filter((r) => r.group === group) ?? []
  const world = rows[map]?.world ?? practice[map] ?? practice[0]
  const test = rows[map]?.trials[id]
  const rig = useMemo(() => ({ ...plan.setup, world }), [plan.setup, world])
  const frames = useMemo(() => arena(rig).replay(test?.moves ?? teacher(world)), [rig, test])
  const previews = useMemo(
    () =>
      practice.map((w) => {
        const a = arena({ ...plan.setup, world: w })
        return a.follow(teacher(w)).trial
      }),
    [practice, plan],
  )
  const curve = result?.curve ?? history
  const log = result?.logs[(round - 1) * lesson.count + map]
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )
  function stop() {
    worker.current?.terminate()
    worker.current = null
    update(undefined)
    trace([])
  }
  function reset() {
    select(0)
    filter('new')
    teach(false)
    turn(1)
    tell('')
    fail('')
    pick(2)
  }
  function start() {
    if (worker.current || !access('training')) return
    reset()
    try {
      const w = new Worker12()
      worker.current = w
      update({ stage: '모델 준비', progress: 0 })
      w.onmessage = ({ data }) => {
        if (worker.current !== w) return
        if (data.update) {
          const u: Notice = data.update
          update(u)
          if (u.point) trace((list) => [...list, u.point!])
          return
        }
        stop()
        if (data.error) {
          fail(data.error)
          return
        }
        const report: OnlineReport = data.result
        complete(report)
        settings(false)
        const i = report.rows
          .slice(0, lesson.count)
          .findIndex((r) => !r.trials[0].success && r.trials[2].success)
        select(Math.max(0, i))
      }
      w.onerror = () => {
        if (worker.current === w) {
          stop()
          fail('실험을 실행할 수 없어요. Worker 지원을 확인하세요.')
        }
      }
      w.postMessage({ plan, lesson, base })
    } catch (e) {
      stop()
      fail((e as Error).message)
    }
  }
  function toggleLesson() {
    if (inspect) {
      teach(false)
      return
    }
    if (!id) changeModel(2)
    if (group !== 'new') {
      filter('new')
      select(0)
    }
    teach(true)
  }
  function chooseGroup(g: Split) {
    filter(g)
    select(0)
    teach(false)
  }
  function changeModel(i: number) {
    pick(i)
    tell('')
    if (i === 0) teach(false)
  }
  function outcome(t: NonNullable<typeof test>) {
    return t.success ? '배송 성공' : t.collision ? '충돌' : '이동 한도'
  }
  function option(text: string, k: 'rounds' | 'count' | 'lr', values: number[]) {
    return (
      <label>
        {text}
        <select
          aria-label={text}
          value={lesson[k]}
          onChange={(e) => {
            set({ ...lesson, [k]: +e.target.value })
            select(0)
          }}
        >
          {values.map((n) => (
            <option key={n} value={n}>
              {n}
              {k === 'lr' ? '' : k === 'rounds' ? '회' : '개'}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <main className="lab10 study11 online12">
      <div className="head10">
        <h1>
          <BrainCircuit />
          온라인 학습
        </h1>
        <button onClick={() => help(true)}>
          <BookOpen />
          실험 방법
        </button>
        <div className="flex10" />
        <button onClick={close}>
          <ArrowLeft />
          적응 실험실로
        </button>
      </div>
      <div className="layout11">
        <section className="sim10">
          <div className="top10">
            <MapPin />
            <b>{world.name}</b>
            {result ? (
              <div className="toggle12">
                <button aria-pressed={!inspect} onClick={() => teach(false)}>
                  자율 주행
                </button>
                <button
                  aria-pressed={inspect}
                  onClick={() => {
                    if (!inspect) toggleLesson()
                  }}
                >
                  학습 과정
                </button>
              </div>
            ) : (
              <strong>시범 미리보기</strong>
            )}
          </div>
          {inspect && log ? (
            <LessonView key={[round, map, id].join('-')} world={world} steps={log.steps[id - 1]} />
          ) : (
            <Stage
              cardinal
              setup={rig}
              frames={frames}
              trials={[]}
              training={false}
              manual={false}
              paused={paused || guide || !!progress}
              friendly={friendly}
              autoplay={!!test}
              name={
                test
                  ? letter[id] + ' · ' + outcome(test) + ' · ' + test.seconds.toFixed(1) + ' s'
                  : '교사 주행'
              }
            />
          )}
        </section>
        <section className="controls11">
          <div className="line10">
            <h2>{result ? '자율 배송 성적' : '학습 설계'}</h2>
            {previous && (
              <button
                disabled={!!progress}
                onClick={() => {
                  reset()
                  if (!result) set(previous.lesson)
                  settings(!!result)
                }}
              >
                <RefreshCw />
                {result ? '설정 변경' : '결과로 돌아가기'}
              </button>
            )}
          </div>
          {!result ? (
            <>
              <p>새로운 길을 배우면서 예전에 가던 길도 계속 기억할 수 있을까요?</p>
              <div className="seed12">
                <b>출발 모델　·　다중 지도 신경망</b>
                <small>
                  {base ? '현재 실험의 가중치 사용' : '실행할 때 현재 설정으로 훈련'}
                  <br />
                  지도 {counts.old}개 · 훈련 시드 {plan.options.seed} ·{' '}
                  {plan.setup.robot.frame?.count ?? 4}륜
                </small>
              </div>
              <fieldset disabled={!!progress}>
                <legend>교사와 함께 주행</legend>
                <div>
                  {option('적응 지도', 'count', [2, 4, 8])}
                  {option('연습 횟수', 'rounds', [4, 8, 16, 32])}
                </div>
                <div>
                  {option('학습률', 'lr', [0.01, 0.04, 0.1])}
                  <label>
                    적응 시드
                    <input
                      aria-label="적응 시드"
                      type="number"
                      min={0}
                      max={999999}
                      value={lesson.seed}
                      onChange={(e) =>
                        set({
                          ...lesson,
                          seed: Math.min(999999, Math.max(0, Math.floor(+e.target.value))),
                        })
                      }
                    />
                  </label>
                </div>
              </fieldset>
              <div className="arms12">
                {[
                  '가중치를 그대로 유지',
                  '한 번 이동할 때 새 시범을 두 번 학습',
                  '새 시범과 예전 시범을 한 번씩 학습',
                ].map((v, i) => (
                  <div key={v}>
                    <b style={{ color: colors[i] }}>
                      {letter[i]}　{arms[i]}
                    </b>
                    <small>{v}</small>
                  </div>
                ))}
              </div>
              <small>
                모든 연습을 마치면 따로 둔 지도 {counts.blind}개에서 교사 없이 시험합니다.
              </small>
            </>
          ) : (
            <>
              <div className="scores12">
                <div>
                  <b>모델</b>
                  {groups.map((g) => (
                    <span key={g}>{names[g]}</span>
                  ))}
                </div>
                {arms.map((s, i) => (
                  <button
                    key={s}
                    aria-label={s + ' 선택'}
                    aria-pressed={i === id}
                    onClick={() => changeModel(i)}
                  >
                    <b style={{ color: colors[i] }}>
                      {letter[i]}　{s}
                    </b>
                    {groups.map((g) => (
                      <span key={g}>
                        {wins(result.rows, g, i)}
                        <small>/{counts[g]}</small>
                      </span>
                    ))}
                  </button>
                ))}
              </div>
              <div className="line10">
                <b>{inspect ? '시범 기록' : '지도별 결과'}</b>
                {inspect ? (
                  <select
                    aria-label="시범 회차"
                    value={round}
                    onChange={(e) => turn(+e.target.value)}
                  >
                    {Array.from({ length: lesson.rounds }, (_, i) => (
                      <option value={i + 1} key={i}>
                        {i + 1}회차
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    aria-label="지도 묶음"
                    value={group}
                    onChange={(e) => chooseGroup(e.target.value as Split)}
                  >
                    {groups.map((g) => (
                      <option key={g} value={g}>
                        {names[g]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="maps12">
                {rows.map((r, i) => {
                  const t = r.trials[id]
                  return (
                    <button
                      key={i}
                      aria-pressed={map === i}
                      onClick={() => select(i)}
                      aria-label={r.world.name + ' ' + (inspect ? '시범' : outcome(t))}
                    >
                      {String(i + 1).padStart(2, '0')}
                      {!inspect &&
                        (t.success ? (
                          <Check className="ok12" />
                        ) : t.collision ? (
                          <X className="hit12" />
                        ) : (
                          <Clock3 />
                        ))}
                    </button>
                  )
                })}
              </div>
              {inspect ? (
                <p>
                  교사 방향은 민트색, 학습 전 로봇의 예측은 주황색입니다. 한 칸씩 이동하며 확률
                  변화를 살펴보세요.
                </p>
              ) : (
                <p>
                  학습 전에 성공한 기존 지도 중{' '}
                  <strong>
                    {
                      result.rows.filter(
                        (r) => r.group === 'old' && r.trials[0].success && !r.trials[id].success,
                      ).length
                    }
                    개
                  </strong>
                  에서 현재 모델이 실패했어요.
                </p>
              )}
              <div className="seed12">
                <b>
                  {arms[id]}　·　{(id ? result.updates : 0).toLocaleString('ko-KR')}회 추가 갱신
                </b>
                <small>
                  연습 {lesson.rounds}회 · 학습률 {lesson.lr} · 적응 시드 {lesson.seed}
                </small>
              </div>
              <div className="files11">
                <button
                  onClick={() => {
                    try {
                      tell(saveModel(result.models[id]) + ' 저장 완료')
                      fail('')
                    } catch (e) {
                      fail((e as Error).message)
                    }
                  }}
                >
                  <Save />
                  모델 저장
                </button>
                <button
                  onClick={() => {
                    if (access('export')) download('\uFEFF' + onlineCsv(result), 'online.csv')
                  }}
                >
                  <Download />
                  CSV
                </button>
                <button
                  onClick={() => {
                    if (access('export'))
                      download(
                        JSON.stringify({ format: 'robolab.online.v1', ...result }),
                        'online.json',
                      )
                  }}
                >
                  <Download />
                  JSON
                </button>
              </div>
            </>
          )}
          <div className="actions10" aria-live="polite">
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
            {progress ? (
              <>
                <div className="line10">
                  {progress.stage}
                  <button onClick={stop}>
                    <Square />
                    중지
                  </button>
                </div>
                <progress max={100} value={progress.progress} />
              </>
            ) : result ? (
              <button className="primary10" onClick={toggleLesson}>
                {inspect ? '자율 주행 비교' : '한 걸음씩 학습 과정 보기'}
                <ArrowRight />
              </button>
            ) : (
              <button className="primary10" onClick={start}>
                <Play />
                온라인 학습 시작
              </button>
            )}
          </div>
        </section>
        {curve.length ? (
          <Traces curve={curve} rounds={lesson.rounds} counts={counts} />
        ) : (
          <section className="matrix11 examples12">
            <div className="line10">
              <h2>새로 연습할 경로</h2>
              <small>상자 수령 후 깃발까지</small>
            </div>
            <div>
              {practice.map((w, i) => {
                const path = previews[i]
                return (
                  <button key={i} aria-pressed={i === map} onClick={() => select(i)}>
                    <svg viewBox="0 0 110 90" aria-label={w.name + ' 경로'} role="img">
                      {w.blocks.map((c) => (
                        <rect
                          key={c}
                          width="8"
                          height="8"
                          x={x(c) * 10 + 1}
                          y={z(c) * 10 + 1}
                          fill="#57687d"
                          rx="1"
                        />
                      ))}
                      <polyline
                        points={path.cells
                          .map((c) => [x(c) * 10 + 5, z(c) * 10 + 5].join(','))
                          .join(' ')}
                        fill="none"
                        stroke="#fb8543"
                        strokeWidth="2"
                      />
                      {[w.start, w.parcel, w.dock].map((c, j) => (
                        <circle
                          key={c}
                          cx={x(c) * 10 + 5}
                          cy={z(c) * 10 + 5}
                          r="4"
                          fill={['#ff6a28', '#ffca67', '#64f3cb'][j]}
                        />
                      ))}
                    </svg>
                    <span>
                      {w.name}　{path.moves.length}칸
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </div>
      {guide && (
        <Dialog title="온라인 학습 실험 방법" close={() => help(false)}>
          <div className="dialog10">
            <h3>한 걸음마다 신경망이 바뀝니다</h3>
            <p>
              여기서 온라인 학습은 관측이 들어올 때마다 바로 가중치를 고치는 학습법입니다. 전체
              지도를 아는 교사가 최단 경로를 따라갑니다. 로봇은 짐, 목표 방향, 네 방향의 거리로 다음
              행동을 예측한 후 교사가 택한 방향을 배웁니다.
            </p>
            <h3>출발점은 모두 같습니다</h3>
            <p>
              적응 실험실의 다중 지도 신경망을 복사해 A는 고정하고, B와 C는 이동마다 두 번
              학습합니다. C는 두 번째 학습에 기존 지도의 시범 한 건을 무작위로 뽑습니다. 학습 과정의
              확률은 같은 관측에서 갱신 전후로 계산한 신경망 출력입니다. 자율 주행에서는 가장 높은
              값의 방향으로 움직입니다.
            </p>
            <h3>어떤 길을 잊었을까요?</h3>
            <p>
              매 회차 기존 지도와 적응 지도에서 단독 주행을 합니다. 그래프의 위치를 바꿔 변화를
              확인하세요. 학습 전에는 성공했지만 학습 뒤 실패한 지도도 집계합니다. 주행 영상과
              성적표는 마지막 회차 기준입니다.
            </p>
            <h3>최종 시험</h3>
            <p>
              새로운 지도에서 가중치를 고정하고 시험합니다. 세 조건 모두 경로 탐색과 교사의 도움을
              끕니다. 같은 시험 지도를 여러 번 확인한 뒤 설정을 고쳤다면 적응 실험실의 평가 시드를
              바꿔 다시 측정하세요.
            </p>
          </div>
        </Dialog>
      )}
    </main>
  )
}
