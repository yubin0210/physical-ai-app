import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  CodeXml,
  Download,
  FolderOpen,
  Gauge,
  MapPin,
  Play,
  Save,
  Settings2,
  Square,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react'
import { Dialog } from '../Panels'
import { Editor } from '../program/Editor'
import type { RequestAccess } from '../platform/access'
import { Stage } from '../training/Viewer'
import { arena, labels, sameWorld, type Setup } from '../training/arena'
import { download, type Model } from '../training/store'
import {
  defaults,
  readPolicy,
  csv,
  type Snapshot,
  type Report,
  type Settings,
  type Entry,
} from './data'
import { execute, type Update } from './execute'
import linear from './perceptron.py?raw'
import q from './q.py?raw'
import explore from './explore.py?raw'
import './policy.css'
import { ControlLab } from '../control/ControlLab'

const examples = [
  ['퍼셉트론', linear],
  ['오프라인 Q 학습', q],
  ['방문 기록 탐색', explore],
  ['퍼셉트론 + 기억', linear.replace('PENALTY = 0', 'PENALTY = 10000')],
]
const draftKey = 'robolab.policy.draft.v1',
  bankKey = 'robolab.policy.bank.v1'
function draft() {
  try {
    return localStorage.getItem(draftKey) ?? linear
  } catch {
    return linear
  }
}
function library(): Entry[] {
  try {
    const entries = JSON.parse(localStorage.getItem(bankKey) ?? '[]')
    return entries.map((e: Entry) => ({
      name: String(e.name),
      snapshot: readPolicy(JSON.stringify(e.snapshot)),
    }))
  } catch {
    return []
  }
}
type Props = {
  setup: Setup
  references: Model[]
  paused: boolean
  friendly: boolean
  access: RequestAccess
  close: () => void
}
const titles = {
  guide: 'Python API 안내',
  settings: '실험 설정',
  files: 'Python 모델 보관함',
  save: 'Python 모델 저장',
}
const idle: Update = { label: '실행 대기', progress: 0, output: '', metrics: [] }

