import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronRight,
  Flag,
  Lock,
  Map as MapIcon,
  PaintBucket,
  Settings2,
  Trophy,
} from 'lucide-react'
import { missions } from './engine'
import { courses } from './rl'
import { drawBot } from './art'
import { islands, drawWorld, worldWidth, worldHeight } from './islands'
import { type Robot, parts, suits } from './robot'
import { padded } from './Panels'
import { Pixel } from './Icons'

export const worldNames = ['새싹 숲', '노을 협곡', '얼음 연구소']
const skills = ['블록 프로그래밍', '센서와 모방 학습', '강화학습']
export const all = [...missions, ...courses]
export function WorldMap({
  robot,
  done,
  selected,
  select,
  visit,
  reduced,
}: {
  robot: Robot
  done: number[]
  selected: number
  select: (n: number) => void
  visit: (n: number) => void
  reduced: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current!.getContext('2d')!
    const base = document.createElement('canvas')
    base.width = worldWidth
    base.height = worldHeight
    drawWorld(base.getContext('2d')!)
    const [x, y] = islands[selected]
    const draw = () => {
      const t = reduced ? 0 : performance.now()
      c.drawImage(base, 0, 0)
      for (let i = 0; i < 24; i++) {
        const a = Math.round(Math.cos(i * 7 + t / 340) * 2)
        if (a <= 0) continue
        const dx = (i * 53 + 23) % 520,
          dy = 156 + ((i * 67) % 59)
        c.fillStyle = '#c8fcff'
        c.fillRect(dx - a, dy, 2 * a + 1, 1)
        c.fillRect(dx, dy - a, 1, 2 * a + 1)
      }
      const dx = x + [14, 0, 2][selected],
        dy = y + 5
      c.fillStyle = '#13395f77'
      c.fillRect(dx - 14, dy - 1, 28, 3)
      drawBot(c, dx, dy, 1.35, robot, Math.round(Math.sin(t / 280)), Math.floor(t / 120) % 31 === 1)
      c.fillStyle = '#fff87a'
      for (let i = 0; i < 5; i++)
        c.fillRect(dx - 5 + i, dy - 49 + i + Math.round(Math.sin(t / 300) * 2), 11 - 2 * i, 2)
    }
    draw()
    if (!reduced) {
      const id = setInterval(draw, 100)
      return () => clearInterval(id)
    }
  }, [selected, robot, reduced])
  const next = all.findIndex((_, i) => Math.floor(i / 3) === selected && !done.includes(i))
  return (
    <main className="hub">
      <div className="page-title">
        <h1>
          <MapIcon />
          월드맵
        </h1>
        <div className="completion">
          <Flag size={17} />
          미션 완료 <b>{done.length} / 9</b>
          <progress value={done.length} max="9" />
        </div>
      </div>
      <div className="atlas panel">
        <div className="ocean">
          <canvas
            ref={canvas}
            width={worldWidth}
            height={worldHeight}
            aria-label="새싹 숲, 노을 협곡, 얼음 연구소가 이어진 섬 지도"
          />
          {worldNames.map((name, i) => (
            <button
              key={i}
              className="pin"
              aria-pressed={i === selected}
              onClick={() => select(i)}
              style={{
                left: (islands[i][0] / worldWidth) * 100 + '%',
                top: ((islands[i][1] + 36) / worldHeight) * 100 + '%',
              }}
            >
              <span aria-hidden="true" className="land-hit" />
              <small>{padded(i + 1)}</small>
              {name}
              {done.filter((id) => Math.floor(id / 3) === i).length === 3 && <Check size={15} />}
            </button>
          ))}
        </div>
        <div className="route">
          <div className="chapter">
            <small>WORLD {padded(selected + 1)}</small>
            <h2>{skills[selected]}</h2>
          </div>
          {all.map(
            (m, i) =>
              Math.floor(i / 3) === selected && (
                <button key={i} onClick={() => visit(i)} className={i === next ? 'next' : ''}>
                  <small>{padded(i + 1)}</small>
                  {m.title.replace('로비', () => robot.name)}
                  {done.includes(i) ? <Check className="mint" /> : <ChevronRight />}
                </button>
              ),
          )}
        </div>
      </div>
    </main>
  )
}

