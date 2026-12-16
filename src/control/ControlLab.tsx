import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Download,
  Gauge,
  MapPin,
  Play,
  Square,
  Terminal,
  Upload,
  Box,
} from 'lucide-react'
import { Dialog } from '../Panels'
import { Editor } from '../program/Editor'
import type { RequestAccess } from '../platform/access'
import { Stage } from '../training/Viewer'
import type { Setup } from '../training/arena'
import { download } from '../training/store'
import { parseNetwork, rollout, traceCsv, type Trace } from './engine'
import { execute } from './run'
import sample from './controller.py?raw'
import weights from './torch.json?raw'
import kit from './kit.zip?url&inline'
import './control.css'

const modelKey = 'robolab.control14.model',
  codeKey = 'robolab.control14.code'
function savedModel() {
  try {
    const saved = localStorage.getItem(modelKey)
    if (saved) return parseNetwork(saved)
  } catch {}
  return parseNetwork(weights)
}
function savedCode() {
  try {
    return localStorage.getItem(codeKey) ?? sample
  } catch {
    return sample
  }
}
function outcome(trace: Trace) {
  const end = trace.frames.at(-1)!
  return end.delivered ? '배송 성공' : end.hit ? '충돌' : '시간 초과'
}

function Plot({
  trace,
  tick,
  jump,
  save,
}: {
  trace: Trace
  tick: number
  jump: (n: number) => void
  save: () => void
}) {
  const [turn, rotate] = useState(false)
  const { command, actual, end, min, max } = useMemo(() => {
    const command = trace.commands.map((c) => (turn ? c.turn : c.speed))
    const actual = trace.frames.map((s) => (turn ? s.rate : s.speed))
    const min = turn ? -180 : Math.min(0, Math.floor(Math.min(...actual, ...command)))
    return { command, actual, end: command.length, min, max: turn ? 180 : 3 }
  }, [trace, turn])
  const unit = turn ? '°/s' : 'm/s'
  const value = (v: number) => (v === undefined ? '—' : v.toFixed(turn ? 1 : 2))
  const x = (i: number) => (i / end) * 600,
    y = (v: number) => 5 + (90 * (max - v)) / (max - min)
  const lines = useMemo(() => {
    const points = (values: number[], hold: boolean) =>
      values.map((v, i) => x(i) + ',' + y(v) + (hold ? ' ' + x(i + 1) + ',' + y(v) : '')).join(' ')
    return (
      <>
        <polyline className="cmd14" points={points(command, true)} />
        <polyline className="actual14" points={points(actual, false)} />
      </>
    )
  }, [command, actual])
  return (
    <section className="results13">
      <div className="line10">
        <div className="split13">
          <button aria-pressed={!turn} onClick={() => rotate(false)}>
            속도
          </button>
          <button aria-pressed={turn} onClick={() => rotate(true)}>
            회전 속도
          </button>
        </div>
        <button onClick={save}>
          <Download />
          주행 CSV
        </button>
      </div>
      <div className="legend14">
        <span className="cmd14">명령 {value(command[tick])}</span>
        <span className="actual14">실제 {value(actual[tick])}</span>
        <span>{unit}</span>
        <b>{(tick / 10).toFixed(1)} s</b>
      </div>
      <div className="plot14">
        <span>{max}</span>
        <span>{min}</span>
        <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
          {[5, 27.5, 50, 72.5, 95].map((h) => (
            <path key={h} d={'M0 ' + h + 'H600'} stroke="var(--b-line)" />
          ))}
          {lines}
          <path d={'M' + x(tick) + ' 0v100'} stroke="var(--b-ink)" strokeDasharray="4 2" />
        </svg>
        <input
          type="range"
          aria-label="그래프 시간 이동"
          min="0"
          max={end}
          value={tick}
          onChange={(e) => jump(+e.target.value)}
        />
        <div>
          {[0, 0.25, 0.5, 0.75, 1].map((r) => (
            <span key={r}>{((r * end) / 10).toFixed(1)}s</span>
          ))}
        </div>
      </div>
    </section>
  )
}