function Metric({ values }: { values: (number | null)[] }) {
  const list = values.filter((n) => n !== null)
  if (!list.length) return null
  const max = Math.max(...list),
    min = Math.min(...list)
  const xy = (i: number) => [
    3 + (i * 234) / Math.max(1, values.length - 1),
    32 - (28 * ((values[i] ?? min) - min)) / (max - min || 1),
  ]
  return (
    <div className="metric13">
      <span>
        학습 지표　{list[0].toFixed(3)} → {list.at(-1)!.toFixed(3)}
      </span>
      <svg viewBox="0 0 240 36" role="img" aria-label="회차별 학습 지표">
        {values.map((v, i) =>
          v === null ? null : (
            <g key={i}>
              {i > 0 && values[i - 1] !== null && (
                <path
                  d={`M${xy(i - 1)} L${xy(i)}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              )}
              <circle cx={xy(i)[0]} cy={xy(i)[1]} r="2" fill="currentColor">
                <title>
                  {i + 1}회 · {v}
                </title>
              </circle>
            </g>
          ),
        )}
      </svg>
    </div>
  )
}
function Results({
  result,
  selection,
  choose,
}: {
  result: Report
  selection: number[]
  choose: (a: number[]) => void
}) {
  const test = result.rows.filter((row) => row.group === 'test')
  const [held, filter] = useState(result.rows[selection[0]].group === 'test')
  return (
    <>
      <div className="line10">
        <h2>새 지도 성적</h2>
        <small>공통 평가 지도 {test.length}개</small>
      </div>
      <div className="compare13">
        {['내 Python', result.reference].map((name, id) => {
          const runs = test.map((r) => r.trials[id])
          const wins = runs.filter((r) => r.success)
          const avg = wins.length
            ? (wins.reduce((s, r) => s + r.seconds, 0) / wins.length).toFixed(1) + '초'
            : '—'
          return (
            <button
              key={id}
              aria-pressed={selection[1] === id}
              onClick={() => choose([selection[0], id])}
            >
              <b>{name}</b>
              <strong>
                {wins.length} / {test.length}
              </strong>
              <small>
                충돌 {runs.filter((t) => t.collision).length} · 성공 평균 {avg}
              </small>
            </button>
          )
        })}
      </div>
      <div className="split13">
        {[false, true].map((v, i) => (
          <button
            key={i}
            aria-pressed={held === v}
            onClick={() => {
              filter(v)
              choose([result.rows.findIndex((row) => (row.group === 'test') === v), selection[1]])
            }}
          >
            {v ? '새 지도' : '기준 · 훈련 지도'}
          </button>
        ))}
      </div>
      <div className="picks13">
        {result.rows.map((row, i) => {
          if ((row.group === 'test') !== held) return null
          const t = row.trials[selection[1]]
          const outcome = t.success ? '성공' : t.collision ? '충돌' : '한도'
          return (
            <button
              key={i}
              onClick={() => choose([i, selection[1]])}
              aria-pressed={selection[0] === i}
              title={row.world.name + ' · ' + outcome}
              aria-label={row.world.name + ' ' + outcome}
            >
              <span>
                {row.group === 'test' ? '시험' : row.group === 'current' ? '현재' : '훈련'}{' '}
                {row.group === 'test' ? test.indexOf(row) + 1 : i + 1}
              </span>
              <b className={t.success ? 'win10' : t.collision ? 'crash13' : ''}>{outcome}</b>
            </button>
          )
        })}
      </div>
    </>
  )
}

export function PolicyLab({ setup, references, paused, friendly, access, close }: Props) {
  const [continuous, switchMode] = useState(false)
  const [source, write] = useState(draft)
  const [settings, set] = useState<Settings>(defaults)
  const [ref, compare] = useState(-1)
  const [result, finish] = useState<Report>()
  const [snapshot, restore] = useState<Snapshot>()
  const [selection, select] = useState([0, 0])
  const [tick, time] = useState(0)
  const [busy, lock] = useState(false)
  const [status, update] = useState<Update>(idle)
  const [error, fail] = useState(''),
    [line, mark] = useState(0),
    [message, tell] = useState('')
  const [modal, open] = useState<keyof typeof titles | null>(null)
  const [bank, store] = useState(library),
    [name, title] = useState('')
  const [fileError, problem] = useState('')
  const job = useRef<ReturnType<typeof execute> | null>(null)
  const [pos, id] = selection
  const row = result?.rows[pos]
  const trial = row?.trials[id]
  const rig = useMemo(
    () => ({ robot: setup.robot, world: row?.world ?? setup.world }),
    [setup, row],
  )
  const playback = useMemo(() => {
    const a = arena(rig)
    const moves = trial?.moves ?? []
    const frames = a.replay(moves)
    let end = 0
    const steps = a.follow(moves).steps.map((e) => {
      end += Math.round(e.seconds * 10)
      return { end, obs: a.survey(e.state), action: e.action }
    })
    return { frames, steps, first: a.survey(a.first) }
  }, [rig, trial])
  const step = playback.steps.find((s) => tick < s.end) ?? playback.steps.at(-1)
  const obs = step?.obs ?? playback.first
  const reference = ref < references.length ? references[ref] : bank[ref - references.length]
  const changed =
    result &&
    (JSON.stringify(result.settings) !== JSON.stringify(settings) ||
      result.reference !== (reference?.name ?? '목표 방향 우선'))
  useEffect(
    () => () => {
      job.current?.stop()
      job.current = null
    },
    [],
  )
  useEffect(() => {
    try {
      if (source.length <= 24000) localStorage.setItem(draftKey, source)
    } catch {
      tell('코드 자동 저장에 실패했어요. 파일로 내려받으세요.')
    }
  }, [source])
  function dialog(next: keyof typeof titles | null) {
    problem('')
    open(next)
  }
  function clear() {
    finish(undefined)
    select([0, 0])
    fail('')
    mark(0)
    tell('')
    update(idle)
  }
  function edit(s: string) {
    if (s === source) return
    write(s)
    restore(undefined)
    clear()
  }
  function load(s: Snapshot) {
    clear()
    restore(s)
    write(s.source)
    dialog(null)
    tell('모델을 열었어요. 코드를 확인한 뒤 저장 모델 평가를 누르세요.')
  }
  function stop() {
    job.current?.stop()
    job.current = null
    lock(false)
    update(idle)
    tell('실행을 중지했어요.')
  }
  async function run(reuse = false) {
    if (busy || modal || job.current || !access('training')) return
    if (source.length > 24000 || !source.trim()) {
      fail('코드를 1~24,000자로 작성하세요.')
      return
    }
    clear()
    lock(true)
    update({ ...idle, label: 'Python 준비 중' })
    let task: ReturnType<typeof execute> | undefined
    try {
      task = execute(setup, settings, source, reference, reuse ? snapshot : undefined, (v) => {
        if (job.current === task) update(v)
      })
      job.current = task
      const r = await task.done
      if (job.current !== task) return
      restore(r.snapshot)
      finish(r)
      select([
        Math.max(
          0,
          r.rows.findIndex((v) => sameWorld(v.world, setup.world)),
        ),
        0,
      ])
      tell(
        reuse
          ? '저장 모델 평가 완료 · 추가 학습 없음'
          : r.snapshot.epochs
            ? '학습 및 평가 완료'
            : '규칙 주행 완료 · 학습 없음',
      )
    } catch (e) {
      if (!task || job.current === task) {
        lock(false)
        const err = e as Error & { line?: number; log?: string }
        mark(err.line ?? 0)
        fail([err.log, err.message].filter(Boolean).join('\n'))
        update({ ...idle, label: '실행 오류' })
      }
    } finally {
      if (!task || job.current === task) {
        job.current = null
        lock(false)
      }
    }
  }
  function persist(list: Entry[]) {
    try {
      if (list.length > 8) {
        problem('최대 8개까지 보관할 수 있어요.')
        return false
      }
      localStorage.setItem(bankKey, JSON.stringify(list))
      if (ref >= references.length) {
        const index = list.indexOf(bank[ref - references.length])
        compare(index < 0 ? -1 : references.length + index)
      }
      store(list)
      return true
    } catch {
      problem('저장 공간이 부족해요. JSON으로 내려받으세요.')
      return false
    }
  }
  function save() {
    if (!name.trim() || !snapshot) return
    if (bank.some((e) => e.name === name.trim())) {
      problem('다른 이름을 입력하세요.')
      return
    }
    if (persist([{ name: name.trim(), snapshot }, ...bank])) {
      dialog(null)
      tell(name.trim() + ' 저장 완료')
    }
  }
  function number(k: 'seed' | 'testSeed', s: string) {
    return (
      <label>
        {s}
        <input
          type="number"
          min="0"
          max="999999"
          value={settings[k]}
          onChange={(e) =>
            set({ ...settings, [k]: Math.max(0, Math.min(999999, Math.floor(+e.target.value))) })
          }
        />
      </label>
    )
  }
  function choice(k: 'epochs' | 'count' | 'tests', s: string, values: number[]) {
    return (
      <label>
        {s}
        <select
          aria-label={s}
          value={settings[k]}
          onChange={(e) => set({ ...settings, [k]: +e.target.value })}
        >
          {values.map((v) => (
            <option key={v} value={v}>
              {v}
              {k === 'epochs' ? '회' : '개'}
            </option>
          ))}
        </select>
      </label>
    )
  }
  if (continuous)
    return (
      <ControlLab
        setup={setup}
        paused={paused}
        friendly={friendly}
        access={access}
        close={() => switchMode(false)}
      />
    )
  const template = examples.findIndex(([, s]) => s === source)
  return (
    <main className="lab10 policy13">
      <div className="head10">
        <h1>
          <CodeXml />
          Python AI 연구실
        </h1>
        <button disabled={busy} onClick={() => dialog('guide')}>
          <BookOpen />
          API 안내
        </button>
        <div className="flex10" />
        <button className="launch11 open14" disabled={busy} onClick={() => switchMode(true)}>
          <Gauge />
          연속 제어
        </button>
        <button disabled={busy} onClick={() => dialog('files')}>
          <FolderOpen />
          Python 모델
        </button>
        <button onClick={close}>
          <ArrowLeft />
          훈련 스튜디오
        </button>
      </div>
      <div className="work13">
        <section className="code13">
          <div className="line10">
            <b>policy.py</b>
            <select
              aria-label="알고리즘 예제"
              disabled={busy}
              value={template}
              onChange={(e) => {
                const n = +e.target.value
                if (n >= 0 && (template >= 0 || confirm('편집 중인 코드를 예제로 교체할까요?')))
                  edit(examples[n][1])
              }}
            >
              <option disabled value={-1}>
                직접 작성
              </option>
              {examples.map(([v], i) => (
                <option key={i} value={i}>
                  {v}
                </option>
              ))}
            </select>
            <button
              aria-label="Python 코드 다운로드"
              title="Python 코드 다운로드"
              disabled={busy}
              onClick={() => download(source, 'policy.py')}
            >
              <Download />
            </button>
          </div>
          <div className="source13" inert={busy}>
            <Editor policy text={source} line={line} change={edit} run={() => run()} />
          </div>
          <div className="console13">
            <div className="line10">
              <b>
                <Terminal />
                실행 기록
              </b>
              <small>{status.label}</small>
            </div>
            {busy && <progress max={100} value={status.progress} />}
            {error ? (
              <pre role="alert">{error}</pre>
            ) : (
              <>
                <Metric values={status.metrics} />
                {status.output && (
                  <pre>{status.output.trim().split('\n').slice(-4).join('\n')}</pre>
                )}
                <p role="status">
                  {message ||
                    (!busy
                      ? 'Ctrl / ⌘ + Enter로 실행합니다. 코드 초안은 이 브라우저에 저장됩니다.'
                      : '')}
                </p>
              </>
            )}
          </div>
          <div className="run13">
            <button disabled={busy} onClick={() => dialog('settings')}>
              <Settings2 />
              실험 설정
            </button>
            {busy ? (
              <button className="primary10" onClick={stop}>
                <Square />
                실행 중지
              </button>
            ) : (
              <>
                {snapshot && <button onClick={() => run(true)}>저장 모델 평가</button>}
                <button className="primary10" onClick={() => run()}>
                  <Play />
                  {template === 2 ? '주행 평가' : '학습 및 평가'}
                </button>
              </>
            )}
          </div>
        </section>
        <section className="sim10">
          <div className="top10">
            <MapPin />
            <b>{rig.world.name}</b>
            <span>{setup.robot.frame?.count ?? 4}륜</span>
            <small>
              {row
                ? row.group === 'test'
                  ? '새 지도'
                  : row.group === 'current'
                    ? '현재 지도'
                    : '훈련 지도'
                : '기준 지도'}
            </small>
          </div>
          <Stage
            setup={rig}
            frames={playback.frames}
            trials={[]}
            manual={false}
            training={false}
            paused={paused || !!modal}
            autoplay={!!trial}
            friendly={friendly}
            cardinal={id === 0 || !!result?.referenceCardinal}
            onTick={time}
            name={
              trial
                ? (id === 0 ? 'Python' : '비교') +
                  ' · ' +
                  (trial.success ? '배송 성공' : trial.collision ? '충돌' : '이동 한도')
                : '주행 대기'
            }
          />
          <div className="tele13">
            <span>
              결정 위치{' '}
              <b>
                ({obs.cell % 11}, {Math.floor(obs.cell / 11)})
              </b>
            </span>
            <span>
              목표 차이{' '}
              <b>
                ({obs.dx}, {obs.dz})
              </b>
            </span>
            <span>
              정면 <b>{obs.front.toFixed(1)} m</b>
            </span>
            <span>
              행동 <b>{step ? labels[step.action] : '—'}</b>
            </span>
          </div>
        </section>
        <section className="results13">
          {result ? (
            <>
              <Results result={result} selection={selection} choose={select} />
              {changed && (
                <small>이전 설정의 결과입니다. 다시 실행하면 새 설정을 반영합니다.</small>
              )}
            </>
          ) : (
            <>
              <div className="line10">
                <h2>실험 조건</h2>
                <button disabled={busy} onClick={() => dialog('settings')}>
                  변경 <ChevronDown />
                </button>
              </div>
              <div className="summary13">
                <span>
                  훈련 지도
                  <b>{snapshot ? snapshot.maps.length : template === 2 ? 0 : settings.count}개</b>
                </span>
                <span>
                  학습 횟수
                  <b>{snapshot ? snapshot.epochs : template === 2 ? 0 : settings.epochs}회</b>
                </span>
                <span>
                  새 지도<b>{settings.tests}개</b>
                </span>
              </div>
              <p>
                비교 대상　<b>{reference?.name ?? '목표 방향 우선'}</b>
              </p>
              <p>
                평가 시드 {settings.testSeed} · 두 알고리즘이 같은 로봇으로 동일한 지도를
                주행합니다.
              </p>
            </>
          )}
          <div className="files13">
            <button
              disabled={!snapshot || busy}
              onClick={() => {
                title('알고리즘 ' + (bank.length + 1))
                dialog('save')
              }}
            >
              <Save />
              모델 저장
            </button>
            <button
              disabled={!snapshot || busy}
              onClick={() => snapshot && download(JSON.stringify(snapshot), 'python-model.json')}
            >
              <Download />
              JSON
            </button>
            <button
              disabled={!result || busy}
              onClick={() =>
                result && access('export') && download('\uFEFF' + csv(result), 'python-runs.csv')
              }
            >
              <Download />
              CSV
            </button>
          </div>
        </section>
      </div>
      {modal && (
        <Dialog title={titles[modal]} close={() => dialog(null)}>
          <div className="dialog10">
            {modal === 'guide' && (
              <>
                <h3>train(model, samples, epoch)</h3>
                <p>
                  한 회차에 한 번 호출합니다. epoch는 1부터 시작합니다. 빈 딕셔너리 model을 직접
                  갱신하고, 그래프에 표시할 숫자 또는 None을 반환하세요. train을 생략하면 주행만
                  평가합니다.
                </p>
                <p>
                  시범 경로의 각 위치에서 네 방향을 시험합니다. s.state와 s.next는 이동 전후 관측,
                  s.action은 방향, s.expert는 시범 여부입니다. s.reward, s.done, s.pickup,
                  s.success, s.collision, s.seconds도 사용할 수 있습니다.
                </p>
                <h3>act(obs, model, memory)</h3>
                <p>
                  북 0 · 동 1 · 남 2 · 서 3 중 하나를 정수로 반환합니다. 매 결정은 한 칸(3 m)
                  이동입니다. 평가하는 동안 model은 읽기 전용입니다. memory는 지도마다 새로 만드는
                  빈 딕셔너리입니다.
                </p>
                <p>
                  obs.x, obs.z는 오른쪽·아래로 커지는 좌표입니다. cell은 칸 번호, dir은 방위, dx와
                  dz는 목표까지의 차이, cargo는 상자 보유 여부입니다. obs.ranges는 차체 중심에서
                  북·동·남·서 순의 가상 거리(m)입니다. left, front, right는 실제 설계 위치를 반영한
                  시뮬레이션 센서입니다.
                </p>
                <h3>실행과 저장</h3>
                <p>
                  브라우저의 Python 표준 라이브러리를 사용합니다. 각 요청은 2초 이내에 끝나야
                  합니다. 모델은 문자열 키와 JSON으로 표현할 수 있는 값만 저장하세요. 저장 모델
                  평가는 현재 로봇에 저장된 가중치를 적용합니다. 신뢰하는 코드만 실행하세요.
                </p>
              </>
            )}
            {modal === 'settings' && (
              <>
                <p>
                  현재 지도를 포함해 훈련 지도를 만듭니다. 새 지도는 두 모델의 훈련 지도와 겹치지
                  않습니다.
                </p>
                <div className="options13">
                  {choice('count', '훈련 지도 수', [1, 4, 8, 16])}
                  {choice('epochs', '학습 횟수', [1, 4, 16, 32, 64])}
                  {number('seed', '훈련 시드')}
                  {number('testSeed', '평가 시드')}
                  {choice('tests', '평가 지도 수', [4, 8, 16])}
                </div>
                <label>
                  비교 대상
                  <select
                    aria-label="비교 대상"
                    value={ref}
                    onChange={(e) => compare(+e.target.value)}
                  >
                    <option value={-1}>목표 방향 우선</option>
                    {references.map((m, i) => (
                      <option key={i} value={i}>
                        {m.name}
                      </option>
                    ))}
                    {bank.map((entry, i) => (
                      <option key={'py' + i} value={references.length + i}>
                        Python · {entry.name}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  훈련 스튜디오 또는 Python 보관함에서 선택하세요. Python 모델을 선택하면 실행 시
                  해당 코드도 실행됩니다. 저장 모델 평가는 훈련 설정을 유지하고 평가 조건만
                  바꿉니다.
                </small>
                <button className="primary10" onClick={() => dialog(null)}>
                  완료
                </button>
              </>
            )}
            {modal === 'save' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  save()
                }}
              >
                <input
                  aria-label="Python 모델 이름"
                  maxLength={32}
                  value={name}
                  onChange={(e) => title(e.target.value)}
                />
                <button className="primary10">
                  <Check />
                  저장
                </button>
              </form>
            )}
            {modal === 'files' && (
              <>
                <p>
                  최대 8개까지 이 브라우저에 저장됩니다. 파일을 열면 현재 초안이 교체됩니다. 직접
                  작성했거나 신뢰하는 코드만 실행하세요.
                </p>
                <label className="import10">
                  <Upload />
                  Python 코드 또는 모델 불러오기
                  <input
                    aria-label="Python 파일"
                    type="file"
                    accept=".py,.json"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (!f) return
                      try {
                        if (f.size > 1000000) throw Error()
                        const text = await f.text()
                        if (f.name.toLowerCase().endsWith('.py')) {
                          if (!text.trim() || text.length > 24000) throw Error()
                          edit(text)
                          dialog(null)
                        } else load(readPolicy(text))
                      } catch {
                        problem('24,000자 이하의 .py 또는 Python AI 모델 JSON을 선택하세요.')
                      }
                    }}
                  />
                </label>
                {bank.map((e, i) => (
                  <div className="file10" key={i}>
                    <button onClick={() => load(e.snapshot)}>
                      <span>
                        {e.name}
                        <small>
                          {e.snapshot.epochs}회 · {e.snapshot.robot.frame?.count ?? 4}륜
                        </small>
                      </span>
                    </button>
                    <button
                      aria-label={e.name + ' 다운로드'}
                      onClick={() => download(JSON.stringify(e.snapshot), 'python-model.json')}
                    >
                      <Download />
                    </button>
                    <button
                      aria-label={e.name + ' 삭제'}
                      onClick={() => {
                        if (confirm(e.name + ' 모델을 삭제할까요?'))
                          persist(bank.filter((_, k) => k !== i))
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </>
            )}
            {fileError && <p role="alert">{fileError}</p>}
          </div>
        </Dialog>
      )}
    </main>
  )
}
