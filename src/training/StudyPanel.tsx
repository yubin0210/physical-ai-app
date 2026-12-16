import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  Clock3,
  Download,
  FlaskConical,
  MapPin,
  Play,
  RefreshCw,
  Save,
  Square,
  X,
} from 'lucide-react'
import { Dialog } from '../Panels'
import { type World, x, z, neighbor } from '../platform/delivery'
import type { RequestAccess } from '../platform/access'
import { arena, type Setup, type Trial } from './arena'
import { download, type Model } from './store'
import {
  design,
  initialOptions,
  variants,
  stats,
  studyCsv,
  type Options,
  type Report,
  type Update,
} from './study'
import Runner from './studyWorker.ts?worker&inline'
import { Stage } from './Viewer'
import './study.css'
import { OnlinePanel } from './OnlinePanel'
import type { OnlineReport } from './online'

const letters = ['A', 'B', 'C', 'D']
const explain = [
  '기준 지도 한 장의 최단 경로 시범을 반복해서 학습합니다.',
  '여러 지도의 시범을 섞습니다. A와 신경망 구조, 초기 가중치, 총 업데이트 횟수가 같습니다.',
  '발견한 벽을 기억하며 경로를 다시 계산합니다. 같은 길이의 후보 중 신경망 점수가 높은 방향을 고릅니다.',
  '신경망 없이 벽을 기억하고 경로를 계산합니다. 거리가 같으면 북·동·남·서 순서로 고릅니다.',
]
function outcome(t: Trial) {
  return t.success ? '배송 성공' : t.collision ? '충돌' : '이동 한도'
}
function Mini({ w }: { w: World }) {
  return (
    <svg viewBox="0 0 110 90" role="img" aria-label={w.name}>
      <rect width="110" height="90" rx="5" fill="#10161c" />
      {w.blocks.map((c) => (
        <rect
          key={c}
          x={x(c) * 10 + 1}
          y={z(c) * 10 + 1}
          width="8"
          height="8"
          rx="1.5"
          fill="#58697d"
        />
      ))}
      <circle cx={x(w.start) * 10 + 5} cy={z(w.start) * 10 + 5} r="4.5" fill="#ff7339" />
      <rect
        x={x(w.parcel) * 10 + 1}
        y={z(w.parcel) * 10 + 1}
        width="8"
        height="8"
        rx="1"
        fill="#ffbf54"
      />
      <circle cx={x(w.dock) * 10 + 5} cy={z(w.dock) * 10 + 5} r="4.5" fill="#58ecd2" />
    </svg>
  )
}
type Props = {
  setup: Setup
  worlds: World[]
  friendly: boolean
  paused: boolean
  access: RequestAccess
  report?: Report
  complete: (report: Report) => void
  close: () => void
  saveModel: (m: Model) => string
}
export function Study({
  setup,
  worlds,
  friendly,
  paused,
  access,
  report,
  complete,
  close,
  saveModel,
}: Props) {
  const [options, set] = useState(report?.plan.options ?? initialOptions)
  const [online, launch] = useState(false)
  const [onlineReport, record] = useState<OnlineReport>()
  const [progress, update] = useState<Update>()
  const [row, select] = useState(report ? 1 : 0)
  const [id, pick] = useState(2)
  const [group, filter] = useState('all')
  const [guide, help] = useState(false)
  const [editing, edit] = useState(!report)
  const [message, tell] = useState('')
  const [error, fail] = useState('')
  function showTrial(index: number) {
    select(index)
    if (window.innerWidth <= 815)
      document.querySelector('.study11 .sim10')?.scrollIntoView({ block: 'center' })
  }
  const worker = useRef<Worker | null>(null)
  const signature = JSON.stringify(worlds)
  const plan = useMemo(() => design(setup, worlds, options), [setup, signature, options])
  const result = !editing ? report : undefined
  const all = result?.rows ?? []
  const rows = all.filter((r) => (group === 'all' ? r.group !== 'original' : r.group === group))
  const current = all[row]
  const test = current?.trials[id]
  const preview = current?.world ?? [...plan.training, ...plan.fresh][row] ?? setup.world
  const rig = useMemo(() => ({ ...setup, world: preview }), [setup, preview])
  const { frames, discoveries } = useMemo(() => {
    const a = arena(rig)
    const moves = test?.moves ?? []
    const discoveries: { cell: number; tick: number }[] = []
    if (test && id >= 2) {
      let tick = 0
      const seen = new Set<number>()
      for (const e of a.follow(moves).steps) {
        a.survey(e.state).ranges.forEach((v, d) => {
          const cell = neighbor(e.state.cell, d)
          if (v < 2 && cell >= 0 && !seen.has(cell)) {
            seen.add(cell)
            discoveries.push({ cell, tick })
          }
        })
        tick += Math.round(e.seconds * 10)
      }
    }
    return { frames: a.replay(moves), discoveries }
  }, [rig, test, id])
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
  }
  function change(p: Partial<Options>) {
    record(undefined)
    set({ ...options, ...p })
    select(0)
    fail('')
    tell('')
  }
  function start(reuse: boolean) {
    if (worker.current || !access('training')) return
    const next = reuse ? { ...options, testSeed: (options.testSeed + 1) % 1000000 } : options
    fail('')
    tell('')
    try {
      const w = new Runner()
      worker.current = w
      update({ stage: '시뮬레이션 준비', progress: 0 })
      w.onmessage = ({ data }) => {
        if (worker.current !== w) return
        if (data.update) {
          update(data.update)
          return
        }
        stop()
        if (data.error) {
          fail(data.error)
          return
        }
        record(undefined)
        set(next)
        complete(data.result)
        edit(false)
        pick(2)
        filter(reuse ? 'generated' : 'all')
        select(reuse ? 1 + data.result.plan.reference.length : 1)
      }
      w.onerror = () => {
        if (worker.current === w) {
          stop()
          fail('실험을 실행하지 못했어요. 브라우저의 Worker 지원을 확인하세요.')
        }
      }
      w.postMessage({
        plan: reuse ? design(setup, worlds, next) : plan,
        models: reuse ? report?.models : undefined,
      })
    } catch (e) {
      stop()
      fail((e as Error).message)
    }
  }
  function reset() {
    if (result) {
      edit(true)
      select(0)
    } else if (report) {
      edit(false)
      select(1)
      record(undefined)
      set(report.plan.options)
      filter('all')
    }
    tell('')
    fail('')
  }
  function selectGroup(g: string) {
    const n = all.findIndex((r) => (g === 'all' ? r.group !== 'original' : r.group === g))
    if (n < 0) return
    filter(g)
    select(n)
  }
  function input(label: string, k: 'seed' | 'testSeed') {
    return (
      <label>
        {label}
        <input
          aria-label={label}
          type="number"
          min={0}
          max={999999}
          value={options[k]}
          onChange={(e) =>
            change({ [k]: Math.max(0, Math.min(999999, Math.floor(+e.target.value))) })
          }
        />
      </label>
    )
  }
  function choices(label: string, k: 'count' | 'tests' | 'density', list: number[]) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={options[k]}
          onChange={(e) => change({ [k]: +e.target.value })}
        >
          {list.map((n) => (
            <option key={n} value={n}>
              {n}개
            </option>
          ))}
        </select>
      </label>
    )
  }
  if (online)
    return (
      <OnlinePanel
        plan={plan}
        base={result?.models[1]}
        previous={onlineReport}
        complete={record}
        saveModel={saveModel}
        access={access}
        close={() => launch(false)}
        paused={paused}
        friendly={friendly}
      />
    )
  return (
    <main className="lab10 study11">
      <div className="head10">
        <h1>
          <FlaskConical />
          환경 적응 실험실
        </h1>
        <button onClick={() => help(true)}>
          <BookOpen />
          실험 방법
        </button>
        <div className="flex10" />
        <button className="launch11 link12" disabled={!!progress} onClick={() => launch(true)}>
          <FlaskConical />
          온라인 학습
        </button>
        <button onClick={close}>
          <ArrowLeft />
          훈련 스튜디오
        </button>
      </div>
      <div className="layout11">
        <section className="sim10">
          <div className="top10">
            <label>
              <MapPin />
              <b>{preview.name}</b>
              <ChevronDown />
              <select
                aria-label="재생 지도"
                value={row}
                onChange={(e) => {
                  const index = +e.target.value
                  if (result) filter(all[index].group === 'original' ? 'original' : 'all')
                  select(index)
                }}
              >
                {(result ? all.map((r) => r.world) : [...plan.training, ...plan.fresh]).map(
                  (w, i) => (
                    <option key={i} value={i}>
                      {w.name}
                    </option>
                  ),
                )}
              </select>
            </label>
            <span>
              {setup.robot.frame?.count ?? 4}륜　/　{preview.blocks.length}개 벽
            </span>
            <strong>
              {test
                ? letters[id] + ' · ' + variants[id]
                : row < options.count
                  ? '훈련 환경'
                  : '평가 환경'}
            </strong>
          </div>
          <Stage
            cardinal
            setup={rig}
            frames={frames}
            trials={[]}
            training={false}
            manual={false}
            paused={paused || guide}
            friendly={friendly}
            autoplay={!!test}
            name={test ? outcome(test) + ' · ' + test.seconds.toFixed(1) + ' s' : '지도 미리보기'}
            discoveries={test && id >= 2 ? discoveries : undefined}
          />
        </section>
        <section className="controls11">
          <div className="line10">
            <h2>{result ? '배송 성공률' : '실험 설계'}</h2>
            {report && (
              <button disabled={!!progress} onClick={reset}>
                <RefreshCw />
                {result ? '설정 변경' : '결과로 돌아가기'}
              </button>
            )}
          </div>
          {result ? (
            <div className="results11">
              <select
                aria-label="평가 집합"
                value={group}
                onChange={(e) => selectGroup(e.target.value)}
              >
                <option value="all">전체 새 지도 · {all.length - 1}개</option>
                <option value="generated">자동 생성 지도 · {options.tests}개</option>
                {!!plan.reference.length && (
                  <option value="reference">보유·변형 지도 · {plan.reference.length}개</option>
                )}
                <option value="original">기준 훈련 지도 · 1개</option>
              </select>
              {variants.map((v, i) => {
                const s = stats(rows, i)
                return (
                  <button
                    key={v}
                    aria-pressed={id === i}
                    onClick={() => {
                      pick(i)
                      tell('')
                    }}
                  >
                    <span>
                      <b>
                        {letters[i]}　{v}
                      </b>
                      <strong>{s.rate.toFixed(1)}%</strong>
                    </span>
                    <i>
                      <i style={{ width: s.rate + '%' }} />
                    </i>
                    <span>
                      성공 {s.wins}/{rows.length} · 충돌 {s.collisions}
                      <span>
                        성공 평균 {s.seconds === null ? '—' : s.seconds.toFixed(1) + ' s'}
                      </span>
                    </span>
                  </button>
                )
              })}
              <p>{explain[id]}</p>
              <small>
                훈련 {options.count}개 · 시드 {options.seed}　/　평가 시드 {options.testSeed}
                <br />
                A·B 각각 가중치 {result.updates.toLocaleString('ko-KR')}회 갱신
              </small>
              <div className="files11">
                <button
                  disabled={id === 3 || !!progress}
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
                  disabled={!!progress}
                  onClick={() => {
                    if (access('export')) download('\uFEFF' + studyCsv(result), 'adaptation.csv')
                  }}
                >
                  <Download />
                  CSV
                </button>
                <button
                  disabled={!!progress}
                  onClick={() => {
                    if (access('export'))
                      download(
                        JSON.stringify({ format: 'robolab.study.v1', ...result }),
                        'experiment.json',
                      )
                  }}
                >
                  <Download />
                  JSON
                </button>
              </div>
            </div>
          ) : (
            <>
              <p>
                지도 한 장을 반복해서 배운 로봇과 여러 지도를 배운 로봇을 처음 보는 길에서 비교해
                보세요.
              </p>
              <fieldset disabled={!!progress}>
                <legend>01　시범 학습</legend>
                <small>{setup.world.name} 포함 · 신경망 2개 · 각 128회 학습</small>
                <div>
                  {choices('훈련 지도', 'count', [4, 8, 16, 32])}
                  {input('훈련 시드', 'seed')}
                </div>
              </fieldset>
              <fieldset disabled={!!progress}>
                <legend>02　새 환경 평가</legend>
                <small>
                  보유·변형 지도 {plan.reference.length}개와 자동 생성 지도 {options.tests}개
                </small>
                <div>
                  {choices('생성 지도', 'tests', [6, 12, 24, 48])}
                  {input('평가 시드', 'testSeed')}
                </div>
                <div>
                  {choices('생성 지도당 벽', 'density', [14, 20, 26, 32, 38])}
                  <span>
                    <b>{plan.reference.length + plan.fresh.length}</b>개 지도 × 4조건
                  </span>
                </div>
              </fieldset>
              <div className="conditions11">
                <h3>비교 조건</h3>
                {variants.map((v, i) => (
                  <span key={v}>
                    <code>{letters[i]}</code>
                    {v}
                  </span>
                ))}
              </div>
            </>
          )}
          <div className="actions10" aria-live="polite">
            {message && <p role="status">{message}</p>}
            {error && <p role="alert">{error}</p>}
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
            ) : (
              <button className="primary10" onClick={() => start(!!result)}>
                <Play />
                {result ? '새 평가 시드로 다시 검증' : '실험 시작'}
              </button>
            )}
            {result && <small>가중치를 고정하고 생성 지도만 바꿉니다.</small>}
          </div>
        </section>
        {result ? (
          <section className="matrix11">
            <div className="line10">
              <h2>지도별 주행</h2>
              <small>
                <Check />
                성공 <X />
                충돌 <Clock3 />
                한도
              </small>
            </div>
            <div className="cells11">
              <div>
                <b>조건</b>
                {rows.map((r) => (
                  <button
                    title={r.world.name}
                    key={all.indexOf(r)}
                    aria-pressed={r === current}
                    onClick={() => showTrial(all.indexOf(r))}
                  >
                    {String(all.indexOf(r)).padStart(2, '0')}
                  </button>
                ))}
              </div>
              {variants.map((v, i) => (
                <div key={i}>
                  <b>{letters[i]}</b>
                  {rows.map((r) => {
                    const t = r.trials[i]
                    const label = v + ' · ' + r.world.name + ' · ' + outcome(t)
                    return (
                      <button
                        key={all.indexOf(r)}
                        title={label}
                        aria-label={label}
                        className={t.success ? 'win' : t.collision ? 'hit' : 'limit'}
                        aria-pressed={r === current && id === i}
                        onClick={() => {
                          showTrial(all.indexOf(r))
                          pick(i)
                          tell('')
                        }}
                      >
                        {t.success ? <Check /> : t.collision ? <X /> : <Clock3 />}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
            {current && test && (
              <p>
                <b>
                  {String(row).padStart(2, '0')}　{current.world.name}
                </b>{' '}
                · {outcome(test)} · 이동 {test.moves.length}회 / 최단 {current.optimal}칸{' '}
                {id >= 2 ? ' · 발견한 벽 ' + discoveries.length + '개' : ''}
              </p>
            )}
          </section>
        ) : (
          <section className="matrix11">
            <div className="line10">
              <h2>지도 미리보기</h2>
              <small>지도를 눌러 주행 환경을 살펴보세요.</small>
            </div>
            {[plan.training, plan.fresh].map((list, k) => (
              <div className="strip11" key={k}>
                <b>
                  {k ? '평가' : '훈련'}
                  <small>{list.length}개</small>
                </b>
                <div>
                  {list.map((w, i) => {
                    const idx = i + (k ? plan.training.length : 0)
                    return (
                      <button
                        key={i}
                        aria-label={w.name + ' 미리보기'}
                        aria-pressed={row === idx}
                        onClick={() => showTrial(idx)}
                      >
                        <Mini w={w} />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
      {guide && (
        <Dialog title="실험 방법" close={() => help(false)}>
          <div className="dialog10">
            <h3>지도 수와 경로 기억을 따로 비교하세요.</h3>
            {variants.map((v, i) => (
              <p key={v}>
                <b>
                  {letters[i]}　{v}
                </b>
                <br />
                {explain[i]}
              </p>
            ))}
            <h3>어떤 정보를 사용하나요?</h3>
            <p>
              목표까지의 가로·세로 차이와 짐의 유무, 차체 중앙의 가상 센서로 측정한 동서남북 거리를
              사용합니다. 기존 센서의 측정 범위를 쓰며 장착 각도는 적용하지 않습니다. C와 D는 현재
              위치를 알고, 바로 옆에서 감지한 벽만 매 주행 동안 기억합니다. 경로 보기에서 새로
              발견한 벽을 확인하세요.
            </p>
            <h3>결과를 읽는 법</h3>
            <p>
              기준 지도와 새 지도를 구분합니다. 첫 충돌, 96회 이동 또는 240초 한도에 종료하며 평균
              시간은 성공한 주행만 포함합니다. 보유·변형 지도는 기준 지도의 좌우·상하 반전과 180°
              회전을 포함합니다. 시드를 바꿔 다른 지도에서도 재현되는지 확인하세요.
            </p>
            <p>
              모델 저장은 선택한 신경망을 훈련 스튜디오 보관함에 추가합니다. 실험 화면을 벗어나기
              전에 필요한 결과는 CSV 또는 전체 실험 JSON으로 내려받으세요.
            </p>
          </div>
        </Dialog>
      )}
    </main>
  )
}
