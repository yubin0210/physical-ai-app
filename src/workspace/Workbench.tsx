import { useRef, useLayoutEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  Radar,
  ScanLine,
  Radio,
  CircleDot,
  Zap,
  RotateCcw,
  Layers,
  Smile,
  ScanEye,
  MapPin,
  ChevronDown,
  Download,
  Box,
  Play,
  Lock,
  Waypoints,
  SlidersHorizontal,
  PenTool,
} from 'lucide-react'
import { motors, sensors, wheels, type Build } from '../drive/physics'
import { type Design } from '../platform/delivery'
import { type Collection } from '../platform/project'
import { allowed, type RequestAccess, type Tier } from '../platform/access'
import type { Frame } from '../builder/frame'
import { studio } from './viewer'
import { compare, type Part, sameBuild, launchProject, buildFor } from './experiment'
import { beep } from '../sound'

export type Mode = 'guide' | 'build' | 'research'
export type Face = 'auto' | 'eyes' | 'optics'
type Props = {
  complete: (part: Part) => void
  curriculum: () => void
  db: Collection
  save: (db: Collection) => void
  design: Design
  setBuild: (b: Build) => void
  mode: Mode
  setMode: (mode: Mode) => void
  face: Face
  setFace: (face: Face) => void
  part: Part
  setPart: (part: Part) => void
  start: (next: Collection, tab: number) => void
  frame?: Frame
  openBuilder: () => void
  openCode: () => void
  openStudio: () => void
  tier: Tier
  access: RequestAccess
  sound: boolean
}
const modules = {
  sensor: {
    label: '센서',
    icon: Radar,
    items: sensors,
    notes: ['최대 1칸 감지', '최대 2칸 감지', '최대 4칸 감지'],
    question: '어디까지 보일까?',
    hint: '네 칸 앞의 벽을 미리 찾으려면 어떤 센서를 써야 할까요?',
    correct: 2,
    why: '라이다는 네 칸 앞까지 봐요. 벽에 가려진 곳은 볼 수 없어요.',
  },
  motor: {
    label: '모터',
    icon: Zap,
    items: motors,
    notes: ['90° 회전에 3점', '90° 회전에 5점', '90° 회전에 2점'],
    question: '코너를 돌아 볼까?',
    hint: '방향을 자주 바꾸는 미로에서 회전 비용이 가장 적은 모터를 골라 보세요.',
    correct: 2,
    why: '파워 모터는 한 번 돌 때 2점만 써요. 네 번 돌면 8점이에요.',
  },
  wheel: {
    label: '바퀴',
    icon: CircleDot,
    items: wheels,
    notes: ['이동 기본 비용 9점', '이동 기본 비용 11점', '이동 기본 비용 10점'],
    question: '어떤 바퀴가 유리할까?',
    hint: '평평한 배송 지도에서 한 칸을 움직일 때 기본 비용이 가장 적은 바퀴를 골라 보세요.',
    correct: 0,
    why: '평지에서는 스탠다드가 가장 경제적이에요. 경사로에서는 접지력도 살펴보세요.',
  },
}
const partKeys = Object.keys(modules) as Part[]
const sensorIcons = [ScanLine, Radio, Radar]
const two = (n: number) => String(n).padStart(2, '0')
export function Workbench({
  complete,
  curriculum,
  db,
  save,
  design,
  setBuild,
  mode,
  setMode,
  face,
  setFace,
  part,
  setPart,
  start,
  openCode,
  frame,
  openBuilder,
  openStudio,
  tier,
  access,
  sound,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof studio> | null>(null)
  const [split, explode] = useState(false)
  const [attempt, answer] = useState<number | null>(null)
  const [algorithm, choose] = useState<'sensor' | 'map'>('sensor')
  const [message, notify] = useState('')
  const project = db.projects[db.active]
  const world = project.world
  const spec = modules[part]
  const guide = mode === 'guide',
    research = mode === 'research'
  const idx = design[part]
  const friendly = face === 'eyes'
  const rows = compare(world, design, part, research ? algorithm : 'sensor')
  const max = Math.max(...rows.map((row) => row.cost))
  const best = rows.filter((r) => r.delivered).sort((a, b) => a.cost - b.cost)[0]
  const spread = best ? max - best.cost : 0
  const selected = rows[idx]
  const different = !sameBuild(project.robot, design)
  useLayoutEffect(() => {
    const v = studio(canvas.current!)
    scene.current = v
    return () => {
      v.dispose()
      scene.current = null
    }
  }, [])
  useLayoutEffect(() => {
    scene.current?.update(friendly, split, { ...design, frame }, design.suit)
  }, [friendly, split, design.sensor, design.motor, design.wheel, design.suit, frame])
  useLayoutEffect(() => {
    answer(null)
    notify('')
  }, [part, mode, db.active])
  function select(i: number) {
    if (!guide && part !== 'sensor' && i === 2 && !access('advancedPart')) return
    if (guide) {
      answer(i)
      if (i === spec.correct) complete(part)
      if (sound) beep(i === spec.correct ? [523, 659, 784] : [392, 330])
      if (part !== 'sensor' && i === 2 && !allowed(tier, 'advancedPart')) return
    }
    setBuild({ ...buildFor(design), [part]: i })
  }
  function go() {
    if ((design.wheel === 2 || design.motor === 2) && !access('advancedPart')) return
    if (db.active > 0 && db.active < 3 && !access('extraWorld')) return
    try {
      start(launchProject(db, design, research), research ? 2 : 1)
    } catch (e) {
      notify((e as Error).message)
    }
  }
  function csv() {
    if (!access('export')) return
    const data = [
      'strategy,wheel,motor,sensor,power,moves,turns,collisions,cost,delivered,actions',
      ...rows.map((row, i) => {
        const r = { ...design, [part]: i }
        return [
          row.mode,
          wheels[r.wheel].name,
          motors[r.motor].name,
          sensors[r.sensor].name,
          r.power,
          row.actions.length - row.collisions,
          row.turns,
          row.collisions,
          row.cost,
          row.delivered,
          row.actions,
        ].join(',')
      }),
    ].join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\uFEFF', data], { type: 'text/csv;charset=utf-8' }))
    a.download = 'RoboLab-' + part + '-' + algorithm + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const sub = partKeys.indexOf(part)
  const status = research ? '경로 분석' : guide ? '기초 실습' : '모듈 조립'
  return (
    <main className="bench">
      <div className="bench-heading">
        <div>
          <div className="b-kicker">
            {guide ? 'LEARN' : research ? 'RESEARCH' : 'STUDIO'} <span>/</span> PROJECT{' '}
            {two(db.active + 1)}
          </div>
          <h1>
            R-01 <em>Rover</em>
          </h1>
        </div>
        <div className="bench-links">
          {!guide && !research && (
            <button className="entry9" onClick={openBuilder}>
              <PenTool />
              로봇 설계
            </button>
          )}
          <label className="map-picker">
            <MapPin />
            <strong>{world.name}</strong>
            <ChevronDown />
            <select
              aria-label="배송 프로젝트"
              value={db.active}
              onChange={(e) => {
                const i = Number(e.target.value)
                if (i > 0 && i < 3 && !access('extraWorld')) return
                save({ ...db, active: i })
              }}
            >
              {db.projects.map((p, i) => (
                <option key={i} value={i}>
                  {two(i + 1)}　{p.world.name}
                </option>
              ))}
            </select>
          </label>
          <button className="b-run" onClick={go}>
            <Play fill="currentColor" />
            {research ? '기록 비교하기' : '배송 실습'}
          </button>
        </div>
      </div>
      <section className="workarea">
        <div className="model-view">
          <canvas
            ref={canvas}
            aria-label="3D 배송 로봇. 드래그 또는 좌우 방향키로 회전"
            tabIndex={0}
          />
          <div className="model-top">
            <span>
              <i />
              {design.name}　/　{frame ? frame.count + '륜 · Python용' : status}
            </span>
            <button aria-label="시점 복원" onClick={() => scene.current?.reset()}>
              <RotateCcw />
            </button>
          </div>
          <div className="model-bottom">
            <div className="switches">
              <button aria-pressed={friendly} onClick={() => setFace('eyes')}>
                <Smile />
                표정
              </button>
              <button aria-pressed={!friendly} onClick={() => setFace('optics')}>
                <ScanEye />
                렌즈
              </button>
            </div>
            <button aria-pressed={split} onClick={() => explode(!split)}>
              <Layers />
              {split ? '조립 보기' : '분해 보기'}
            </button>
          </div>
        </div>
        <div className="inspector">
          <div className="b-kicker">
            {research ? 'ANALYZE' : guide ? 'LEARN' : 'BUILD'} <span>/</span> {two(sub + 1)}
          </div>
          <h2>{guide ? spec.question : spec.label + (research ? ' 비용 비교' : ' 선택')}</h2>
          <p>
            {guide
              ? spec.hint
              : research
                ? '같은 지도와 출력에서 ' +
                  spec.label +
                  '만 바꾼 결과입니다. 비용이 낮을수록 효율적입니다.'
                : '부품을 바꾸며 센서 탐색으로 배송할 때의 이동 거리와 총비용을 확인하세요.'}
          </p>
          <div className="switches part-tabs">
            {partKeys.map((k) => {
              const item = modules[k]
              return (
                <button key={k} aria-pressed={part === k} onClick={() => setPart(k)}>
                  <item.icon />
                  {item.label}
                </button>
              )
            })}
          </div>
          {research && (
            <div className="algorithm">
              <Waypoints />
              경로 계산
              <select
                aria-label="경로 계산"
                value={algorithm}
                onChange={(e) => choose(e.target.value as 'sensor' | 'map')}
              >
                <option value="sensor">센서 탐색</option>
                <option value="map">전체 지도</option>
              </select>
            </div>
          )}
          <div className="part-rows">
            {spec.items.map((item, i) => {
              const Icon = part === 'sensor' ? sensorIcons[i] : spec.icon
              const row = rows[i]
              const on = guide ? attempt === i : idx === i
              const locked =
                part !== 'sensor' && i === 2 && !allowed(tier, 'advancedPart') && !guide
              return (
                <button
                  key={i}
                  aria-pressed={on}
                  onClick={() => select(i)}
                  className={research ? 'result-line' : 'part-row'}
                >
                  {!research && (
                    <span className="part-icon">
                      <Icon />
                    </span>
                  )}
                  <span>
                    {item.name}
                    <small>
                      {research
                        ? row.actions.length + '칸 · ' + row.turns + '회 회전'
                        : spec.notes[i]}
                    </small>
                  </span>
                  {locked ? (
                    <Lock />
                  ) : research ? (
                    <b>{row.delivered ? row.cost + '점' : '미완료'}</b>
                  ) : on ? (
                    <Check />
                  ) : null}
                  {research && <i style={{ width: (row.cost / max) * 100 + '%' }} />}
                </button>
              )
            })}
          </div>
          <div aria-live="polite">
            {guide ? (
              <p className="explain6">
                {attempt === null
                  ? '부품을 눌러 답을 골라 보세요.'
                  : attempt === spec.correct
                    ? '정답이에요! ' +
                      spec.why +
                      (part === 'motor' && !allowed(tier, 'advancedPart')
                        ? ' 파워 모터 장착은 Explorer부터 가능해요.'
                        : '')
                    : '한 번 더 생각해 봐요. ' + spec.notes[attempt] + '인 부품이에요.'}
              </p>
            ) : research ? (
              <p className="explain6">
                {!best
                  ? '완주한 조합이 없습니다. 전체 지도로 다시 실험하세요.'
                  : rows.some((row) => !row.delivered)
                    ? '완주한 조합 중 최소 비용은 ' + best.cost + '점입니다.'
                    : spread
                      ? spec.items[rows.indexOf(best)].name +
                        ' 선택 시 최대 ' +
                        spread +
                        '점을 절약합니다.'
                      : '세 부품의 총비용이 같습니다.'}
              </p>
            ) : (
              <div className="b-metrics">
                <div>
                  이동<b>{selected.actions.length}칸</b>
                </div>
                <div>
                  회전<b>{selected.turns}회</b>
                </div>
                <div>
                  총비용<b>{selected.delivered ? selected.cost + '점' : '미완료'}</b>
                </div>
              </div>
            )}
          </div>
          <button
            className="b-action"
            onClick={() => {
              if (guide && attempt === spec.correct && sub < 2) setPart(partKeys[sub + 1])
              else if (guide && attempt === spec.correct) curriculum()
              else if (research) csv()
              else setMode(guide ? 'build' : 'research')
            }}
          >
            {research ? (
              <>
                <Download />
                CSV 내보내기
              </>
            ) : (
              <>
                {guide
                  ? attempt === spec.correct
                    ? sub < 2
                      ? '다음 문제'
                      : '학습 과정으로'
                    : '설계로 이어가기'
                  : '실험 결과 비교'}
                <ArrowRight />
              </>
            )}
          </button>
          {message && <p role="alert">{message}</p>}
        </div>
      </section>
      <div className="bench-footer">
        <span>
          <Box />
          {wheels[design.wheel].name} · {motors[design.motor].name} · {sensors[design.sensor].name}{' '}
          · 출력 {design.power}%
        </span>
        <div>
          {different && (
            <button
              onClick={() => {
                if (
                  (project.robot.motor === 2 || project.robot.wheel === 2) &&
                  !access('advancedPart')
                )
                  return
                setBuild(buildFor(project.robot))
              }}
            >
              지도 부품 불러오기
            </button>
          )}
          <button onClick={() => (guide ? curriculum() : setMode('guide'))}>
            {guide ? '학습 과정' : '가이드'}
          </button>
          <button onClick={openCode}>Python 코딩</button>
          <button onClick={openStudio} aria-label="3D 스튜디오 열기">
            <SlidersHorizontal />
            3D 스튜디오
          </button>
        </div>
      </div>
    </main>
  )
}
