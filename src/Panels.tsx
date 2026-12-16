import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronRight, Cpu, GraduationCap, X } from 'lucide-react'
import { missions, predict, samples, initialModel, type Model, type Terrain } from './engine'
import { Pixel } from './Icons'

export const terrainLabels = { flat: '평지', crate: '상자', pit: '구덩이' }
export const names = { walk: '앞으로', jump: '점프', repeat: '반복', ai: 'AI 판단' }
export const padded = (n: number) => String(n).padStart(2, '0')
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <article>
        <div className="dialog-head">
          <h2>{title}</h2>
          <button aria-label="닫기" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  )
}

export function Training({ model, save }: { model: Model; save: (m: Model) => void }) {
  const [draft, setDraft] = useState(model)
  const [reading, setReading] = useState(-26)
  const dirty = (Object.keys(samples) as Terrain[]).some((t) => draft[t] !== model[t])
  const nearest = predict(draft, reading)
  return (
    <>
      <p>
        앞 칸의 높이에 맞는 동작을 가르쳐 주세요. 로봇은 센서 값과 가장 가까운 예시를 찾아 그 동작을
        따라 해요.
      </p>
      <div className="examples">
        {(Object.keys(samples) as Terrain[]).map((t) => (
          <div key={t}>
            <span>
              <b>{terrainLabels[t]}</b>
              <small>{samples[t]} cm</small>
            </span>
            {(['walk', 'jump'] as const).map((cmd) => (
              <button
                key={cmd}
                className={cmd}
                aria-label={terrainLabels[t] + ' ' + names[cmd]}
                aria-pressed={draft[t] === cmd}
                onClick={() => {
                  setDraft({ ...draft, [t]: cmd })
                  setReading(samples[t])
                }}
              >
                <Pixel kind={cmd} size={17} />
                {names[cmd]}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="experiment">
        <label htmlFor="sensor">
          센서 값으로 테스트하기 <strong>{reading} cm</strong>
        </label>
        <input
          id="sensor"
          type="range"
          min="-40"
          max="40"
          value={reading}
          onChange={(e) => setReading(+e.target.value)}
        />
        <div>
          가장 가까운 예시{' '}
          <b>
            {terrainLabels[nearest]} ({samples[nearest]} cm)
          </b>{' '}
          → <b>{names[draft[nearest]!]}</b>
        </div>
      </div>
      <div className="dialog-actions">
        <button className="secondary" onClick={() => setDraft(initialModel)}>
          기본 예시
        </button>
        <button className="primary" onClick={() => save(draft)}>
          <Cpu size={20} />
          {dirty ? '학습하고 적용하기' : '미션으로 돌아가기'}
        </button>
      </div>
    </>
  )
}
export function Notes({
  level,
  done,
  visit,
}: {
  level: number
  done: number[]
  visit: (i: number) => void
}) {
  const [selected, set] = useState(level)
  return (
    <>
      <p>로봇이 어떻게 주변을 느끼고 판단하고 움직이는지, 미션별로 살펴보세요.</p>
      <div className="notes">
        {missions.map((m, i) => (
          <section key={i}>
            <button aria-expanded={selected === i} onClick={() => set(i === selected ? -1 : i)}>
              <GraduationCap size={20} />
              {m.concept}
              {done.includes(i) && <Check size={16} />}
              <ChevronRight className="end" size={18} />
            </button>
            {selected === i && (
              <div>
                <p>{m.lesson}</p>
                <button onClick={() => visit(i)}>미션 {padded(i + 1)} 실습하기 →</button>
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
export function Guide() {
  return (
    <>
      <p>
        블록을 누르면 실행 순서에 추가돼요. 위에서부터 차례로 움직여 모든 코인을 모으고 깃발에
        도착하세요.
      </p>
      {(['walk', 'jump', 'repeat', 'ai'] as const).map((key, i) => (
        <div className={'explanation ' + key} key={key}>
          <b>
            <Pixel kind={key} size={18} />
            {names[key]}
          </b>
          <span>
            {
              [
                '오른쪽으로 한 칸 움직여요.',
                '한 칸을 건너뛰고 두 칸 앞에 착지해요. 건너뛴 코인은 얻지 못해요.',
                '마지막 명령의 실행 횟수를 늘려요. 횟수는 −와 +로 조절해요.',
                '센서 값과 훈련 예시를 비교해 걷거나 점프해요. AI 훈련소에서 행동을 바꿀 수 있어요.',
              ][i]
            }
          </span>
        </div>
      ))}
      <p>
        실행할 때마다 출발점으로 돌아가요. 도중에 멈추려면 정지 버튼을, 순서를 지우려면 초기화
        버튼을 누르세요.
      </p>
    </>
  )
}

export type RecordEntry = {
  from: number
  to: number
  reading: number
  example: Terrain | null
  action: 'walk' | 'jump'
  error: string | null
}
export function History({
  entries,
  message,
  train,
}: {
  entries: RecordEntry[]
  message: string
  train: () => void
}) {
  return (
    <>
      <p>{message}</p>
      <table>
        <thead>
          <tr>
            <th>위치</th>
            <th>센서 값</th>
            <th>참고 예시</th>
            <th>동작</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((item, i) => (
            <tr key={i} className={item.error ? 'collision' : ''}>
              <td>
                {item.from} → {item.error ? '실패' : item.to}
              </td>
              <td>{item.reading} cm</td>
              <td>{item.example ? terrainLabels[item.example] : '직접 명령'}</td>
              <td>{names[item.action]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        출발점은 0칸이에요. ‘AI 판단’은 센서 값과 가장 가까운 훈련 예시를 참고해요. 직접 명령은 센서
        값과 관계없이 실행돼요.
      </p>
      <div className="dialog-actions">
        <button className="primary" onClick={train}>
          AI 훈련소 열기
          <ChevronRight size={18} />
        </button>
      </div>
    </>
  )
}
