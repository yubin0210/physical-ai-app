import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  Gamepad2,
  Layers,
  RotateCcw,
  Orbit,
  Boxes,
  Flag,
  MapPin,
  FlaskConical,
  GraduationCap,
  Route,
  FolderOpen,
  Settings2,
  BookOpen,
  FileDown,
  Copy,
  Pencil,
  Trash2,
} from 'lucide-react'
import { studio } from './viewer'
import { plans, type Tier, type RequestAccess } from '../platform/access'
import { type Design, createProject } from '../platform/delivery'
import { type Collection, download, removeProject } from '../platform/project'
import { Dialog } from '../Panels'
import { all } from '../Hub'
import { motors, sensors, wheels } from '../drive/physics'
import type { Machine } from '../builder/frame'
import { tools, type Navigate, type Tool, type Hub } from './Shell'
import type { Mode } from './Workbench'
import type { Part } from './experiment'
export type Last = Tool | Mode
type Props = {
  page: Hub
  go: Navigate
  launch: (t: Tool) => void
  open: (target: 'tools' | 'plans') => void
  design: Design & Machine
  db: Collection
  save: (db: Collection) => void
  tier: Tier
  access: RequestAccess
  lessons: Part[]
  done: number[]
  xp: number
  last: Last | null
  visit: (i: number) => void
  guide: (part: Part) => void
  project: (i: number, tab: number) => void
}
const steps = [
  ['sensor', '센서의 감지 범위'],
  ['motor', '모터와 회전 비용'],
  ['wheel', '바퀴와 이동 비용'],
] as const
const parts = ['센서', '모터', '바퀴']
const pad = (i: number) => String(i).padStart(2, '0')
const destinations = [
  {
    name: '로봇 설계',
    desc: '차체와 바퀴, 센서를 배치하고 Python으로 주행하세요.',
    icon: Boxes,
    id: 'builder',
  },
  { name: '주행 챌린지', desc: '직접 운전하고 AI와 겨뤄 보세요.', icon: Flag, id: 'ai' },
  { name: '경로 분석', desc: '알고리즘별 주행 비용을 비교하세요.', icon: Route, id: 'research' },
] as const
function Interactive({ design }: { design: Design & Machine }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof studio> | null>(null)
  const [split, setSplit] = useState(false)
  useLayoutEffect(() => {
    const v = studio(ref.current!)
    view.current = v
    return () => {
      v.dispose()
      view.current = null
    }
  }, [])
  useLayoutEffect(() => view.current?.update(false, split, design, design.suit), [split, design])
  return (
    <div className="live7">
      <canvas ref={ref} tabIndex={0} aria-label="R-01 로버. 드래그 또는 좌우 방향키로 회전" />
      <div>
        <button aria-label="시점 복원" onClick={() => view.current?.reset()}>
          <RotateCcw />
        </button>
        <button onClick={() => setSplit(!split)}>
          <Layers />
          {split ? '조립 보기' : '분해 보기'}
        </button>
      </div>
    </div>
  )
}
function Hero({
  go,
  design,
  last,
  resume,
  personal = false,
}: {
  go: Navigate
  design: Design & Machine
  last: Last | null
  resume: () => void
  personal?: boolean
}) {
  const [live, preview] = useState(personal)
  const lastName =
    last === 'guide'
      ? '부품 기초 실습'
      : last === 'build'
        ? 'R-01 로버 설계'
        : last === 'research'
          ? '배송 경로 분석'
          : tools.find((t) => t.id === last)?.title
  return (
    <section className={'hero7' + (live ? ' showing7' : '') + (personal ? ' personal7' : '')}>
      {live && <Interactive design={design} />}
      <div className="wrap7">
        <div className="hero-text7">
          <div className="kicker7">
            {personal ? (last ? 'MY LAB / 최근 실습' : 'MY LAB') : 'PHYSICAL AI LAB'}
          </div>
          <h1>
            {personal ? (
              lastName || '내 연구실'
            ) : (
              <>
                로봇을 설계하고
                <br />
                AI로 움직이세요<span>.</span>
              </>
            )}
          </h1>
          <p>
            {personal ? (
              <>
                {design.name} · {wheels[design.wheel].name} · {motors[design.motor].name}
                <br />
                {sensors[design.sensor].name} · 출력 {design.power}%
              </>
            ) : (
              <>
                3D 로봇 조립부터 자율주행, 강화학습까지.
                <br />
                브라우저에서 직접 실험하며 피지컬 AI를 배워보세요.
              </>
            )}
          </p>
          <div className="hero-actions7">
            <button className="primary7" onClick={live && !personal ? () => go('builder') : resume}>
              {live && !personal
                ? '설계 시작하기'
                : last
                  ? '이어서 실습하기'
                  : personal
                    ? '첫 수업 시작하기'
                    : '무료로 시작하기'}
              <ArrowRight />
            </button>
            {personal ? (
              <button onClick={() => go('builder')}>
                <Settings2 />
                설계 열기
              </button>
            ) : (
              <button onClick={() => preview(!live)}>
                {live ? (
                  <>
                    <RotateCcw />
                    원래 보기
                  </>
                ) : (
                  <>
                    <Box />
                    3D로 보기
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
      {!live && (
        <button className="caption7" onClick={() => preview(true)}>
          <Orbit />
          R-01 <span>ROVER</span>
        </button>
      )}
    </section>
  )
}
function Explore({ go, launch, open }: Props) {
  return (
    <section className="wrap7 block7">
      <div className="heading7">
        <h2>실습 둘러보기</h2>
        <button onClick={() => open('tools')}>
          전체 실습
          <ChevronRight />
        </button>
      </div>
      <div className="tiles7">
        {destinations.map(({ id, icon: Icon, name, desc }, i) => (
          <button className="tile7" key={id} onClick={() => (id === 'ai' ? launch(id) : go(id))}>
            <span className={'scene7 scene7-' + i} />
            <span className="tile-line7">
              <Icon />
              {name}
              <ArrowUpRight />
            </span>
            <span className="tile-note7">{desc}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
function PricingSection({ open, tier }: Props) {
  return (
    <section className="block7 wrap7">
      <div className="heading7">
        <h2>요금제</h2>
        <button onClick={() => open('plans')}>
          등급별 체험
          <ChevronRight />
        </button>
      </div>
      <div className="pricing7">
        {plans.slice(0, 4).map((p) => (
          <button key={p.id} onClick={() => open('plans')}>
            <strong>
              {p.name}
              {tier === p.id && <Check />}
            </strong>
            <b>{p.price ? '월 ' + p.price.toLocaleString('ko-KR') + '원' : '무료'}</b>
            <span>{p.description}</span>
          </button>
        ))}
      </div>
      <p className="notice7">
        제안 요금으로 결제 없이 전 기능을 체험할 수 있습니다. 학교 및 기업용 요금제는 준비 중입니다.
      </p>
    </section>
  )
}
function Curriculum({ go, done, lessons, guide, visit, page }: Props) {
  const completed = done.length + lessons.length
  const [chapter, choose] = useState(() =>
    lessons.length < 3
      ? 0
      : ([1, 2, 3].find((i) => [0, 1, 2].some((j) => !done.includes((i - 1) * 3 + j))) ?? 0),
  )
  const full = page === 'learn'
  const titles = ['로봇 부품 기초', '블록 프로그래밍', '센서와 모방학습', '강화학습']
  const units = [
    ...steps.map(([id, title], i) => ({
      title,
      desc: 'R-01 ' + parts[i] + ' 선택 실습',
      complete: lessons.includes(id),
      start: () => guide(id),
    })),
    ...all.map((m, i) => ({
      title: m.title,
      desc: m.concept,
      complete: done.includes(i),
      start: () => visit(i),
    })),
  ]
  const next = units.find((u) => !u.complete)
  return (
    <section className="block7 wrap7">
      {full ? (
        <>
          <div className="kicker7">LEARN</div>
          <h1>학습 과정</h1>
          <p className="intro7">
            로봇 부품을 고르는 방법부터 보상을 설계하는 방법까지, 12개 실습을 순서대로 따라가세요.
          </p>
        </>
      ) : null}
      <div className="heading7">
        <h2>{full ? '나의 학습 진도' : '단계별 학습 과정'}</h2>
        {!full ? (
          <button onClick={() => go('learn')}>
            모든 과정
            <ChevronRight />
          </button>
        ) : (
          <b>
            {completed} / {units.length} 완료
          </b>
        )}
      </div>
      <div className="curriculum7">
        <div className="chapters7">
          {titles.map((title, i) => (
            <button key={title} aria-pressed={chapter === i} onClick={() => choose(i)}>
              <span>{pad(i + 1)}</span>
              {title}
              <small>{units.slice(i * 3, i * 3 + 3).filter((u) => u.complete).length}/3</small>
            </button>
          ))}
        </div>
        <div className="units7">
          {units.slice(chapter * 3, chapter * 3 + 3).map((u, i) => (
            <button key={u.title} onClick={u.start}>
              {u.complete ? <Check className="done7" /> : <BookOpen />}
              <span>
                <small>
                  {pad(chapter * 3 + i + 1)}　{u.desc}
                </small>
                {u.title}
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      </div>
      {full && next && (
        <button className="primary7" onClick={next.start}>
          다음 실습 시작
          <ArrowRight />
        </button>
      )}
    </section>
  )
}
function Challenge({ visit, done }: Props) {
  const week = Math.floor((Date.now() - Date.UTC(2026, 0, 5)) / (7 * 86400000))
  const weekly = ((week % 9) + 9) % 9
  return (
    <div className="challenge7">
      <div>
        <small>이번 주 추천 도전　/　미션 {pad(weekly + 1)}</small>
        <h2>{all[weekly].title}</h2>
        <p>{all[weekly].concept}</p>
        <button className="primary7" onClick={() => visit(weekly)}>
          {done.includes(weekly) ? '다시 도전' : '도전하기'}
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
function Play(props: Props) {
  const { launch } = props
  return (
    <section className="block7 wrap7">
      <div className="kicker7">PLAY</div>
      <h1>플레이</h1>
      <Challenge {...props} />
      <div className="heading7">
        <h2>게임 선택</h2>
      </div>
      <div className="play-grid7">
        {tools.slice(0, 6).map(({ id, title, Icon, note }) => (
          <button key={id} onClick={() => launch(id)}>
            <Icon />
            <span>
              {title}
              <small>{note}</small>
            </span>
            <ArrowUpRight />
          </button>
        ))}
      </div>
    </section>
  )
}
function Projects({ db, save, project, launch, access }: Props) {
  const [q, search] = useState(''),
    [notice, warn] = useState('')
  const [editing, edit] = useState<number | null>(null)
  const [name, rename] = useState('')
  function renameProject() {
    if (editing === null || !name.trim()) return
    const projects = db.projects.map((item, j) =>
      j === editing ? { ...item, world: { ...item.world, name: name.trim() } } : item,
    )
    save({ ...db, projects })
    edit(null)
    search('')
    warn('프로젝트 이름을 변경했습니다.')
  }
  const rows = db.projects
    .map((p, i) => ({ p, i }))
    .filter(({ p }) =>
      (p.world.name + ' ' + p.robot.name).toLowerCase().includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.i === db.active) - Number(a.i === db.active) || b.i - a.i)
  function duplicate(i: number) {
    if (i > 0 && i < 3 && !access('extraWorld')) return
    if (!access('editor')) return
    if (db.projects.length >= 24) {
      warn('캠퍼스의 내 프로젝트에서 기존 사본을 정리해 주세요.')
      return
    }
    const { world, robot } = db.projects[i]
    const name =
      Array.from(world.name).slice(0, 24).join('') + ' 복사본 ' + (db.projects.length + 1)
    save({
      ...db,
      active: db.projects.length,
      projects: [...db.projects, createProject({ ...world, name }, robot)],
    })
    search('')
    warn('새 사본에 설계를 복사했습니다. 주행 기록은 원본에 남아 있습니다.')
  }
  return (
    <section className="wrap7 block7">
      <div className="heading7">
        <h2>배송 프로젝트</h2>
        <button onClick={() => launch('garage')}>
          내 로봇 관리
          <ChevronRight />
        </button>
      </div>
      <input
        className="search7"
        type="search"
        aria-label="프로젝트 검색"
        placeholder="지도 또는 로봇 이름으로 검색"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {notice && <p role="status">{notice}</p>}
      {!rows.length && <p>일치하는 프로젝트가 없습니다.</p>}
      {rows.map(({ p, i }) => (
        <div className="file7" key={i}>
          <button onClick={() => project(i, 1)}>
            <MapPin />
            <span>
              {p.world.name}
              {db.active === i && <em>선택됨</em>}
              <small>
                {p.robot.name} · {sensors[p.robot.sensor].name} · {motors[p.robot.motor].name}
              </small>
            </span>
          </button>
          <button onClick={() => project(i, 2)}>
            <FlaskConical />
            기록 {p.runs.length}개
          </button>
          {i >= 3 && (
            <button
              title="이름 변경"
              aria-label={p.world.name + ' 이름 변경'}
              onClick={() => {
                edit(i)
                rename(p.world.name)
              }}
            >
              <Pencil />
            </button>
          )}
          <button
            title="설계 복사"
            aria-label={p.world.name + ' 설계 복사'}
            onClick={() => duplicate(i)}
          >
            <Copy />
          </button>
          <button
            title="프로젝트 저장"
            aria-label={p.world.name + ' JSON 저장'}
            onClick={() => {
              if (i === 0 || i >= 3 || access('extraWorld')) download(p)
            }}
          >
            <FileDown />
          </button>
          {i >= 3 && (
            <button
              title="프로젝트 삭제"
              aria-label={p.world.name + ' 삭제'}
              onClick={() => {
                if (confirm('“' + p.world.name + '” 프로젝트와 주행 기록을 삭제할까요?')) {
                  save(removeProject(db, i))
                  warn('프로젝트를 삭제했습니다.')
                }
              }}
            >
              <Trash2 />
            </button>
          )}
        </div>
      ))}
      {editing !== null && (
        <Dialog title="프로젝트 이름 변경" close={() => edit(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              renameProject()
            }}
          >
            <input
              aria-label="새 프로젝트 이름"
              className="search7"
              value={name}
              onChange={(e) => rename(e.target.value)}
              maxLength={32}
              required
            />
            <button className="primary7" type="submit" disabled={!name.trim()}>
              변경 사항 저장
            </button>
          </form>
        </Dialog>
      )}
      <p className="notice7">
        진도와 프로젝트는 이 브라우저에 저장됩니다. 지도 이름을 누르면 캠퍼스에서 열립니다.
      </p>
    </section>
  )
}
export function Home(props: Props) {
  const { page, go, launch, last, design, db, done, lessons, xp } = props
  function resume() {
    if (!last) {
      go('learn')
      return
    }
    if (last === 'guide' || last === 'build' || last === 'research') go(last)
    else launch(last)
  }
  return (
    <main className="portal7">
      {page === 'home' && (
        <>
          <Hero {...{ go, design, last, resume }} />
          <Explore {...props} />
          <Curriculum {...props} />
          <PricingSection {...props} />
        </>
      )}
      {page === 'learn' && <Curriculum {...props} />}
      {page === 'play' && <Play {...props} />}
      {page === 'my' && (
        <>
          <Hero {...{ go, design, last, resume }} personal />
          <div className="metrics7 wrap7">
            <div>
              <GraduationCap />
              학습 진도<b>{done.length + lessons.length} / 12</b>
            </div>
            <div>
              <Gamepad2 />
              경험치<b>{xp} XP</b>
            </div>
            <div>
              <FolderOpen />
              배송 프로젝트<b>{db.projects.length}개</b>
            </div>
            <div>
              <Route />
              주행 기록<b>{db.projects.reduce((n, p) => n + p.runs.length, 0)}개</b>
            </div>
          </div>
          <Projects {...props} />
          <Curriculum {...props} />
          <div className="wrap7">
            <Challenge {...props} />
          </div>
        </>
      )}
      <footer className="wrap7">
        <button onClick={() => go('home')}>
          <img src="/mark.svg" alt="" />
          RoboLab
        </button>
        <button onClick={() => props.open('plans')}>구독 등급 미리보기</button>
      </footer>
    </main>
  )
}