export function Garage({
  robot,
  save,
  xp,
  trials,
}: {
  robot: Robot
  save: (r: Robot) => void
  xp: number
  trials: number
}) {
  const [draft, set] = useState(robot)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    c.clearRect(0, 0, 120, 95)
    for (const [y, color] of [
      [82, '#112339'],
      [79, '#355473'],
      [77, '#5adfce'],
      [75, '#283850'],
    ] as const) {
      c.beginPath()
      c.ellipse(60, y, 45, 9, 0, 0, Math.PI * 2)
      c.fillStyle = color
      c.fill()
    }
    drawBot(c, 60, 76, 2.4, draft)
  }, [draft])
  const [saved, show] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(robot)
  return (
    <main className="garage">
      <div className="page-title">
        <h1>
          <Settings2 />내 로봇
        </h1>
        <span className="completion">
          <Trophy size={18} />
          훈련 경험 {trials.toLocaleString()}회
        </span>
      </div>
      <div className="garage-grid">
        <section className="panel showcase">
          <canvas width="120" height="95" ref={ref} aria-label="로봇 미리보기" />
          <h2>
            <b>Lv.{xp / 100 + 1}</b>
            {draft.name.trim() || '로비'}
          </h2>
          <p>
            {xp === 1500 ? '모든 미션을 완료했어요!' : '새 미션을 하나 완료하면 레벨이 올라가요.'}
          </p>
          <progress max={1500} value={xp} />
          <span>{xp} / 1500 XP</span>
        </section>
        <section className="panel workshop">
          <label>
            이름
            <input
              value={draft.name}
              maxLength={10}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </label>
          <h2>
            <PaintBucket />
            도색
          </h2>
          <div className="swatches">
            {suits.map((s, i) => (
              <button
                key={i}
                aria-label={s.name}
                title={s.name}
                aria-pressed={draft.suit === i}
                disabled={xp < s.xp}
                onClick={() => set({ ...draft, suit: i })}
              >
                <span style={{ background: s.colors[1] }}>
                  {xp < s.xp ? <Lock size={15} /> : draft.suit === i ? <Check size={18} /> : null}
                </span>
                {xp < s.xp ? s.xp + ' XP' : s.name}
              </button>
            ))}
          </div>
          <h2>
            <Settings2 />
            장비
          </h2>
          <div className="parts">
            {parts.map((p, i) => (
              <button
                key={i}
                title={p.description}
                aria-pressed={draft.part === i}
                disabled={xp < p.xp}
                onClick={() => set({ ...draft, part: i })}
              >
                {xp < p.xp && <Lock size={14} />}
                {p.name}
                {xp < p.xp && <small>{p.xp} XP</small>}
              </button>
            ))}
          </div>
          <p>{parts[draft.part].description}</p>
          <button
            className="primary"
            disabled={!dirty || !draft.name.trim()}
            onClick={() => {
              const r = { ...draft, name: draft.name.trim() }
              save(r)
              set(r)
              show(true)
            }}
          >
            <Check />
            {saved && !dirty ? '저장 완료' : '로봇 저장'}
          </button>
        </section>
      </div>
    </main>
  )
}
export function TinyBot({ robot }: { robot: Robot }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, 25, 27)
    drawBot(ctx, 12, 27, 1, robot)
  }, [robot])
  return <canvas width="25" height="27" ref={ref} aria-hidden="true" />
}
export function ProgressBadge({ done }: { done: number[] }) {
  return (
    <div className="xp">
      <Pixel kind="star" size={20} />
      {done.length * 100} XP
    </div>
  )
}