type Props = {
  setup: Setup
  paused: boolean
  friendly: boolean
  access: RequestAccess
  close: () => void
}
export function ControlLab({ setup, paused, friendly, access, close }: Props) {
  const [source, edit] = useState(savedCode),
    [net, model] = useState(savedModel)
  const [custom, record] = useState<{ trace: Trace; source: string }>()
  const [selected, select] = useState(0),
    [tick, time] = useState(0),
    [jump, seek] = useState<{ tick: number }>()
  const [modal, dialog] = useState<'guide' | 'kit' | null>(null)
  const [busy, running] = useState(false),
    [error, fail] = useState(''),
    [line, mark] = useState(0)
  const [log, print] = useState('회전 계수 5.0을 바꿔 보고 경로 오차를 비교하세요.')
  const [persist, persisted] = useState(true)
  const uploader = useRef<HTMLInputElement>(null)
  const job = useRef<ReturnType<typeof execute> | null>(null)
  useEffect(
    () => () => {
      job.current?.stop()
      job.current = null
    },
    [],
  )
  useEffect(() => {
    try {
      localStorage.setItem(codeKey, source)
    } catch {
      persisted(false)
    }
  }, [source])
  const neural = useMemo(() => rollout(setup, net), [setup, net])
  const baseline = useMemo(() => rollout(setup), [setup])
  const traces = [neural, baseline, custom?.trace]
  const names = [net.name, '기준 제어기', '내 Python']
  const trace = traces[selected] ?? neural
  const pos = Math.min(tick, trace.commands.length)
  const obs = trace.sensors[pos]
  function choose(id: number) {
    if (id === selected) return
    time(0)
    seek(undefined)
    select(id)
  }
  function stop() {
    job.current?.stop()
    job.current = null
    running(false)
    print('실행을 중지했습니다.')
  }
  async function run() {
    if (job.current || busy || modal || !access('training')) return
    if (source.length > 24000) {
      fail('제어 코드는 24,000자 이내로 작성하세요.')
      return
    }
    running(true)
    mark(0)
    fail('')
    print('Python 준비 중…')
    const task = execute(setup, source, (t, out) =>
      print('주행 ' + (t / 10).toFixed(1) + '초\n' + out.trim().split('\n').slice(-3).join('\n')),
    )
    job.current = task
    try {
      const result = await task.done
      if (job.current === task) {
        record({ trace: result, source })
        choose(2)
        seek(undefined)
      }
    } catch (e) {
      if (job.current === task) {
        const err = e as Error & { line?: number }
        fail(err.message)
        mark(err.line ?? 0)
      }
    } finally {
      if (job.current === task) {
        job.current = null
        running(false)
      }
    }
  }
  function load(raw: string) {
    const net = parseNetwork(raw)
    model(net)
    choose(0)
    seek(undefined)
    fail('')
    mark(0)
    dialog(null)
    print(net.name + ' · ' + net.layers.map((l) => l.bias.length).join(' → ') + ' · 모델 평가 완료')
    try {
      localStorage.setItem(modelKey, raw)
    } catch {
      persisted(false)
    }
  }
  async function read(file: File) {
    try {
      if (file.size > 1000000) throw Error()
      load(await file.text())
    } catch {
      fail('모델을 읽을 수 없습니다. 1 MB 이하의 robolab.control.v1 JSON을 선택하세요.')
    }
  }
  return (
    <main className="lab10 policy13 control14">
      <div className="head10">
        <h1>
          <Gauge />
          연속 제어 실험실
        </h1>
        <button onClick={() => dialog('guide')}>
          <BookOpen />
          사용법
        </button>
        <div className="flex10" />
        <button
          className="launch11"
          disabled={busy}
          onClick={() => access('python') && dialog('kit')}
        >
          <Box />
          외부 학습
        </button>
        <button onClick={close}>
          <ArrowLeft />
          Python AI 연구실
        </button>
      </div>
      <div className="work13">
        <section className="code13">
          <div className="line10">
            <b>control.py</b>
            <button
              disabled={busy || source === sample}
              onClick={() => {
                if (confirm('현재 코드를 예제로 교체할까요?')) {
                  edit(sample)
                  fail('')
                  mark(0)
                }
              }}
            >
              예제 복원
            </button>
            <button
              aria-label="Python 코드 다운로드"
              onClick={() => download(source, 'control.py')}
            >
              <Download />
            </button>
          </div>
          <div className="source13" inert={busy}>
            <Editor
              control
              text={source}
              line={line}
              change={(s) => {
                edit(s)
                mark(0)
                fail('')
              }}
              run={run}
            />
          </div>
          <div className="console13">
            <div className="line10">
              <b>
                <Terminal />
                실행 기록
              </b>
              <small>
                {!persist
                  ? '저장 공간 확인 필요'
                  : busy
                    ? '실행 중'
                    : custom && custom.source !== source
                      ? '수정 전 결과 표시 중'
                      : '0.1초 간격'}
              </small>
            </div>
            {error ? <pre role="alert">{error}</pre> : <pre>{log}</pre>}
          </div>
          <div className="rows14">
            <div>
              <span>제어기 비교</span>
              <span>결과</span>
              <span>시간</span>
              <span>RMSE</span>
            </div>
            {traces.map((r, i) => (
              <button key={i} disabled={!r} aria-pressed={selected === i} onClick={() => choose(i)}>
                <strong>{names[i]}</strong>
                <span>{r ? outcome(r) : '실행 전'}</span>
                <span>{r ? (r.commands.length / 10).toFixed(1) + ' s' : '—'}</span>
                <span>{r ? r.rmse.toFixed(3) + ' m' : '—'}</span>
              </button>
            ))}
          </div>
          <div className="run13">
            <input
              type="file"
              ref={uploader}
              hidden
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void read(file)
              }}
            />
            <button disabled={busy} onClick={() => access('python') && uploader.current?.click()}>
              <Upload />
              모델 불러오기
            </button>
            {busy ? (
              <button className="primary10" onClick={stop}>
                <Square />
                실행 중지
              </button>
            ) : (
              <button className="primary10" onClick={run}>
                <Play />
                Python 실행
              </button>
            )}
          </div>
        </section>
        <section className="sim10">
          <div className="top10">
            <MapPin />
            <b>{setup.world.name}</b>
            <span>{setup.robot.frame?.count ?? 4}륜</span>
            <small>지도 기반 경유점 제공</small>
          </div>
          <Stage
            setup={setup}
            frames={trace.frames}
            training={false}
            trials={[]}
            manual={false}
            paused={paused || !!modal}
            autoplay
            friendly={friendly}
            onTick={time}
            jump={jump}
            name={(selected === 0 ? '신경망' : names[selected]) + ' · ' + outcome(trace)}
          />
          <div className="tele13">
            <span>
              경유점{' '}
              <b>
                {obs.index + 1}/{obs.waypoints}
              </b>
            </span>
            <span>
              남은 거리 <b>{obs.distance.toFixed(2)} m</b>
            </span>
            <span>
              각도 오차 <b>{obs.error.toFixed(1)}°</b>
            </span>
            <span>
              경로 오차 <b>{obs.cross.toFixed(3)} m</b>
            </span>
          </div>
        </section>
        <Plot
          trace={trace}
          tick={pos}
          jump={(tick) => seek({ tick })}
          save={() => access('export') && download(traceCsv(trace), 'trace.csv')}
        />
      </div>
      {modal && (
        <Dialog
          title={modal === 'guide' ? 'Python 연속 제어' : 'Gymnasium과 PyTorch'}
          close={() => dialog(null)}
        >
          <div className="dialog10">
            {modal === 'guide' ? (
              <>
                <h3>control(obs, memory)</h3>
                <p>
                  0.1초마다 목표 속도(−3~3 m/s)와 시계 방향 회전 속도(−180~180 °/s)를 반환하세요.
                  차체와 바퀴에 따라 실제 값이 달라집니다. memory는 실행 중 값을 보관하는
                  딕셔너리입니다.
                </p>
                <pre>return 1.5, 2 * obs.error</pre>
                <h3>어떻게 길을 찾나요?</h3>
                <p>
                  전체 지도에서 찾은 경로를 따라갑니다. obs.goal은 다음 경유점 좌표, obs.distance는
                  거리(m), obs.error는 방향 오차(°)입니다. obs.front, obs.left, obs.right는 센서
                  거리(m)입니다. obs.speed, angle, x, z, cargo, time, dt도 읽을 수 있습니다.
                </p>
                <h3>결과 비교</h3>
                <p>
                  제어기를 선택하고 그래프를 눌러 주행 시점을 바꿔 보세요. RMSE는 각 시점에서 경로
                  중심선까지의 수직 거리로 계산한 평균 제곱근 오차입니다. 충돌, 배송 완료, 240초
                  경과 시 종료하므로 성공 여부도 확인하세요.
                </p>
              </>
            ) : (
              <>
                <h3>1. 실험 환경 내려받기</h3>
                <p>
                  키트의 RoboLab-ML 폴더에 rig.json을 저장하세요. 현재 차체와 지도가 함께 들어
                  있습니다.
                </p>
                <div className="files13">
                  <a className="kit14" download="RoboLab-ML-V14.zip" href={kit}>
                    학습 키트 ZIP
                  </a>
                  <button
                    onClick={() =>
                      access('export') &&
                      download(
                        JSON.stringify({
                          format: 'robolab.rig.v1',
                          world: setup.world,
                          robot: setup.robot,
                        }),
                        'rig.json',
                      )
                    }
                  >
                    로봇·지도 JSON
                  </button>
                </div>
                <h3>2. 로컬에서 학습</h3>
                <p>
                  Node.js 24 이상과 Python 3.12를 권장합니다. research/CONTROL.md를 따라 패키지를
                  설치하고 가상 환경에서 실행하세요.
                </p>
                <pre>python research/train_control.py --rig rig.json --output controller.json</pre>
                <h3>3. 웹에서 평가</h3>
                <p>
                  모델 불러오기에서 controller.json을 여세요. 기본 신경망은 무작위 지도 20개의 시범
                  주행으로 경유점 추종을 배웠습니다. 은닉층에 tanh를 쓰는 RoboLab JSON만 지원합니다.
                </p>
                <div className="files13">
                  <button onClick={() => download(JSON.stringify(net), 'controller.json')}>
                    현재 모델 저장
                  </button>
                  <button onClick={() => load(weights)}>기본 모델 복원</button>
                </div>
              </>
            )}
          </div>
        </Dialog>
      )}
    </main>
  )
}
